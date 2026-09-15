import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Data export service (Phase 3).
 *
 * CSV only (deterministic, spreadsheet-friendly, Turkish-safe via BOM).
 * Access is COORDINATOR (all data, optional ?departmentId filter) or HOD
 * (own department only — never overridable by a client-supplied id).
 *
 * Every export is journaled to the audit log (EXPORT_PERFORMED) with the
 * scope and any department filter used.
 */

function isoDate(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

/** Escape a single CSV field. */
function csvField(value) {
  let s = value == null ? '' : String(value);
  // Formula-injection guard (Area 29/P15): neutralize cells that could be
  // interpreted by Excel as a formula (= + - @ and tab/CR-prefixed text).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serialize rows against an explicit column list (stable headers even with 0 rows). */
export function toCSV(columns, rows) {
  const lines = [columns.map(csvField).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => csvField(row[c])).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Resolve the effective Prisma `where` for placements based on the actor.
 * HOD is pinned to their own department; COORDINATOR is optionally filtered.
 */
export async function resolvePlacementWhere(user, departmentId) {
  const prisma = getPrisma();
  const roles = user.roles ?? [];
  if (roles.includes('HOD')) {
    const hod = await prisma.hodProfile.findUnique({
      where: { userId: user.id },
      select: { departmentId: true, isActive: true },
    });
    if (!hod || !hod.isActive) {
      throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
    }
    return { departmentId: hod.departmentId };
  }
  return departmentId ? { departmentId } : {};
}

// ============================================================
// ROW PROVIDERS (explicit columns => stable headers with 0 rows)
// ============================================================

const STUDENT_COLUMNS = ['Student ID', 'Full Name', 'Email', 'Mobile', 'Department', 'Program', 'Academic Level', 'Gender', 'Profile ID'];

async function studentsRows(where) {
  const prisma = getPrisma();
  const rows = await prisma.studentProfile.findMany({
    where: { department: { id: where.departmentId } },
    orderBy: { studentId: 'asc' },
    select: {
      id: true,
      studentId: true,
      programName: true,
      academicLevel: true,
      gender: true,
      phone: true,
      user: { select: { firstName: true, lastName: true, email: true } },
      department: { select: { name: true } },
    },
  });
  return rows.map(({ id, user, department, phone, ...r }) => ({
    'Student ID': r.studentId,
    'Full Name': `${user.firstName} ${user.lastName}`,
    Email: user.email,
    Mobile: phone ?? '',
    Department: department.name,
    Program: r.programName,
    'Academic Level': r.academicLevel,
    Gender: r.gender ?? '',
    'Profile ID': id,
  }));
}

const PLACEMENT_COLUMNS = ['Student ID', 'Student Name', 'Student Email', 'Organization', 'Department', 'Company Supervisor', 'Start Date', 'Expected End Date', 'Actual End Date', 'Status', 'Placement ID'];

async function placementsRows(where) {
  const prisma = getPrisma();
  const rows = await prisma.placement.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
      actualEndDate: true,
      student: {
        select: {
          studentId: true,
          user: { select: { firstName: true, lastName: true, email: true } },
          department: { select: { name: true } },
        },
      },
      organization: { select: { name: true } },
      companySupervisor: { select: { user: { select: { firstName: true, lastName: true } } } },
    },
  });
  return rows.map(({ id, student, organization, companySupervisor, ...p }) => ({
    'Student ID': student.studentId,
    'Student Name': `${student.user.firstName} ${student.user.lastName}`,
    'Student Email': student.user.email,
    Organization: organization.name,
    Department: student.department.name,
    'Company Supervisor': companySupervisor
      ? `${companySupervisor.user.firstName} ${companySupervisor.user.lastName}`
      : '',
    'Start Date': isoDate(p.startDate),
    'Expected End Date': isoDate(p.expectedEndDate),
    'Actual End Date': isoDate(p.actualEndDate),
    Status: p.status,
    'Placement ID': id,
  }));
}

const FINAL_RESULT_COLUMNS = ['Student ID', 'Student Name', 'Student Email', 'Organization', 'Department', 'Final Score', 'Grade', 'Status', 'Last Updated At', 'Result ID'];

async function finalResultsRows(where) {
  const prisma = getPrisma();
  const rows = await prisma.finalResult.findMany({
    where: { placement: where },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      finalScore: true,
      grade: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      placement: {
        select: {
          student: {
            select: {
              studentId: true,
              user: { select: { firstName: true, lastName: true, email: true } },
              department: { select: { name: true } },
            },
          },
          organization: { select: { name: true } },
        },
      },
    },
  });
  return rows.map(({ id, placement, ...r }) => ({
    'Student ID': placement.student.studentId,
    'Student Name': `${placement.student.user.firstName} ${placement.student.user.lastName}`,
    'Student Email': placement.student.user.email,
    Organization: placement.organization.name,
    Department: placement.student.department.name,
    'Final Score': r.finalScore ?? '',
    Grade: r.grade ?? '',
    Status: r.status,
    'Last Updated At': isoDate(r.updatedAt),
    'Result ID': id,
  }));
}

const PROVIDERS = {
  students: { columns: STUDENT_COLUMNS, fetch: studentsRows },
  placements: { columns: PLACEMENT_COLUMNS, fetch: placementsRows },
  'final-results': { columns: FINAL_RESULT_COLUMNS, fetch: finalResultsRows },
};

const FILENAME_PREFIX = {
  students: 'students',
  placements: 'placements',
  'final-results': 'final_results',
};

/**
 * Run an export: resolve scope, build CSV, audit, return { filename, csv }.
 */
export async function runExport({ user, scope, departmentId, req }) {
  const provider = PROVIDERS[scope];
  if (!provider) {
    throw new AppError('Unknown export scope', { status: 400, code: 'BAD_REQUEST' });
  }

  const where = await resolvePlacementWhere(user, departmentId);
  const rows = await provider.fetch(where);
  const csv = toCSV(provider.columns, rows);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${FILENAME_PREFIX[scope]}_${dateStamp}.csv`;

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EXPORT_PERFORMED,
    entityType: 'Export',
    entityId: scope,
    newValue: { scope, departmentId: where.departmentId ?? null, rows: rows.length },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return { filename, csv, rowCount: rows.length };
}

export default { runExport, toCSV, resolvePlacementWhere };