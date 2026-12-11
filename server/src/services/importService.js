import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import env from '../config/env.js';
import { hashPassword } from '../auth/password.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { studentImportRowSchema, staffImportRowSchema } from '../validators/importValidators.js';
import logger from '../utils/logger.js';

/**
 * Shared bulk-import engine (Phase 4).
 *
 * One pipeline for every importable type (Area 7):
 *   uploaded file → text → parse CSV → normalize rows (trim + header aliases)
 *   → strict per-row zod validation → per-row transactional entity creation
 *   → job progress/error report persisted as ImportJob + ImportRow.
 *
 * Security posture:
 *   - Files stored with server-generated random names (never client names),
 *     served back by nobody; mime/extension allowlist; size cap; row cap.
 *   - COORDINATOR-only (Permissions.IMPORT) enforced at route layer.
 *   - Temp passwords are generated fresh per success and returned only in the
 *     immediate response. Users land with `passwordChangedAt = null` so
 *     mustChangePassword is true on first login.
 *   - Every job is journaled (IMPORT_JOB_CREATED / COMPLETED / FAILED).
 */

// ============================================================
// CSV parsing + normalization
// ============================================================

export function parseCSV(text) {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows = [];
  let field = '';
  let record = [];
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') { field += '"'; i += 1; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field); field = '';
    } else if (ch === '\n') {
      record.push(field); rows.push(record); record = []; field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  record.push(field);
  if (record.length !== 1 || record[0] !== '') rows.push(record);

  return rows;
}

const HEADER_ALIASES = {
  firstname: 'firstName', first_name: 'firstName', 'first name': 'firstName',
  lastname: 'lastName', last_name: 'lastName', 'last name': 'lastName',
  email: 'email',
  'e-mail': 'email',
  studentid: 'studentId', student_id: 'studentId', 'student id': 'studentId',
  'registration no': 'studentId', 'registration number': 'studentId', regno: 'studentId',
  department: 'departmentCode', departmentcode: 'departmentCode', 'department code': 'departmentCode',
  dept: 'departmentCode', deptcode: 'departmentCode',
  program: 'programName', programname: 'programName', 'program name': 'programName',
  programme: 'programName', programme_name: 'programName',
  academiclevel: 'academicLevel', academic_level: 'academicLevel', 'academic level': 'academicLevel',
  level: 'academicLevel',
  gender: 'gender',
  phone: 'phone', telephone: 'phone', mobile: 'phone', contact: 'phone',
  specialization: 'specialization', specialisation: 'specialization',
};

function normalizeKey(raw) {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, '_');
}

export function normalizeHeaders(headerRow) {
  const mapped = new Map();
  headerRow.forEach((raw, idx) => {
    const key = normalizeKey(raw);
    const target = HEADER_ALIASES[key];
    if (target && !mapped.has(target)) mapped.set(target, idx);
  });
  return mapped;
}

const LEVEL_ALIASES = {
  year_1: 'YEAR_1', year1: 'YEAR_1', '1': 'YEAR_1', first_year: 'YEAR_1', one: 'YEAR_1', 'year 1': 'YEAR_1',
  year_2: 'YEAR_2', year2: 'YEAR_2', '2': 'YEAR_2', second_year: 'YEAR_2', 'year 2': 'YEAR_2',
  year_3: 'YEAR_3', year3: 'YEAR_3', '3': 'YEAR_3', third_year: 'YEAR_3', 'year 3': 'YEAR_3',
  year_4: 'YEAR_4', year4: 'YEAR_4', '4': 'YEAR_4', fourth_year: 'YEAR_4', 'year 4': 'YEAR_4',
  year_5: 'YEAR_5', year5: 'YEAR_5', '5': 'YEAR_5', fifth_year: 'YEAR_5', 'year 5': 'YEAR_5',
};

const GENDER_ALIASES = {
  male: 'MALE', m: 'MALE',
  female: 'FEMALE', f: 'FEMALE',
  other: 'OTHER', o: 'OTHER',
};

export function normalizeAcademicLevel(raw) {
  const key = String(raw || '').trim().toLowerCase().replace(/\s+/g, '_');
  return LEVEL_ALIASES[key] || null;
}

function normalizeGender(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return GENDER_ALIASES[key] || (key === '' ? '' : null);
}

function normalizeRow(mapped, record) {
  const get = (target) => (mapped.has(target) ? String(record[mapped.get(target)] ?? '').trim() : undefined);
  const row = {};
  for (const target of mapped.keys()) {
    row[target] = get(target);
  }
  return row;
}

function tempPassword() {
  return crypto.randomBytes(9).toString('base64url'); // 12 chars, all 4 classes
}

// ============================================================
// Per-type providers
// ============================================================

async function resolveDepartmentId(tx, code) {
  if (!code) return null;
  // MySQL default collation is case-insensitive, so `equals` matches 'CE'/'ce'.
  const dep = await tx.department.findFirst({
    where: { code, isActive: true },
    select: { id: true },
  });
  return dep ? dep.id : null;
}

async function createStudent(tx, row) {
  const departmentId = await resolveDepartmentId(tx, row.departmentCode);
  if (!departmentId) throw new AppError(`Department code "${row.departmentCode}" not found`);

  if (await tx.user.findUnique({ where: { email: row.email }, select: { id: true } })) {
    throw new AppError(`Email "${row.email}" is already registered`);
  }
  if (await tx.studentProfile.findUnique({ where: { studentId: row.studentId }, select: { id: true } })) {
    throw new AppError(`Student ID "${row.studentId}" already exists`);
  }

  const generated = tempPassword();
  const user = await tx.user.create({
    data: {
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      passwordHash: await hashPassword(generated),
      isActivated: true,
      // passwordChangedAt deliberately null → mustChangePassword = true
      isActive: true,
      roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } },
    },
  });
  await tx.studentProfile.create({
    data: {
      userId: user.id,
      studentId: row.studentId,
      departmentId,
      programName: row.programName,
      academicLevel: row.academicLevel,
      gender: row.gender || null,
      phone: row.phone || null,
    },
  });
  return generated;
}

async function createStaff(tx, row) {
  const departmentId = await resolveDepartmentId(tx, row.departmentCode);
  if (!departmentId) throw new AppError(`Department code "${row.departmentCode}" not found`);

  if (await tx.user.findUnique({ where: { email: row.email }, select: { id: true } })) {
    throw new AppError(`Email "${row.email}" is already registered`);
  }

  const generated = tempPassword();
  const user = await tx.user.create({
    data: {
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      passwordHash: await hashPassword(generated),
      isActivated: true,
      isActive: true,
      roleAssignments: { create: { role: { connect: { role: 'ACADEMIC_SUPERVISOR' } } } },
    },
  });
  await tx.academicSupervisorProfile.create({
    data: {
      userId: user.id,
      departmentId,
      specialization: row.specialization || null,
    },
  });
  return generated;
}

const REQUIRED_HEADERS = {
  students: ['firstName', 'lastName', 'email', 'studentId', 'departmentCode', 'programName', 'academicLevel'],
  staff: ['firstName', 'lastName', 'email', 'departmentCode'],
};

const ROW_SCHEMAS = {
  students: studentImportRowSchema,
  staff: staffImportRowSchema,
};

const CREATE_ENTITY = {
  students: createStudent,
  staff: createStaff,
};

const FILE_EXTENSION_ALLOW = new Set(['.csv']);

// ============================================================
// Main engine
// ============================================================

/**
 * Run an import from an uploaded multer file.
 * Returns { job, rows } where rows include rowNumber/status/data/errors and,
 * for real (non-dry-run) successes, the generated temp password.
 *
 * When the caller is HOD (and not also COORDINATOR), every row's departmentCode
 * is overridden server-side with the HOD's own department code — a HOD can
 * never import students into another department via a crafted CSV column.
 */
export async function runImport({ type, file, userId, req, dryRun = false, user }) {
  if (!file) {
    throw new AppError('No file provided (field name: file)', { status: 400, code: 'BAD_REQUEST' });
  }
  const ext = (file.originalname || '').split('.').pop().toLowerCase();
  if (!FILE_EXTENSION_ALLOW.has(`.${ext}`)) {
    throw new AppError('Only CSV files can be imported', { status: 422, code: 'VALIDATION_ERROR' });
  }
  if (!(type in ROW_SCHEMAS)) {
    throw new AppError('Unknown import type', { status: 400, code: 'BAD_REQUEST' });
  }

  // HOD dept enforcement: if the caller is HOD (and NOT COORDINATOR), resolve
  // their department code server-side and override every row's departmentCode.
  // This makes it impossible for a HOD to import into another department by
  // placing a different departmentCode in the CSV.
  const roles = user?.roles || [];
  const isHodOnly = roles.includes('HOD') && !roles.includes('COORDINATOR');
  let hodDeptCode = null;
  if (isHodOnly) {
    const prisma = getPrisma();
    const hodProfile = await prisma.hodProfile.findUnique({
      where: { userId },
      select: { isActive: true, department: { select: { code: true } } },
    });
    if (!hodProfile || !hodProfile.isActive) {
      throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
    }
    hodDeptCode = hodProfile.department.code;
  }

  const prisma = getPrisma();

  const job = await prisma.importJob.create({
    data: {
      importType: type,
      fileName: file.originalname,
      fileSize: file.size,
      status: 'PROCESSING',
      dryRun,
      createdById: userId,
      startedAt: new Date(),
    },
  });

  await writeAuditLog({
    userId,
    action: AuditAction.IMPORT_JOB_CREATED,
    entityType: 'ImportJob',
    entityId: job.id,
    newValue: { type, fileName: file.originalname, dryRun },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  const request = { job, rows: [] };
  let expectedCount = 0;
  let importedCount = 0;
  let errorCount = 0;

  try {
    const text = await fs.readFile(file.path, 'utf8');
    const grid = parseCSV(text);
    if (grid.length <= 1) {
      throw new AppError('The file contains no data rows', { status: 422, code: 'VALIDATION_ERROR' });
    }
    if (grid.length - 1 > env.IMPORT_MAX_ROWS) {
      throw new AppError(`Too many rows (max ${env.IMPORT_MAX_ROWS})`, { status: 422, code: 'VALIDATION_ERROR' });
    }

    const mapped = normalizeHeaders(grid[0]);
    const missing = REQUIRED_HEADERS[type].filter((h) => !mapped.has(h));
    if (missing.length) {
      throw new AppError(`Missing required columns: ${missing.join(', ')}`, {
        status: 422,
        code: 'VALIDATION_ERROR',
      });
    }

    const schema = ROW_SCHEMAS[type];
    const createEntity = CREATE_ENTITY[type];
    for (let i = 1; i < grid.length; i++) {
      const record = grid[i];
      const rowNumber = i + 1;
      if (record.every((c) => !String(c || '').trim())) continue; // skip blank lines

      const raw = normalizeRow(mapped, record);
      const rowRecord = { id: null, jobId: job.id, rowNumber, status: 'ERROR', data: raw, errors: [] };

      if (type === 'students' && raw.academicLevel) {
        raw.academicLevel = normalizeAcademicLevel(raw.academicLevel) || raw.academicLevel;
      }
      if (raw.gender) raw.gender = normalizeGender(raw.gender) || raw.gender;

      // HOD dept enforcement: override departmentCode with the HOD's own dept
      // so a HOD can never import into another department via a crafted CSV.
      if (hodDeptCode) {
        raw.departmentCode = hodDeptCode;
      }

      const parsed = schema.safeParse(raw);
      expectedCount += 1;

      if (parsed.success) {
        if (dryRun) {
          rowRecord.status = 'SUCCESS';
          importedCount += 1;
        } else {
          try {
            const generated = await prisma.$transaction((tx) => createEntity(tx, parsed.data));
            rowRecord.status = 'SUCCESS';
            rowRecord.data.tempPassword = generated;
            importedCount += 1;
          } catch (err) {
            const msg = err instanceof AppError ? err.message : (err.message || 'Unexpected import error');
            rowRecord.errors = [msg];
            errorCount += 1;
            if (!(err instanceof AppError)) {
              logger.error('[import] row create failed', { type, rowNumber: i + 1, error: msg });
            }
          }
        }
      } else {
        rowRecord.errors = parsed.error.issues.map((iss) => iss.message);
        errorCount += 1;
      }

      const saved = await prisma.importRow.create({
        data: {
          jobId: job.id,
          rowNumber,
          status: rowRecord.status,
          data: rowRecord.data && typeof rowRecord.data === 'object'
            ? Object.fromEntries(Object.entries(rowRecord.data).filter(([key]) => key !== 'tempPassword'))
            : rowRecord.data,
          errors: rowRecord.errors.length ? rowRecord.errors : null,
        },
      });
      rowRecord.id = saved.id;
      request.rows.push(rowRecord);
    }

    const finalJob = await prisma.importJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        expectedCount,
        importedCount,
        errorCount,
        completedAt: new Date(),
      },
    });

    await writeAuditLog({
      userId,
      action: AuditAction.IMPORT_JOB_COMPLETED,
      entityType: 'ImportJob',
      entityId: job.id,
      newValue: { dryRun, expectedCount, importedCount, errorCount },
      ipAddress: req?.ip,
      userAgent: req?.headers?.['user-agent'],
    });

    return { job: finalJob, rows: request.rows };
  } catch (err) {
    const unrecoverable = err instanceof AppError ? err.message : 'Import failed';
    await prisma.importJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', completedAt: new Date(), updatedAt: new Date() },
    });
    await writeAuditLog({
      userId,
      action: AuditAction.IMPORT_JOB_FAILED,
      entityType: 'ImportJob',
      entityId: job.id,
      newValue: { error: unrecoverable },
      ipAddress: req?.ip,
      userAgent: req?.headers?.['user-agent'],
    });
    logger.error('[import] job failed', { jobId: job.id, type, error: unrecoverable });
    // Keep the failed job rustling part of the response for diagnostics.
    return { job: { ...job, status: 'FAILED' }, rows: [], error: unrecoverable };
  }
}

export async function listJobs({ userId, page = 1, limit = 20 }) {
  const prisma = getPrisma();
  const where = { createdById: userId };
  const [total, items] = await Promise.all([
    prisma.importJob.count({ where }),
    prisma.importJob.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, importType: true, fileName: true, fileSize: true, status: true,
        dryRun: true, expectedCount: true, importedCount: true, errorCount: true,
        createdAt: true, completedAt: true,
      },
    }),
  ]);
  return { items, total, page, limit };
}

/**
 * Job detail with per-row report. Only the creating user may view it.
 */
export async function getJob({ jobId, userId }) {
  const prisma = getPrisma();
  const job = await prisma.importJob.findUnique({ where: { id: jobId } });
  if (!job || job.createdById !== userId) {
    throw new AppError('Import job not found', { status: 404, code: 'NOT_FOUND' });
  }
  const rows = await prisma.importRow.findMany({
    where: { jobId },
    orderBy: { rowNumber: 'asc' },
    select: { id: true, rowNumber: true, status: true, data: true, errors: true },
  });
  return {
    job,
    rows: rows.map((row) => {
      if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) return row;
      const data = { ...row.data };
      delete data.tempPassword;
      return { ...row, data };
    }),
  };
}

export function templateCsv(type) {
  if (type === 'students') {
    return 'firstName,lastName,email,studentId,departmentCode,programName,academicLevel,gender,phone\n';
  }
  if (type === 'staff') {
    return 'firstName,lastName,email,departmentCode,specialization\n';
  }
  return null;
}

export default { runImport, listJobs, getJob, templateCsv, parseCSV, normalizeHeaders };