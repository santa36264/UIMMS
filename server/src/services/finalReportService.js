import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { resolvePlacementAccess } from './stage12Scopes.js';

/**
 * Final Report workflow service (Master Fixation).
 *
 * One report per placement (@unique placementId). Students create+submit on
 * their own placement; draft edits are limited to status DRAFT; review
 * transitions (UNDER_REVIEW → APPROVED / REVISION_REQUIRED / REJECTED) are
 * performed by COORDINATOR / HOD (department-scoped) / ACADEMIC_SUPERVISOR
 * (approved assignment to the placement).
 *
 * No university policy is invented here: every transition below is driven by
 * the existing FinalReportStatus enum in the schema.
 */

const REPORT_SELECT = {
  id: true,
  placementId: true,
  documentId: true,
  submittedAt: true,
  status: true,
  reviewedByUserId: true,
  reviewedAt: true,
  comments: true,
  createdAt: true,
  updatedAt: true,
  document: {
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSize: true,
      status: true,
      type: true,
    },
  },
};

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

async function getReportByPlacementId(prisma, placementId) {
  return prisma.finalReport.findUnique({
    where: { placementId },
    select: REPORT_SELECT,
  });
}

/** Reviewer roles: COORDINATOR / HOD / ACADEMIC_SUPERVISOR(assigned). */
async function assertReviewerScope(user, placementId) {
  const placement = await resolvePlacementAccess(user, placementId);
  const roles = user.roles || [];
  if (roles.includes('COORDINATOR') || roles.includes('HOD')) return placement;
  if (roles.includes('ACADEMIC_SUPERVISOR')) return placement;
  throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
}

export async function getFinalReport({ user, placementId }) {
  const prisma = getPrisma();
  await resolvePlacementAccess(user, placementId);
  const report = await getReportByPlacementId(prisma, placementId);
  return report;
}

export async function submitFinalReport({ user, placementId, payload, req }) {
  const prisma = getPrisma();
  const placement = await resolvePlacementAccess(user, placementId);

  if (!(user.roles || []).includes('STUDENT')) {
    throw new AppError('Only a student can submit a final report', { status: 403, code: 'FORBIDDEN' });
  }

  const existing = await prisma.finalReport.findUnique({ where: { placementId } });
  if (existing) {
    throw new AppError('A final report already exists for this placement', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const document = await prisma.document.findUnique({ where: { id: payload.documentId } });
  if (!document || document.placementId !== placement.id) {
    throw new AppError('Final report document not found for this placement', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  if (document.type !== 'FINAL_REPORT') {
    throw new AppError('The document must be a FINAL_REPORT type', { status: 422, code: 'VALIDATION' });
  }
  if (document.status === 'REJECTED') {
    throw new AppError('A rejected document cannot be submitted', { status: 422, code: 'VALIDATION' });
  }

  const report = await prisma.finalReport.create({
    data: {
      placementId: placement.id,
      documentId: document.id,
      comments: payload.comments,
      status: 'SUBMITTED',
      submittedAt: new Date(),
    },
    select: REPORT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.FINAL_REPORT_SUBMITTED,
    entityType: 'FinalReport',
    entityId: report.id,
    newValue: { placementId: placement.id, documentId: document.id, status: report.status },
    ...auditCtx(req),
  });
  return report;
}

export async function reviewFinalReport({ user, reportId, payload, req }) {
  const prisma = getPrisma();
  const report = await prisma.finalReport.findUnique({
    where: { id: reportId },
    select: { ...REPORT_SELECT, placementId: true },
  });
  if (!report) {
    throw new AppError('Final report not found', { status: 404, code: 'NOT_FOUND' });
  }

  const roles = user.roles || [];
  if (roles.includes('STUDENT')) {
    // Student draft edits: only while DRAFT and only on their own placement.
    await resolvePlacementAccess(user, report.placementId);
    if (report.status !== 'DRAFT') {
      throw new AppError('Only draft final reports can be edited by the student', {
        status: 409,
        code: 'CONFLICT',
      });
    }
    const data = {};
    if (payload.documentId !== undefined) data.documentId = payload.documentId;
    if (payload.comments !== undefined) data.comments = payload.comments;
    if (payload.status && payload.status !== 'DRAFT') {
      throw new AppError('Students cannot set this status', { status: 403, code: 'FORBIDDEN' });
    }
    return prisma.finalReport.update({ where: { id: reportId }, data, select: REPORT_SELECT });
  }

  await assertReviewerScope(user, report.placementId);

  const reviewerCanStart = report.status === 'SUBMITTED' && payload.status === 'UNDER_REVIEW';
  const reviewerCanFinish =
    report.status === 'UNDER_REVIEW' &&
    ['APPROVED', 'REVISION_REQUIRED', 'REJECTED'].includes(payload.status);

  if (!reviewerCanStart && !reviewerCanFinish) {
    throw new AppError(`Invalid review transition (${report.status} → ${payload.status})`, {
      status: 409,
      code: 'CONFLICT',
    });
  }
  if (['REVISION_REQUIRED', 'REJECTED'].includes(payload.status) && !payload.comments) {
    throw new AppError('comments are required for this review decision', {
      status: 422,
      code: 'VALIDATION',
    });
  }

  const updated = await prisma.finalReport.update({
    where: { id: reportId },
    data: {
      status: payload.status,
      comments: payload.comments ?? report.comments,
      reviewedByUserId: user.id,
      reviewedAt: new Date(),
    },
    select: REPORT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.FINAL_REPORT_REVIEWED,
    entityType: 'FinalReport',
    entityId: reportId,
    oldValue: { status: report.status },
    newValue: { status: updated.status, comments: updated.comments },
    ...auditCtx(req),
  });
  return updated;
}

export default { getFinalReport, submitFinalReport, reviewFinalReport };