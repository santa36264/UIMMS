import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getCompanySupervisorProfileForUser,
  assertCompanySupervisorPlacementScope,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getHodProfileForUser,
  isManager,
  loadPlacement,
} from './stage12Scopes.js';

/**
 * Attendance service — Stage 12.
 *
 * Uses the existing AttendanceRecord model with unique(placementId, attendanceDate).
 *
 * Who can RECORD attendance:
 *   COORDINATOR / HOD                 — administrative
 *   COMPANY_SUPERVISOR                — for their org's placements
 *   ACADEMIC_SUPERVISOR               — for approved-assigned placements
 * Who can VIEW:
 *   STUDENT                           — own placement only
 *   All above roles                   — within their scope
 */

const RECORD_SELECT = {
  id: true,
  placementId: true,
  attendanceDate: true,
  status: true,
  notes: true,
  recordedByUserId: true,
  createdAt: true,
  updatedAt: true,
  placement: {
    select: {
      id: true,
      student: {
        select: {
          id: true,
          studentId: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
            },
          },
        },
      },
      organization: {
        select: {
          id: true,
          name: true,
          city: true,
        },
      },
      department: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
      companySupervisor: {
        select: {
          id: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
            },
          },
        },
      },
      supervisorAssignments: {
        where: { status: 'APPROVED' },
        select: {
          academicSupervisor: {
            select: {
              id: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
        },
      },
    },
  },
  recordedBy: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
    },
  },
};

const ALLOWED_SORT = ['attendanceDate', 'status', 'createdAt'];

function buildAuditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────────────────────────────────────

export async function listAttendance(user, query) {
  const prisma = getPrisma();
  const { 
    placementId, 
    status, 
    dateFrom, 
    dateTo, 
    studentName, 
    departmentId, 
    organizationId,
    page, 
    limit, 
    sortBy, 
    sortOrder 
  } = query;

  let where = {};
  if (placementId) where.placementId = placementId;
  if (status)      where.status = status;
  if (dateFrom || dateTo) {
    where.attendanceDate = {};
    if (dateFrom) where.attendanceDate.gte = new Date(dateFrom);
    if (dateTo)   where.attendanceDate.lte = new Date(dateTo);
  }

  // Filter by student name or ID
  if (studentName) {
    where.placement = {
      ...(where.placement || {}),
      student: {
        OR: [
          { studentId: { contains: studentName } },
          { user: { firstName: { contains: studentName } } },
          { user: { lastName: { contains: studentName } } },
        ],
      },
    };
  }

  // Filter by department
  if (departmentId) {
    where.placement = {
      ...(where.placement || {}),
      departmentId: departmentId,
    };
  }

  // Filter by organization
  if (organizationId) {
    where.placement = {
      ...(where.placement || {}),
      organizationId: organizationId,
    };
  }

  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    where.placement = { studentId: sp.id };
    if (placementId) await assertStudentOwnPlacement(placementId, sp.id, false);
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (placementId) {
      await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, false);
    } else {
      where.placement = { organizationId: cs.organizationId };
    }
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    if (placementId) {
      await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    } else {
      where.placement = {
        supervisorAssignments: { some: { academicSupervisorId: as.id, status: 'APPROVED' } },
      };
    }
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    where.placement = { ...(where.placement || {}), departmentId: hod.departmentId };
  }

  const [total, items] = await prisma.$transaction([
    prisma.attendanceRecord.count({ where }),
    prisma.attendanceRecord.findMany({
      where,
      select: RECORD_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'attendanceDate'),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET ONE
// ─────────────────────────────────────────────────────────────────────────────

export async function getAttendanceRecord(id, user) {
  const prisma = getPrisma();
  const record = await prisma.attendanceRecord.findUnique({
    where: { id },
    select: RECORD_SELECT,
  });
  if (!record) throw new AppError('Attendance record not found', { status: 404, code: 'NOT_FOUND' });

  const p = record.placement;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.student.id !== sp.id) throw new AppError('Attendance record not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (p.organization.id !== cs.organizationId) throw new AppError('Attendance record not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    await assertAcademicSupervisorPlacementScope(p.id, as.id, false);
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.department.id !== hod.departmentId) throw new AppError('Attendance record not found', { status: 404, code: 'NOT_FOUND' });
  }

  return record;
}

// ─────────────────────────────────────────────────────────────────────────────
// RECORD ATTENDANCE (COORDINATOR / HOD / COMPANY_SUPERVISOR / ACADEMIC_SUPERVISOR)
// ─────────────────────────────────────────────────────────────────────────────

export async function recordAttendance(body, user, req) {
  const prisma = getPrisma();
  const { placementId, attendanceDate, status, notes } = body;

  // Verify caller has scope over this placement
  await assertRecorderScope(user, placementId);

  // Placement must be ACTIVE to record new attendance
  const placement = await loadPlacement(placementId);
  if (!placement) throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  if (placement.status !== 'ACTIVE') {
    throw new AppError(`Attendance can only be recorded for active placements (current: ${placement.status})`, {
      status: 422, code: 'UNPROCESSABLE',
    });
  }

  let record;
  try {
    record = await prisma.attendanceRecord.create({
      data: {
        placementId,
        attendanceDate: new Date(attendanceDate),
        status,
        notes: notes || null,
        recordedByUserId: user.id,
      },
      select: RECORD_SELECT,
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('Attendance already recorded for this placement and date', {
        status: 409, code: 'CONFLICT',
      });
    }
    throw err;
  }

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ATTENDANCE_RECORDED,
    entityType: 'AttendanceRecord',
    entityId: record.id,
    newValue: { placementId, attendanceDate, status },
    ...buildAuditCtx(req),
  });

  return record;
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE ATTENDANCE
// ─────────────────────────────────────────────────────────────────────────────

export async function updateAttendance(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { id },
    select: { id: true, placementId: true, status: true },
  });
  if (!existing) throw new AppError('Attendance record not found', { status: 404, code: 'NOT_FOUND' });

  await assertRecorderScope(user, existing.placementId);

  const { status, notes } = body;
  const data = {};
  if (status !== undefined) data.status = status;
  if (notes !== undefined) data.notes = notes;

  const updated = await prisma.attendanceRecord.update({ where: { id }, data, select: RECORD_SELECT });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ATTENDANCE_UPDATED,
    entityType: 'AttendanceRecord',
    entityId: id,
    oldValue: { status: existing.status },
    newValue: data,
    ...buildAuditCtx(req),
  });

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL: verify recorder scope
// ─────────────────────────────────────────────────────────────────────────────

async function assertRecorderScope(user, placementId) {
  if (isManager(user)) return; // COORDINATOR / HOD always allowed (HOD dept-scope enforced at list level for reads)

  if (user.roles.includes('COMPANY_SUPERVISOR')) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, false);
    return;
  }

  if (user.roles.includes('ACADEMIC_SUPERVISOR')) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    return;
  }

  throw new AppError('Insufficient permissions to record attendance', { status: 403, code: 'FORBIDDEN' });
}

export default { listAttendance, getAttendanceRecord, recordAttendance, updateAttendance };
