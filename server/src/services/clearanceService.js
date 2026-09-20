import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getHodProfileForUser,
  isManager,
  loadPlacement,
} from './stage12Scopes.js';

/**
 * Clearance Workflow service (Phase I).
 *
 * Three clearance types: COMPANY | DEPARTMENT | UNIVERSITY
 * Status: PENDING → CLEARED / REJECTED
 *
 * Authorization:
 *  - STUDENT: view own clearance records.
 *  - COMPANY_SUPERVISOR: clear COMPANY clearance for authorized placements.
 *  - HOD: clear DEPARTMENT clearance (own department only).
 *  - COORDINATOR: clear UNIVERSITY clearance + see all.
 */

// ─── Initialise clearance records for a newly activated placement ──────────────

export async function initClearance(placementId, tx) {
  const prisma = tx ?? getPrisma();
  const types = ['COMPANY', 'DEPARTMENT', 'UNIVERSITY'];
  await prisma.clearanceRecord.createMany({
    data: types.map(clearanceType => ({ placementId, clearanceType, status: 'PENDING' })),
    skipDuplicates: true,
  });
}

// ─── Get clearance status for a placement ─────────────────────────────────────

export async function getStatus(user, placementId) {
  const prisma = getPrisma();
  await assertAccess(user, placementId);

  const records = await prisma.clearanceRecord.findMany({
    where: { placementId },
    include: {
      clearedBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { clearanceType: 'asc' },
  });

  const allCleared = records.length > 0 && records.every(r => r.status === 'CLEARED');
  return { records, allCleared };
}

// ─── Grant clearance ──────────────────────────────────────────────────────────

export async function grant(user, placementId, clearanceType, notes, req) {
  await assertCanGrant(user, placementId, clearanceType);
  const prisma = getPrisma();

  const existing = await prisma.clearanceRecord.findUnique({
    where: { placementId_clearanceType: { placementId, clearanceType } },
  });
  if (!existing) throw new AppError('Clearance record not found — has this placement been activated?', 404, 'NOT_FOUND');
  if (existing.status === 'CLEARED') throw new AppError('Already cleared', 409, 'CONFLICT');

  const updated = await prisma.clearanceRecord.update({
    where: { placementId_clearanceType: { placementId, clearanceType } },
    data: { status: 'CLEARED', clearedByUserId: user.id, clearedAt: new Date(), notes: notes ?? null },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.CLEARANCE_GRANTED,
    entityType: 'ClearanceRecord', entityId: updated.id,
    newValue: JSON.stringify({ placementId, clearanceType }),
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

// ─── Reject clearance ─────────────────────────────────────────────────────────

export async function reject(user, placementId, clearanceType, reason, req) {
  if (!reason?.trim()) throw new AppError('A rejection reason is required', 422, 'UNPROCESSABLE');
  await assertCanGrant(user, placementId, clearanceType);
  const prisma = getPrisma();

  const existing = await prisma.clearanceRecord.findUnique({
    where: { placementId_clearanceType: { placementId, clearanceType } },
  });
  if (!existing) throw new AppError('Clearance record not found', 404, 'NOT_FOUND');

  const updated = await prisma.clearanceRecord.update({
    where: { placementId_clearanceType: { placementId, clearanceType } },
    data: { status: 'REJECTED', clearedByUserId: user.id, clearedAt: new Date(), rejectionReason: reason.trim() },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.CLEARANCE_REJECTED,
    entityType: 'ClearanceRecord', entityId: updated.id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

// ─── Access helpers ───────────────────────────────────────────────────────────

async function assertAccess(user, placementId) {
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    await assertStudentOwnPlacement(placementId, sp.id);
    return;
  }
  if (user.roles.includes('COORDINATOR')) return;
  if (user.roles.includes('HOD')) {
    const hod = await getHodProfileForUser(user);
    const p   = await loadPlacement(placementId);
    if (p.departmentId !== hod.departmentId)
      throw new AppError('Not found', 404, 'NOT_FOUND');
    return;
  }
  if (user.roles.includes('COMPANY_SUPERVISOR')) return; // scoped in grant
  if (user.roles.includes('ACADEMIC_SUPERVISOR')) return;
  throw new AppError('Insufficient permissions', 403, 'FORBIDDEN');
}

async function assertCanGrant(user, placementId, clearanceType) {
  if (clearanceType === 'COMPANY') {
    if (!user.roles.some(r => ['COMPANY_SUPERVISOR', 'COORDINATOR'].includes(r)))
      throw new AppError('Only company supervisors or coordinators can grant company clearance', 403, 'FORBIDDEN');
  } else if (clearanceType === 'DEPARTMENT') {
    if (!user.roles.some(r => ['HOD', 'COORDINATOR'].includes(r)))
      throw new AppError('Only HOD or coordinators can grant department clearance', 403, 'FORBIDDEN');
    if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
      const hod = await getHodProfileForUser(user);
      const p   = await loadPlacement(placementId);
      if (p.departmentId !== hod.departmentId)
        throw new AppError('Not found', 404, 'NOT_FOUND');
    }
  } else if (clearanceType === 'UNIVERSITY') {
    if (!user.roles.includes('COORDINATOR'))
      throw new AppError('Only coordinators can grant university clearance', 403, 'FORBIDDEN');
  } else {
    throw new AppError('Invalid clearance type', 422, 'UNPROCESSABLE');
  }
}
