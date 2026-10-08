import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import * as storageProvider from '../utils/storageProvider.js';
import { assertHodDepartmentScope } from './stage12Scopes.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { initClearance } from './clearanceService.js';
import {
  notifyAcceptanceSubmitted,
  notifyAcceptanceVerified,
  notifyAcceptanceRejected,
  notifyPlacementActivated,
} from './notificationService.js';

/**
 * Company Acceptance & Placement Activation service (Stage 10).
 *
 * Workflow:
 *   1. Placement must be in LETTER_GENERATED status (support letter issued).
 *   2. Student/company-supervisor uploads the acceptance document file
 *      (multipart; stored server-side as DocumentType.ACCEPTANCE_LETTER).
 *   3. Coordinator or HOD (own department) reviews the submission.
 *   4. Coordinator or HOD verifies (accepts) or rejects the acceptance.
 *   5. On verify: Placement -> COMPANY_ACCEPTED (PlacementStatusHistory created).
 *   6. Coordinator activates: Placement -> ACTIVE (controlled transition; HOD excluded).
 *
 * Uses existing Document model (ACCEPTANCE_LETTER type) to represent
 * the acceptance document and its verification state.
 * Uses existing PlacementStatus for lifecycle tracking.
 * Uses existing PlacementStatusHistory for transition audit trail.
 *
 * IMPORTANT: Support Letter (Stage 09) remains historical.
 * Generating a support letter NEVER marks the placement as company-accepted.
 */

// ============================================================
// SELECT SHAPES
// ============================================================

const ACCEPTANCE_DOCUMENT_SELECT = {
  id: true,
  placementId: true,
  type: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  status: true,
  uploadedByUserId: true,
  uploadedAt: true,
  verifiedByUserId: true,
  verifiedAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  uploadedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  verifiedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
};

const PLACEMENT_SELECT = {
  id: true,
  studentId: true,
  organizationId: true,
  academicYearId: true,
  departmentId: true,
  companySupervisorId: true,
  startDate: true,
  expectedEndDate: true,
  status: true,
  placementSource: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: {
      id: true,
      studentId: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
    },
  },
  organization: { select: { id: true, name: true, organizationType: true, city: true } },
  companySupervisor: {
    select: {
      id: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      jobTitle: true,
    },
  },
};

// ============================================================
// HELPERS
// ============================================================

function isManager(user) {
  return user.roles.some((r) => r === 'COORDINATOR' || r === 'HOD');
}

/**
 * Enforce HOD department scope for acceptance management operations.
 * Coordinators are unconstrained; HODs may only manage placements in their
 * own department (consistent with resolvePlacementAccess elsewhere).
 */
async function assertHodScope(user, placement) {
  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(user, placement.departmentId);
  }
}

async function getStudentProfile(userId) {
  const prisma = getPrisma();
  const profile = await prisma.studentProfile.findUnique({ where: { userId } });
  if (!profile) {
    throw new AppError('Student profile not found for the authenticated account', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  return profile;
}

async function assertPlacement(id) {
  const prisma = getPrisma();
  const placement = await prisma.placement.findUnique({
    where: { id },
    select: PLACEMENT_SELECT,
  });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  return placement;
}

async function assertCompanySupervisorProfile(userId) {
  const prisma = getPrisma();
  const profile = await prisma.companySupervisorProfile.findUnique({
    where: { userId },
    select: { id: true, organizationId: true },
  });
  if (!profile) {
    throw new AppError('Company supervisor profile not found', { status: 403, code: 'FORBIDDEN' });
  }
  return profile;
}

/**
 * Get the latest ACCEPTANCE_LETTER document for a placement.
 */
async function getLatestAcceptanceDocument(placementId) {
  const prisma = getPrisma();
  const doc = await prisma.document.findFirst({
    where: { placementId, type: 'ACCEPTANCE_LETTER' },
    select: ACCEPTANCE_DOCUMENT_SELECT,
    orderBy: { createdAt: 'desc' },
  });
  return doc;
}

/**
 * Get the latest NON-REJECTED acceptance document.
 */
async function getActiveAcceptanceDocument(placementId) {
  const prisma = getPrisma();
  const doc = await prisma.document.findFirst({
    where: {
      placementId,
      type: 'ACCEPTANCE_LETTER',
      status: { not: 'REJECTED' },
    },
    select: ACCEPTANCE_DOCUMENT_SELECT,
    orderBy: { createdAt: 'desc' },
  });
  return doc;
}

/**
 * Check if a student owns the placement.
 */
async function assertStudentOwnership(placement, userId) {
  const student = await getStudentProfile(userId);
  if (placement.studentId !== student.id) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  return student;
}

/**
 * Check if a company supervisor is authorized for the placement.
 */
async function assertCompanySupervisorScope(placement, userId) {
  const csProfile = await assertCompanySupervisorProfile(userId);
  if (placement.organizationId !== csProfile.organizationId) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  return csProfile;
}

/**
 * Get the acceptance response shape.
 */
function toAcceptanceResponse(doc, placement) {
  if (!doc) {
    return {
      status: 'NOT_SUBMITTED',
      placementId: placement.id,
      placementStatus: placement.status,
      document: null,
    };
  }

  return {
    status: doc.status,
    placementId: placement.id,
    placementStatus: placement.status,
    document: {
      id: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      status: doc.status,
      rejectionReason: doc.rejectionReason,
      uploadedAt: doc.uploadedAt,
      uploadedBy: doc.uploadedBy
        ? { id: doc.uploadedBy.id, firstName: doc.uploadedBy.firstName, lastName: doc.uploadedBy.lastName }
        : null,
      verifiedAt: doc.verifiedAt,
      verifiedBy: doc.verifiedBy
        ? { id: doc.verifiedBy.id, firstName: doc.verifiedBy.firstName, lastName: doc.verifiedBy.lastName }
        : null,
    },
  };
}

/**
 * Map Document.status to the acceptance workflow label.
 */
function acceptanceStatusLabel(docStatus) {
  switch (docStatus) {
    case 'UPLOADED': return 'SUBMITTED';
    case 'PENDING_REVIEW': return 'UNDER_REVIEW';
    case 'VERIFIED': return 'ACCEPTED';
    case 'REJECTED': return 'REJECTED';
    default: return docStatus || 'UNKNOWN';
  }
}

// ============================================================
// STUDENT / COMPANY SUPERVISOR: VIEW ACCEPTANCE
// ============================================================

export async function getAcceptance(placementId, user) {
  const placement = await assertPlacement(placementId);

  if (user.roles.includes('STUDENT') && !isManager(user)) {
    await assertStudentOwnership(placement, user.id);
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    await assertCompanySupervisorScope(placement, user.id);
  }

  const doc = await getLatestAcceptanceDocument(placementId);
  return toAcceptanceResponse(doc, placement);
}

// ============================================================
// STUDENT / COMPANY SUPERVISOR: SUBMIT ACCEPTANCE
// ============================================================

export async function submitAcceptance(placementId, payload, user, req) {
  const prisma = getPrisma();
  const placement = await assertPlacement(placementId);

  let actorType;
  if (user.roles.includes('STUDENT') && !isManager(user)) {
    await assertStudentOwnership(placement, user.id);
    actorType = 'STUDENT';
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    await assertCompanySupervisorScope(placement, user.id);
    actorType = 'COMPANY_SUPERVISOR';
  } else {
    throw new AppError('Only students and company supervisors can submit acceptance', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  // Placement must be in LETTER_GENERATED status
  if (placement.status !== 'LETTER_GENERATED') {
    throw new AppError(
      `Placement must have a support letter issued before submitting acceptance (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  // Check for existing non-rejected acceptance
  const existing = await getActiveAcceptanceDocument(placementId);
  if (existing) {
    throw new AppError(
      'An acceptance document has already been submitted. Use resubmit after rejection if needed.',
      { status: 409, code: 'CONFLICT' }
    );
  }

  // The submitted file is the authoritative document (ADR-SEC-09).
  const file = req?.file;
  if (!file) {
    throw new AppError('Acceptance document file is required', { status: 400, code: 'VALIDATION_ERROR' });
  }
  if (!storageProvider.isAllowedMimeType(file.mimetype) || !storageProvider.verifyFileSignature(file.path, file.mimetype)) {
    storageProvider.removeStoredFile(file.path);
    throw new AppError('Invalid or corrupted file upload', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  }

  const docData = {
    placementId,
    type: 'ACCEPTANCE_LETTER',
    fileName: payload.fileName || file.originalname || 'acceptance.pdf',
    filePath: file.path,          // always server-set from the stored file; never taken from client
    mimeType: file.mimetype,
    fileSize: file.size,
    uploadedByUserId: user.id,
    status: 'UPLOADED',
  };

  let doc;
  try {
    doc = await prisma.document.create({
      data: docData,
      select: ACCEPTANCE_DOCUMENT_SELECT,
    });
  } catch (err) {
    storageProvider.removeStoredFile(file.path);
    throw err;
  }

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_SUBMITTED,
    entityType: 'Document',
    entityId: doc.id,
    newValue: {
      placementId,
      actorType,
      fileName: docData.fileName,
      status: 'UPLOADED',
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyAcceptanceSubmitted(placement);

  return toAcceptanceResponse(doc, placement);
}

// ============================================================
// STUDENT / COMPANY SUPERVISOR: RESUBMIT AFTER REJECTION
// ============================================================

export async function resubmitAcceptance(placementId, payload, user, req) {
  const prisma = getPrisma();
  const placement = await assertPlacement(placementId);

  let actorType;
  if (user.roles.includes('STUDENT') && !isManager(user)) {
    await assertStudentOwnership(placement, user.id);
    actorType = 'STUDENT';
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    await assertCompanySupervisorScope(placement, user.id);
    actorType = 'COMPANY_SUPERVISOR';
  } else {
    throw new AppError('Only students and company supervisors can resubmit acceptance', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  // Must have a rejection to resubmit
  const existing = await getLatestAcceptanceDocument(placementId);
  if (!existing || existing.status !== 'REJECTED') {
    throw new AppError('No rejected acceptance found to resubmit', { status: 422, code: 'UNPROCESSABLE' });
  }

  // Placement must be in a valid state for resubmission
  if (placement.status === 'COMPANY_ACCEPTED' || placement.status === 'ACTIVE') {
    throw new AppError(
      'Cannot resubmit acceptance for an already accepted/active placement',
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  // The resubmitted file is the authoritative document (ADR-SEC-09).
  const file = req?.file;
  if (!file) {
    throw new AppError('Acceptance document file is required', { status: 400, code: 'VALIDATION_ERROR' });
  }
  if (!storageProvider.isAllowedMimeType(file.mimetype) || !storageProvider.verifyFileSignature(file.path, file.mimetype)) {
    storageProvider.removeStoredFile(file.path);
    throw new AppError('Invalid or corrupted file upload', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  }

  const updateData = {
    fileName: payload.fileName || file.originalname || existing.fileName || 'acceptance.pdf',
    filePath: file.path,          // always server-set from the stored file; never taken from client
    mimeType: file.mimetype,
    fileSize: file.size,
    status: 'UPLOADED',
    rejectionReason: null,
    verifiedByUserId: null,
    verifiedAt: null,
  };

  let doc;
  try {
    doc = await prisma.document.update({
      where: { id: existing.id },
      data: updateData,
      select: ACCEPTANCE_DOCUMENT_SELECT,
    });
  } catch (err) {
    storageProvider.removeStoredFile(file.path);
    throw err;
  }

  // Best-effort cleanup of the previously rejected file.
  storageProvider.removeStoredFile(existing.filePath);

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_RESUBMITTED,
    entityType: 'Document',
    entityId: doc.id,
    newValue: {
      placementId,
      actorType,
      previousRejection: existing.rejectionReason,
      status: 'UPLOADED',
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyAcceptanceSubmitted(placement);

  return toAcceptanceResponse(doc, placement);
}

// ============================================================
// COORDINATOR: LIST ACCEPTANCE SUBMISSIONS
// ============================================================

export async function listAcceptances(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const where = {
    type: 'ACCEPTANCE_LETTER',
    ...(query.status ? { status: query.status } : {}),
  };

  // Filter by placement status if requested
  if (query.placementStatus) {
    where.placement = { status: query.placementStatus };
  }

  // Filter by organization if requested
  if (query.organizationId) {
    where.placement = { ...(where.placement || {}), organizationId: query.organizationId };
  }

  // Filter by student if requested
  if (query.studentId) {
    where.placement = { ...(where.placement || {}), studentId: query.studentId };
  }

  const [docs, total] = await Promise.all([
    prisma.document.findMany({
      where,
      select: {
        ...ACCEPTANCE_DOCUMENT_SELECT,
        placement: {
          select: {
            id: true,
            status: true,
            student: {
              select: {
                id: true,
                studentId: true,
                user: { select: { firstName: true, lastName: true } },
              },
            },
            organization: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.document.count({ where }),
  ]);

  const items = docs.map((doc) => ({
    id: doc.id,
    placementId: doc.placementId,
    placementStatus: doc.placement?.status,
    acceptanceStatus: acceptanceStatusLabel(doc.status),
    documentStatus: doc.status,
    fileName: doc.fileName,
    uploadedAt: doc.uploadedAt,
    uploadedBy: doc.uploadedBy
      ? { id: doc.uploadedBy.id, firstName: doc.uploadedBy.firstName, lastName: doc.uploadedBy.lastName }
      : null,
    verifiedAt: doc.verifiedAt,
    verifiedBy: doc.verifiedBy
      ? { id: doc.verifiedBy.id, firstName: doc.verifiedBy.firstName, lastName: doc.verifiedBy.lastName }
      : null,
    rejectionReason: doc.rejectionReason,
    student: doc.placement?.student
      ? { id: doc.placement.student.id, studentId: doc.placement.student.studentId, user: doc.placement.student.user }
      : null,
    organization: doc.placement?.organization,
  }));

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

// ============================================================
// COORDINATOR: VIEW ACCEPTANCE DETAIL
// ============================================================

export async function getAcceptanceDetail(placementId, user) {
  if (!isManager(user)) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }

  const placement = await assertPlacement(placementId);
  await assertHodScope(user, placement);
  const doc = await getLatestAcceptanceDocument(placementId);

  return {
    placement: {
      id: placement.id,
      status: placement.status,
      startDate: placement.startDate,
      expectedEndDate: placement.expectedEndDate,
      student: placement.student,
      organization: placement.organization,
      companySupervisor: placement.companySupervisor,
    },
    acceptance: toAcceptanceResponse(doc, placement),
  };
}

// ============================================================
// COORDINATOR: START/REVIEW ACCEPTANCE
// ============================================================

export async function reviewAcceptance(placementId, user, req) {
  const prisma = getPrisma();

  if (!isManager(user)) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }

  const placement = await assertPlacement(placementId);
  await assertHodScope(user, placement);

  if (placement.status !== 'LETTER_GENERATED') {
    throw new AppError(
      `Placement must be in LETTER_GENERATED status for acceptance review (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const doc = await getLatestAcceptanceDocument(placementId);
  if (!doc) {
    throw new AppError('No acceptance document found for this placement', { status: 404, code: 'NOT_FOUND' });
  }

  if (doc.status !== 'UPLOADED') {
    throw new AppError(
      `Acceptance document is not in SUBMITTED state (current: ${acceptanceStatusLabel(doc.status)})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const updatedDoc = await prisma.document.update({
    where: { id: doc.id },
    data: { status: 'PENDING_REVIEW' },
    select: ACCEPTANCE_DOCUMENT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_REVIEWED,
    entityType: 'Document',
    entityId: doc.id,
    oldValue: { status: 'UPLOADED' },
    newValue: { status: 'PENDING_REVIEW' },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toAcceptanceResponse(updatedDoc, placement);
}

// ============================================================
// COORDINATOR: REJECT ACCEPTANCE
// ============================================================

export async function rejectAcceptance(placementId, rejectionReason, user, req) {
  const prisma = getPrisma();

  if (!isManager(user)) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }

  if (!rejectionReason || !rejectionReason.trim()) {
    throw new AppError('Rejection reason is required', { status: 422, code: 'VALIDATION_ERROR' });
  }

  const placement = await assertPlacement(placementId);
  await assertHodScope(user, placement);

  const doc = await getLatestAcceptanceDocument(placementId);
  if (!doc) {
    throw new AppError('No acceptance document found for this placement', { status: 404, code: 'NOT_FOUND' });
  }

  if (doc.status === 'VERIFIED') {
    throw new AppError('Cannot reject an already verified acceptance', { status: 422, code: 'UNPROCESSABLE' });
  }
  if (doc.status === 'REJECTED') {
    throw new AppError('Acceptance is already rejected', { status: 422, code: 'UNPROCESSABLE' });
  }

  const updatedDoc = await prisma.document.update({
    where: { id: doc.id },
    data: {
      status: 'REJECTED',
      rejectionReason: rejectionReason.trim(),
      verifiedByUserId: user.id,
      verifiedAt: new Date(),
    },
    select: ACCEPTANCE_DOCUMENT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_REJECTED,
    entityType: 'Document',
    entityId: doc.id,
    oldValue: { status: doc.status },
    newValue: { status: 'REJECTED', rejectionReason: rejectionReason.trim() },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyAcceptanceRejected(placement, rejectionReason.trim());

  return toAcceptanceResponse(updatedDoc, placement);
}

// ============================================================
// COORDINATOR: VERIFY ACCEPTANCE
// ============================================================

export async function verifyAcceptance(placementId, user, req) {
  const prisma = getPrisma();

  if (!isManager(user)) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }

  const placement = await assertPlacement(placementId);
  await assertHodScope(user, placement);

  if (placement.status !== 'LETTER_GENERATED') {
    throw new AppError(
      `Placement must be in LETTER_GENERATED status for acceptance verification (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const doc = await getLatestAcceptanceDocument(placementId);
  if (!doc) {
    throw new AppError('No acceptance document found for this placement', { status: 404, code: 'NOT_FOUND' });
  }

  if (doc.status === 'VERIFIED') {
    throw new AppError('Acceptance is already verified', { status: 422, code: 'UNPROCESSABLE' });
  }
  if (doc.status === 'REJECTED') {
    throw new AppError('Cannot verify a rejected acceptance. Resubmit first.', { status: 422, code: 'UNPROCESSABLE' });
  }
  if (doc.status === 'UPLOADED') {
    throw new AppError('Acceptance document must be reviewed before verification', { status: 422, code: 'UNPROCESSABLE' });
  }

  const result = await prisma.$transaction(async (tx) => {
    const verifiedDoc = await tx.document.update({
      where: { id: doc.id },
      data: {
        status: 'VERIFIED',
        verifiedByUserId: user.id,
        verifiedAt: new Date(),
      },
      select: ACCEPTANCE_DOCUMENT_SELECT,
    });

    await tx.placement.update({
      where: { id: placementId },
      data: { status: 'COMPANY_ACCEPTED' },
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId,
        fromStatus: placement.status,
        toStatus: 'COMPANY_ACCEPTED',
        changedByUserId: user.id,
        reason: 'Company acceptance verified',
      },
    });

    return verifiedDoc;
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_VERIFIED,
    entityType: 'Document',
    entityId: doc.id,
    oldValue: { status: doc.status },
    newValue: { status: 'VERIFIED', placementStatus: 'COMPANY_ACCEPTED' },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.PLACEMENT_STATUS_CHANGE,
    entityType: 'Placement',
    entityId: placementId,
    oldValue: { status: placement.status },
    newValue: { status: 'COMPANY_ACCEPTED', reason: 'Company acceptance verified' },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyAcceptanceVerified({ ...placement, status: 'COMPANY_ACCEPTED' });

  return toAcceptanceResponse(result, { ...placement, status: 'COMPANY_ACCEPTED' });
}

// ============================================================
// COORDINATOR: ACTIVATE PLACEMENT
// (HOD is deliberately NOT authorized — Stage 05/07 role matrix
//  does not grant HOD acceptance-management/activation rights.)
// ============================================================

export async function activatePlacement(placementId, user, req) {
  const prisma = getPrisma();

  if (!user.roles.includes('COORDINATOR')) {
    throw new AppError('Access denied: only the Internship Coordinator can activate a placement', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  const placement = await assertPlacement(placementId);

  if (placement.status !== 'COMPANY_ACCEPTED') {
    throw new AppError(
      `Placement must be in COMPANY_ACCEPTED status to activate (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const doc = await getLatestAcceptanceDocument(placementId);
  if (!doc || doc.status !== 'VERIFIED') {
    throw new AppError(
      'Cannot activate placement without a verified acceptance document',
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.placement.update({
      where: { id: placementId },
      data: { status: 'ACTIVE' },
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId,
        fromStatus: placement.status,
        toStatus: 'ACTIVE',
        changedByUserId: user.id,
        reason: 'Placement activated after company acceptance',
      },
    });

    // Phase I — initialise clearance records for the newly active placement
    await initClearance(placementId, tx);
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.PLACEMENT_STATUS_CHANGE,
    entityType: 'Placement',
    entityId: placementId,
    oldValue: { status: placement.status },
    newValue: { status: 'ACTIVE', reason: 'Placement activated after company acceptance' },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyPlacementActivated(placement);

  return { id: placementId, status: 'ACTIVE' };
}

// ============================================================
// STUDENT: GET ACCEPTANCE STATUS (simplified view)
// ============================================================

export async function getAcceptanceStatus(placementId, user) {
  const placement = await assertPlacement(placementId);

  if (user.roles.includes('STUDENT') && !isManager(user)) {
    await assertStudentOwnership(placement, user.id);
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    await assertCompanySupervisorScope(placement, user.id);
  }

  const doc = await getLatestAcceptanceDocument(placementId);

  return {
    placementId: placement.id,
    placementStatus: placement.status,
    acceptanceStatus: doc ? acceptanceStatusLabel(doc.status) : 'NOT_SUBMITTED',
    canSubmit: placement.status === 'LETTER_GENERATED' && (!doc || doc.status === 'REJECTED'),
    canResubmit: doc?.status === 'REJECTED' && placement.status !== 'COMPANY_ACCEPTED' && placement.status !== 'ACTIVE',
    rejectionReason: doc?.status === 'REJECTED' ? doc.rejectionReason : null,
    document: doc
      ? {
          id: doc.id,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
          status: doc.status,
          uploadedAt: doc.uploadedAt,
          uploadedBy: doc.uploadedBy
            ? { id: doc.uploadedBy.id, firstName: doc.uploadedBy.firstName, lastName: doc.uploadedBy.lastName }
            : null,
          verifiedAt: doc.verifiedAt,
          verifiedBy: doc.verifiedBy
            ? { id: doc.verifiedBy.id, firstName: doc.verifiedBy.firstName, lastName: doc.verifiedBy.lastName }
            : null,
        }
      : null,
  };
}

export default {
  getAcceptance,
  submitAcceptance,
  resubmitAcceptance,
  listAcceptances,
  getAcceptanceDetail,
  reviewAcceptance,
  rejectAcceptance,
  verifyAcceptance,
  activatePlacement,
  getAcceptanceStatus,
};


// ============================================================
// TASK #5: COMPANY ACCEPTANCE LETTER VERIFICATION
// ============================================================

/**
 * Update company official details on acceptance (Task #5)
 * Called when submitting or verifying acceptance
 * Authorization: STUDENT, COMPANY_SUPERVISOR (for submission), COORDINATOR/HOD (for verification)
 */
export async function updateCompanyOfficialDetails(placementId, details, user, req) {
  const prisma = getPrisma();
  const placement = await assertPlacement(placementId);
  
  // Authorization check
  const isManagerRole = isManager(user);
  if (user.roles.includes('STUDENT')) {
    await assertStudentOwnership(placement, user.id);
  } else if (user.roles.includes('COMPANY_SUPERVISOR')) {
    await assertCompanySupervisorScope(placement, user.id);
  } else if (isManagerRole) {
    await assertHodScope(user, placement);
  } else {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }

  const updated = await prisma.placement.update({
    where: { id: placementId },
    data: {
      companyOfficialName: details.companyOfficialName?.trim() || null,
      companyOfficialTitle: details.companyOfficialTitle?.trim() || null,
      companyOfficialEmail: details.companyOfficialEmail?.trim() || null,
      companyOfficialPhone: details.companyOfficialPhone?.trim() || null,
      companySignedAt: details.companySignedAt ? new Date(details.companySignedAt) : null,
      acceptanceLetterNumber: details.acceptanceLetterNumber?.trim() || null,
      stipendOffered: details.stipendOffered || false,
      stipendAmount: details.stipendAmount || null,
      stipendCurrency: details.stipendCurrency || 'ETB',
      stipendFrequency: details.stipendFrequency?.trim() || null,
      stipendNotes: details.stipendNotes?.trim() || null,
    },
    select: PLACEMENT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCEPTANCE_REVIEWED,
    entityType: 'Placement',
    entityId: placementId,
    newValue: {
      companyOfficialName: details.companyOfficialName,
      stipendOffered: details.stipendOffered,
      stipendAmount: details.stipendAmount,
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Verify company stamp on acceptance letter (Task #5)
 * Authorization: COORDINATOR or HOD (own department)
 */
export async function verifyCompanyStamp(placementId, verified, user, req) {
  const prisma = getPrisma();
  const placement = await assertPlacement(placementId);

  if (!isManager(user)) {
    throw new AppError('Only coordinators or HODs can verify company stamps', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  await assertHodScope(user, placement);

  if (placement.status !== 'COMPANY_ACCEPTED' && placement.status !== 'ACTIVE') {
    throw new AppError(
      'Stamp verification can only be done after acceptance is verified',
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const updated = await prisma.placement.update({
    where: { id: placementId },
    data: {
      companyStampVerified: verified,
      companyStampVerifiedAt: verified ? new Date() : null,
      companyStampVerifiedBy: verified ? user.id : null,
    },
    select: { ...PLACEMENT_SELECT, companyStampVerified: true, companyStampVerifiedAt: true },
  });

  await writeAuditLog({
    userId: user.id,
    action: verified ? AuditAction.ACCEPTANCE_VERIFIED : AuditAction.ACCEPTANCE_REVIEWED,
    entityType: 'Placement',
    entityId: placementId,
    newValue: { companyStampVerified: verified },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Get complete acceptance details including company official info and stipend (Task #5)
 */
export async function getAcceptanceDetails(placementId, user) {
  const placement = await assertPlacement(placementId);
  
  // Authorization
  if (user.roles.includes('STUDENT')) {
    await assertStudentOwnership(placement, user.id);
  } else if (user.roles.includes('COMPANY_SUPERVISOR')) {
    await assertCompanySupervisorScope(placement, user.id);
  } else if (isManager(user)) {
    await assertHodScope(user, placement);
  } else {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }

  const doc = await getLatestAcceptanceDocument(placementId);
  const prisma = getPrisma();
  
  // Get full placement with acceptance details
  const fullPlacement = await prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      ...PLACEMENT_SELECT,
      companyOfficialName: true,
      companyOfficialTitle: true,
      companyOfficialEmail: true,
      companyOfficialPhone: true,
      companySignedAt: true,
      companyStampVerified: true,
      companyStampVerifiedAt: true,
      acceptanceLetterNumber: true,
      stipendOffered: true,
      stipendAmount: true,
      stipendCurrency: true,
      stipendFrequency: true,
      stipendNotes: true,
      stampVerifier: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  return {
    ...toAcceptanceResponse(doc, fullPlacement),
    companyOfficial: {
      name: fullPlacement.companyOfficialName,
      title: fullPlacement.companyOfficialTitle,
      email: fullPlacement.companyOfficialEmail,
      phone: fullPlacement.companyOfficialPhone,
      signedAt: fullPlacement.companySignedAt,
    },
    stamp: {
      verified: fullPlacement.companyStampVerified,
      verifiedAt: fullPlacement.companyStampVerifiedAt,
      verifiedBy: fullPlacement.stampVerifier
        ? { id: fullPlacement.stampVerifier.id, firstName: fullPlacement.stampVerifier.firstName, lastName: fullPlacement.stampVerifier.lastName }
        : null,
    },
    acceptanceLetterNumber: fullPlacement.acceptanceLetterNumber,
    stipend: {
      offered: fullPlacement.stipendOffered,
      amount: fullPlacement.stipendAmount ? parseFloat(fullPlacement.stipendAmount) : null,
      currency: fullPlacement.stipendCurrency,
      frequency: fullPlacement.stipendFrequency,
      notes: fullPlacement.stipendNotes,
    },
  };
}
