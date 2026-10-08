import fs from 'node:fs';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import storageProvider from '../utils/storageProvider.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  resolvePlacementAccess,
  assertHodDepartmentScope,
} from './stage12Scopes.js';
import { uploadableDocumentTypes } from '../validators/documentValidators.js';

/**
 * Document management service (Master Fixation).
 *
 * All document actions are placement-scoped via resolvePlacementAccess
 * (STUDENT own placement / COMPANY_SUPERVISOR own org / ACADEMIC_SUPERVISOR
 * approved assignment / HOD department / COORDINATOR department-wide —
 * see ADR-SEC-06: absent or unauthorized placements both yield 404).
 *
 * Files are written via storageProvider (MIME allowlist, random safe names,
 * magic-byte check, size limit, storage outside public roots — ADR-SEC-09).
 * Download streams only through the authorized endpoint.
 */

const DOCUMENT_SELECT = {
  id: true,
  placementId: true,
  type: true,
  fileName: true,
  filePath: true,
  mimeType: true,
  fileSize: true,
  version: true,
  versionOfId: true,
  replacedAt: true,
  isCurrentVersion: true,
  status: true,
  rejectionReason: true,
  uploadedByUserId: true,
  uploadedAt: true,
  verifiedByUserId: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
};

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

/** Effective permissions on a placement for the actor (roles list). */
function canUpload(roles) {
  return ['STUDENT', 'COMPANY_SUPERVISOR', 'COORDINATOR', 'HOD'].some((r) => roles.includes(r));
}

function canReview(roles) {
  return ['COORDINATOR', 'HOD'].some((r) => roles.includes(r));
}

export async function listDocuments({ user, placementId, query }) {
  const prisma = getPrisma();
  await resolvePlacementAccess(user, placementId);

  const where = { placementId };
  if (query.type) where.type = query.type;
  if (query.status) where.status = query.status;
  
  // By default, only show current versions
  if (query.includeOldVersions !== 'true') {
    where.isCurrentVersion = true;
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: [
      { type: 'asc' },
      { version: 'desc' },
      { createdAt: 'desc' },
    ],
    select: { ...DOCUMENT_SELECT, filePath: false },
  });
  return { items: docs, meta: { total: docs.length } };
}

export async function uploadDocument({ user, placementId, file, payload, req }) {
  const prisma = getPrisma();
  const placement = await resolvePlacementAccess(user, placementId);
  const roles = user.roles || [];

  if (!canUpload(roles)) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }
  if (!file) {
    throw new AppError('A file is required', { status: 400, code: 'VALIDATION' });
  }
  if (!uploadableDocumentTypes.has(payload.type)) {
    throw new AppError(
      payload.type === 'ACCEPTANCE_LETTER'
        ? 'Acceptance letters must be submitted from the Acceptance tab (POST /placements/:id/acceptance)'
        : 'Document type not allowed for upload',
      { status: 422, code: 'VALIDATION' }
    );
  }
  if (!storageProvider.isAllowedMimeType(file.mimetype)) {
    throw new AppError('Unsupported file type', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  }
  if (!storageProvider.verifyFileSignature(file.path, file.mimetype)) {
    storageProvider.removeStoredFile(file.path);
    throw new AppError('File content does not match its declared type', {
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  }

  try {
    // Check if there's an existing document of this type for this placement
    const existingDoc = await prisma.document.findFirst({
      where: {
        placementId: placement.id,
        type: payload.type,
        isCurrentVersion: true,
      },
      select: { id: true, status: true, version: true },
    });

    let doc;
    
    if (existingDoc && (existingDoc.status === 'REJECTED' || payload.isResubmission)) {
      // This is a resubmission - create new version and mark old as replaced
      doc = await prisma.$transaction(async (tx) => {
        // Mark the old version as no longer current
        await tx.document.update({
          where: { id: existingDoc.id },
          data: {
            isCurrentVersion: false,
            replacedAt: new Date(),
          },
        });

        // Create new version
        const newDoc = await tx.document.create({
          data: {
            placementId: placement.id,
            type: payload.type,
            fileName: payload.fileName || file.originalname || file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedByUserId: user.id,
            status: 'PENDING_REVIEW',
            version: existingDoc.version + 1,
            versionOfId: existingDoc.id,
            isCurrentVersion: true,
          },
          select: { ...DOCUMENT_SELECT, filePath: false },
        });

        return newDoc;
      });

      await writeAuditLog({
        userId: user.id,
        action: AuditAction.DOCUMENT_UPLOADED,
        entityType: 'Document',
        entityId: doc.id,
        newValue: {
          placementId: placement.id,
          type: doc.type,
          version: doc.version,
          previousVersionId: existingDoc.id,
          isResubmission: true,
        },
        ...auditCtx(req),
      });
    } else {
      // First upload of this document type
      doc = await prisma.document.create({
        data: {
          placementId: placement.id,
          type: payload.type,
          fileName: payload.fileName || file.originalname || file.filename,
          filePath: file.path,
          mimeType: file.mimetype,
          fileSize: file.size,
          uploadedByUserId: user.id,
          status: 'PENDING_REVIEW',
          version: 1,
          isCurrentVersion: true,
        },
        select: { ...DOCUMENT_SELECT, filePath: false },
      });

      await writeAuditLog({
        userId: user.id,
        action: AuditAction.DOCUMENT_UPLOADED,
        entityType: 'Document',
        entityId: doc.id,
        newValue: { placementId: placement.id, type: doc.type, fileSize: doc.fileSize },
        ...auditCtx(req),
      });
    }

    return doc;
  } catch (err) {
    storageProvider.removeStoredFile(file.path);
    throw err;
  }
}

export async function getDocument({ user, documentId, forDownload }) {
  const prisma = getPrisma();
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: DOCUMENT_SELECT,
  });
  if (!doc) {
    throw new AppError('Document not found', { status: 404, code: 'NOT_FOUND' });
  }
  await resolvePlacementAccess(user, doc.placementId);

  if (!forDownload) {
    const { filePath, ...safe } = doc;
    return safe;
  }

  if (!doc.filePath || doc.filePath === 'pending-upload') {
    throw new AppError('File not available for this document', { status: 404, code: 'NOT_FOUND' });
  }
  if (!fs.existsSync(doc.filePath)) {
    throw new AppError('File missing', { status: 404, code: 'NOT_FOUND' });
  }
  return doc;
}

export async function reviewDocument({ user, documentId, payload, req }) {
  const prisma = getPrisma();
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { ...DOCUMENT_SELECT, status: true, placement: { select: { departmentId: true } } },
  });
  if (!doc) {
    throw new AppError('Document not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (!canReview(user.roles || [])) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }
  // HOD review is department-scoped (COORDINATOR is department-wide).
  if ((user.roles || []).includes('HOD')) {
    await assertHodDepartmentScope(user, doc.placement.departmentId);
  }

  if (doc.status !== 'PENDING_REVIEW' && doc.status !== 'UPLOADED') {
    throw new AppError('Only pending documents can be reviewed', {
      status: 409,
      code: 'CONFLICT',
    });
  }
  if (payload.status === 'REJECTED' && !payload.rejectionReason) {
    throw new AppError('rejectionReason is required when rejecting', {
      status: 422,
      code: 'VALIDATION',
    });
  }

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: {
      status: payload.status,
      verifiedByUserId: user.id,
      verifiedAt: new Date(),
      rejectionReason: payload.status === 'REJECTED' ? payload.rejectionReason : null,
    },
    select: { ...DOCUMENT_SELECT, filePath: false },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DOCUMENT_STATUS_CHANGED,
    entityType: 'Document',
    entityId: documentId,
    oldValue: { status: doc.status },
    newValue: { status: updated.status, rejectionReason: updated.rejectionReason },
    ...auditCtx(req),
  });
  return updated;
}

export default {
  listDocuments,
  uploadDocument,
  getDocument,
  reviewDocument,
  getDocumentVersionHistory,
};


/**
 * Get version history for a document (Task #4)
 * Returns all versions of a document in chronological order
 */
export async function getDocumentVersionHistory({ user, documentId }) {
  const prisma = getPrisma();
  
  // Get the document first to verify access
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { placementId: true, type: true, versionOfId: true },
  });
  
  if (!doc) {
    throw new AppError('Document not found', { status: 404, code: 'NOT_FOUND' });
  }
  
  await resolvePlacementAccess(user, doc.placementId);

  // Find the root document (first version)
  let rootId = documentId;
  if (doc.versionOfId) {
    // Walk back to find the root
    let current = doc;
    while (current.versionOfId) {
      const parent = await prisma.document.findUnique({
        where: { id: current.versionOfId },
        select: { id: true, versionOfId: true },
      });
      if (!parent) break;
      rootId = parent.id;
      current = parent;
    }
  }

  // Get all versions starting from root
  const allVersions = await prisma.document.findMany({
    where: {
      OR: [
        { id: rootId },
        { versionOfId: rootId },
      ],
    },
    orderBy: { version: 'asc' },
    select: {
      ...DOCUMENT_SELECT,
      filePath: false,
      uploadedBy: {
        select: { id: true, firstName: true, lastName: true },
      },
      verifiedBy: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  // Recursively get all descendants
  const findDescendants = async (parentId) => {
    const children = await prisma.document.findMany({
      where: { versionOfId: parentId },
      orderBy: { version: 'asc' },
      select: {
        ...DOCUMENT_SELECT,
        filePath: false,
        uploadedBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        verifiedBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    for (const child of children) {
      if (!allVersions.find(v => v.id === child.id)) {
        allVersions.push(child);
        const grandchildren = await findDescendants(child.id);
        allVersions.push(...grandchildren.filter(gc => !allVersions.find(v => v.id === gc.id)));
      }
    }

    return children;
  };

  await findDescendants(rootId);

  // Sort by version
  allVersions.sort((a, b) => a.version - b.version);

  return {
    versions: allVersions,
    totalVersions: allVersions.length,
    currentVersion: allVersions.find(v => v.isCurrentVersion),
  };
}
