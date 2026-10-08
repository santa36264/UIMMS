import crypto from 'node:crypto';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { generateSupportLetterPdf } from '../utils/pdfService.js';
import { notifySupportLetterGenerated } from './notificationService.js';
import { resolvePlacementAccess } from './stage12Scopes.js';
import { generateReferenceNumber, DocumentTypes } from './referenceNumberService.js';

/**
 * Support letter service — official university placement-support document.
 *
 * Workflow:
 *   1. Coordinator generates a letter for an approved/placed placement.
 *   2. A unique letterNumber + cryptographically random qrToken are created.
 *   3. The PDF is generated server-side and stored.
 *   4. Placement status is updated to LETTER_GENERATED (transactional).
 *   5. A public endpoint allows anyone with the QR token to verify authenticity.
 *
 * Security:
 *   - qrToken is cryptographically random, never predictable, never student data.
 *   - Public verification never exposes private student information.
 *   - No silent regeneration — duplicate letter → 409.
 */

// ============================================================
// SELECT SHAPES
// ============================================================

const LETTER_SELECT = {
  id: true,
  placementId: true,
  letterNumber: true,
  issueDate: true,
  generatedAt: true,
  generatedByUserId: true,
  qrToken: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  placement: {
    select: {
      id: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
      placementSource: true,
      student: {
        select: {
          id: true,
          studentId: true,
          user: { select: { firstName: true, lastName: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      },
      organization: { select: { id: true, name: true } },
      department: { select: { id: true, name: true, code: true } },
      academicYear: { select: { id: true, name: true } },
    },
  },
  generatedBy: { select: { id: true, firstName: true, lastName: true } },
};

// ============================================================
// HELPERS
// ============================================================

/**
 * Generate a cryptographically random opaque QR token.
 * 32 bytes = 256 bits of entropy, hex-encoded = 64 chars.
 */
function generateQrToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Generate the next unique letter number using the new reference sequencing system.
 * Format: PREFIX/TYPE/COUNTER/YEAR (e.g., KIOT/UIL/001/2018)
 * Uses atomic database counter with year-based sequencing.
 */
async function generateLetterNumber(tx) {
  const result = await generateReferenceNumber(DocumentTypes.SUPPORT_LETTER, { tx });
  return result.referenceNumber;
}

// ============================================================
// GENERATE SUPPORT LETTER
// ============================================================

export async function generateSupportLetter(placementId, actor, req) {
  const prisma = getPrisma();

  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
    include: {
      student: {
        select: {
          id: true,
          studentId: true,
          user: { select: { id: true, firstName: true, lastName: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      },
      organization: { select: { id: true, name: true } },
      department: { select: { id: true, name: true, code: true } },
      academicYear: { select: { id: true, name: true } },
      supportLetter: { select: { id: true } },
    },
  });

  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }

  const allowedStatuses = ['APPROVED', 'LETTER_GENERATED', 'COMPANY_ACCEPTED', 'ACTIVE', 'COMPLETED'];
  if (!allowedStatuses.includes(placement.status)) {
    throw new AppError(
      `Placement must be in an approved state to generate a support letter (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  if (placement.supportLetter) {
    throw new AppError(
      'A support letter already exists for this placement. Regeneration is not supported.',
      { status: 409, code: 'CONFLICT' }
    );
  }

  let pdfResult = null;

  const result = await prisma.$transaction(async (tx) => {
    const letterNumber = await generateLetterNumber(tx);
    const qrToken = generateQrToken();
    const issueDate = new Date();

    const letter = await tx.supportLetter.create({
      data: {
        placementId: placement.id,
        letterNumber,
        issueDate,
        generatedByUserId: actor.id,
        qrToken,
        status: 'GENERATED',
      },
      select: {
        id: true,
        placementId: true,
        letterNumber: true,
        issueDate: true,
        generatedAt: true,
        generatedByUserId: true,
        qrToken: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.placement.update({
      where: { id: placement.id },
      data: { status: 'LETTER_GENERATED' },
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId: placement.id,
        fromStatus: placement.status,
        toStatus: 'LETTER_GENERATED',
        changedByUserId: actor.id,
        reason: `Support letter ${letterNumber} generated`,
      },
    });

    return { letter, letterNumber, qrToken, issueDate };
  });

  try {
    pdfResult = await generateSupportLetterPdf({
      letterId:    result.letter.id,   // used as filename so download can find it
      letterNumber: result.letterNumber,
      issueDate: result.issueDate.toISOString().split('T')[0],
      student: {
        firstName: placement.student.user.firstName,
        lastName: placement.student.user.lastName,
        studentId: placement.student.studentId,
      },
      organization: { name: placement.organization.name },
      department: { name: placement.department.name, code: placement.department.code },
      placement: {
        startDate: placement.startDate,
        expectedEndDate: placement.expectedEndDate,
        placementSource: placement.placementSource,
        status: 'LETTER_GENERATED',
      },
      qrToken: result.qrToken,
    });

    // Update the support letter with the PDF file details
    await prisma.supportLetter.update({
      where: { id: result.letter.id },
      data: { 
        status: 'GENERATED',
        pdfFilePath: pdfResult.filePath,
        pdfFileName: pdfResult.fileName,
        pdfFileSize: pdfResult.fileSize,
      },
    });
  } catch (pdfErr) {
    console.error('PDF generation failed:', pdfErr);
    await prisma.supportLetter.update({
      where: { id: result.letter.id },
      data: { status: 'PDF_FAILED' },
    });
    pdfResult = null;
  }

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_GENERATED,
    entityType: 'SupportLetter',
    entityId: result.letter.id,
    newValue: {
      letterNumber: result.letterNumber,
      placementId: placement.id,
      pdfGenerated: !!pdfResult,
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifySupportLetterGenerated(placement, result.letterNumber);

  return {
    ...result.letter,
    pdfFile: pdfResult
      ? { fileName: pdfResult.fileName, mimeType: pdfResult.mimeType, fileSize: pdfResult.fileSize }
      : null,
  };
}

// ============================================================
// GET LETTER BY PLACEMENT
// ============================================================

export async function getSupportLetterByPlacement(placementId, user) {
  const prisma = getPrisma();

  // IDOR-prevention: place-based access scoping (student own / HOD dept /
  // coordinator all / CS org / AS assignment) before exposing the letter.
  await resolvePlacementAccess(user, placementId);

  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
    select: { id: true, studentId: true, supportLetter: { select: LETTER_SELECT } },
  });

  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (!placement.supportLetter) {
    throw new AppError('Support letter not found for this placement', { status: 404, code: 'NOT_FOUND' });
  }

  return placement.supportLetter;
}

// ============================================================
// DOWNLOAD PDF
// ============================================================

export async function getSupportLetterPdfPath(placementId, user) {
  const letter = await getSupportLetterByPlacement(placementId, user);

  const prisma = getPrisma();
  const fullLetter = await prisma.supportLetter.findUnique({
    where: { id: letter.id },
    select: { ...LETTER_SELECT, status: true, pdfFileName: true },
  });

  if (!fullLetter || fullLetter.status === 'PDF_FAILED') {
    throw new AppError('PDF not available for this support letter', { status: 404, code: 'NOT_FOUND' });
  }

  const dir = await import('node:path').then((m) =>
    m.default.resolve(process.cwd(), 'storage', 'support-letters')
  );
  const fs = await import('node:fs');

  if (!fs.default.existsSync(dir)) {
    throw new AppError('PDF not available', { status: 404, code: 'NOT_FOUND' });
  }

  // Prefer the stored file name (source of truth for the generated file).
  // Fall back to the letterId naming convention for legacy records whose
  // pdfFileName was not persisted.
  const candidates = [
    fullLetter.pdfFileName,
    `${fullLetter.id}.pdf`,
  ].filter(Boolean);

  for (const name of candidates) {
    const candidatePath = await import('node:path').then((m) =>
      m.default.join(dir, m.default.basename(name))
    );
    if (fs.default.existsSync(candidatePath)) {
      await writeAuditLog({
        userId: user.id,
        action: AuditAction.DOCUMENT_ACCESSED,
        entityType: 'SupportLetter',
        entityId: letter.id,
        ipAddress: null,
        userAgent: null,
      });
      return { filePath: candidatePath, letterNumber: letter.letterNumber };
    }
  }

  throw new AppError('PDF file not found on disk', { status: 404, code: 'NOT_FOUND' });
}

// ============================================================
// PUBLIC VERIFICATION (no authentication)
// ============================================================

const VERIFY_SELECT = {
  id: true,
  letterNumber: true,
  issueDate: true,
  status: true,
  generatedAt: true,
  placement: {
    select: {
      id: true,
      status: true,
      organization: { select: { id: true, name: true } },
    },
  },
};

/**
 * Verify a support letter from a code typed off the printed letter.
 *
 * Two code formats are in circulation and both must resolve:
 *   - the letter number (SL-2026-00002) — what a reader sees and types
 *   - the QR token      (64-char hex)   — what the printed QR encodes
 *
 * The token is matched first as the high-entropy identifier; the letter
 * number is then matched case-insensitively, since it is printed uppercase.
 */
export async function verifySupportLetter(code) {
  const prisma = getPrisma();
  const value = (code || '').trim();
  if (!value) return { valid: false };

  const letter =
    (await prisma.supportLetter.findUnique({
      where: { qrToken: value },
      select: VERIFY_SELECT,
    })) ||
    (await prisma.supportLetter.findFirst({
      where: { letterNumber: value.toUpperCase() },
      select: VERIFY_SELECT,
    }));

  if (!letter) {
    return { valid: false };
  }

  return {
    valid: true,
    letterNumber: letter.letterNumber,
    placementStatus: letter.placement.status,
    organization: letter.placement.organization.name,
    issueDate: letter.issueDate,
  };
}

export default {
  generateSupportLetter,
  getSupportLetterByPlacement,
  getSupportLetterPdfPath,
  verifySupportLetter,
};


// ============================================================
// DOCUMENT WORKFLOW STATE MACHINE (Task #2)
// ============================================================

/**
 * Approve a generated support letter (GENERATED → APPROVED)
 * Authorization: COORDINATOR or HOD (own department)
 */
export async function approveSupportLetter(letterId, actor, req) {
  const prisma = getPrisma();
  
  const letter = await prisma.supportLetter.findUnique({
    where: { id: letterId },
    include: {
      placement: {
        include: {
          department: { select: { id: true } },
          student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
        },
      },
    },
  });

  if (!letter) {
    throw new AppError('Support letter not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (letter.status !== 'GENERATED') {
    throw new AppError(
      `Letter must be in GENERATED status to approve (current: ${letter.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  // Authorization: COORDINATOR can approve all, HOD can approve own department
  if (!actor.roles.includes('COORDINATOR')) {
    if (!actor.roles.includes('HOD')) {
      throw new AppError('Only coordinators or HODs can approve support letters', { status: 403, code: 'FORBIDDEN' });
    }
    
    // HOD must own the department
    const hodProfile = await prisma.hodProfile.findUnique({
      where: { userId: actor.id },
      select: { departmentId: true, isActive: true },
    });

    if (!hodProfile || !hodProfile.isActive || hodProfile.departmentId !== letter.placement.department.id) {
      throw new AppError('HOD can only approve letters for their own department', { status: 403, code: 'FORBIDDEN' });
    }
  }

  const updated = await prisma.supportLetter.update({
    where: { id: letterId },
    data: {
      status: 'APPROVED',
      approvedAt: new Date(),
      approvedByUserId: actor.id,
    },
    select: LETTER_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_APPROVED,
    entityType: 'SupportLetter',
    entityId: letterId,
    newValue: { letterNumber: letter.letterNumber, approvedBy: actor.id },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Sign an approved support letter (APPROVED → SIGNED)
 * Authorization: COORDINATOR only (authorized signatory)
 */
export async function signSupportLetter(letterId, actor, req) {
  const prisma = getPrisma();

  if (!actor.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators can sign support letters', { status: 403, code: 'FORBIDDEN' });
  }

  const letter = await prisma.supportLetter.findUnique({
    where: { id: letterId },
    select: { ...LETTER_SELECT, letterNumber: true },
  });

  if (!letter) {
    throw new AppError('Support letter not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (letter.status !== 'APPROVED') {
    throw new AppError(
      `Letter must be in APPROVED status to sign (current: ${letter.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const updated = await prisma.supportLetter.update({
    where: { id: letterId },
    data: {
      status: 'SIGNED',
      signedAt: new Date(),
      signedByUserId: actor.id,
    },
    select: LETTER_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_SIGNED,
    entityType: 'SupportLetter',
    entityId: letterId,
    newValue: { letterNumber: letter.letterNumber },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Stamp a signed support letter (SIGNED → STAMPED)
 * Authorization: COORDINATOR only (official stamp holder)
 */
export async function stampSupportLetter(letterId, actor, req) {
  const prisma = getPrisma();

  if (!actor.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators can stamp support letters', { status: 403, code: 'FORBIDDEN' });
  }

  const letter = await prisma.supportLetter.findUnique({
    where: { id: letterId },
    select: { ...LETTER_SELECT, letterNumber: true },
  });

  if (!letter) {
    throw new AppError('Support letter not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (letter.status !== 'SIGNED') {
    throw new AppError(
      `Letter must be in SIGNED status to stamp (current: ${letter.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const updated = await prisma.supportLetter.update({
    where: { id: letterId },
    data: {
      status: 'STAMPED',
      stampedAt: new Date(),
      stampedByUserId: actor.id,
    },
    select: LETTER_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_STAMPED,
    entityType: 'SupportLetter',
    entityId: letterId,
    newValue: { letterNumber: letter.letterNumber },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Issue a stamped support letter (STAMPED → ISSUED)
 * Final step - letter is now officially issued to student
 * Authorization: COORDINATOR only
 */
export async function issueSupportLetter(letterId, actor, req) {
  const prisma = getPrisma();

  if (!actor.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators can issue support letters', { status: 403, code: 'FORBIDDEN' });
  }

  const letter = await prisma.supportLetter.findUnique({
    where: { id: letterId },
    select: { ...LETTER_SELECT, letterNumber: true },
  });

  if (!letter) {
    throw new AppError('Support letter not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (letter.status !== 'STAMPED') {
    throw new AppError(
      `Letter must be in STAMPED status to issue (current: ${letter.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const updated = await prisma.supportLetter.update({
    where: { id: letterId },
    data: {
      status: 'ISSUED',
      issuedAt: new Date(),
    },
    select: LETTER_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_ISSUED,
    entityType: 'SupportLetter',
    entityId: letterId,
    newValue: { letterNumber: letter.letterNumber },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  // Notify student that letter is now issued
  await notifySupportLetterGenerated(letter.placement, letter.letterNumber);

  return updated;
}

/**
 * Revoke a support letter (any status → REVOKED)
 * Authorization: COORDINATOR only
 */
export async function revokeSupportLetter(letterId, reason, actor, req) {
  const prisma = getPrisma();

  if (!actor.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators can revoke support letters', { status: 403, code: 'FORBIDDEN' });
  }

  if (!reason || !reason.trim()) {
    throw new AppError('Revocation reason is required', { status: 422, code: 'UNPROCESSABLE' });
  }

  const letter = await prisma.supportLetter.findUnique({
    where: { id: letterId },
    select: { ...LETTER_SELECT, letterNumber: true, status: true },
  });

  if (!letter) {
    throw new AppError('Support letter not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (letter.status === 'REVOKED') {
    throw new AppError('Letter is already revoked', { status: 409, code: 'CONFLICT' });
  }

  const updated = await prisma.supportLetter.update({
    where: { id: letterId },
    data: {
      status: 'REVOKED',
      revokedAt: new Date(),
      revokedByUserId: actor.id,
      revocationReason: reason.trim(),
    },
    select: LETTER_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.SUPPORT_LETTER_REVOKED,
    entityType: 'SupportLetter',
    entityId: letterId,
    newValue: { letterNumber: letter.letterNumber, reason: reason.trim() },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}
