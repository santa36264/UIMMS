import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Grade Configuration service (Master Fixation).
 *
 * Weight values and ranges are validated in the service; the sum-to-1
 * invariant is enforced here and also enforced downstream by
 * finalResultService.assertValidConfiguration so that a valid configuration
 * cannot break the calculator. Grading periods/weights/duration are
 * configurable; no academic rule is invented.
 *
 * At most one configuration is marked active at any time. Activating a
 * new configuration deactivates all others (transactional).
 */

const SELECT = {
  id: true,
  name: true,
  companyWeight: true,
  academicWeight: true,
  defenseWeight: true,
  minimumPassScore: true,
  isActive: true,
  effectiveFrom: true,
  effectiveTo: true,
  createdAt: true,
  updatedAt: true,
};

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

function validateWeights(companyWeight, academicWeight, defenseWeight) {
  const weights = [companyWeight, academicWeight, defenseWeight];
  for (const w of weights) {
    if (!Number.isFinite(w)) {
      throw new AppError('Weight must be a finite number', { status: 422, code: 'VALIDATION' });
    }
    if (w < 0 || w > 1) {
      throw new AppError('Each weight must be between 0 and 1', { status: 422, code: 'VALIDATION' });
    }
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  if (Math.round(sum * 100000) / 100000 !== 1) {
    throw new AppError(`Company + academic + defense weights must sum to 1.0 (got ${sum.toFixed(5)})`, {
      status: 422,
      code: 'VALIDATION',
    });
  }
}

async function deactivateAllExcept(prisma, skipId) {
  await prisma.gradeConfiguration.updateMany({
    where: { isActive: true, id: { not: skipId } },
    data: { isActive: false },
  });
}

export async function listConfigs({ query }) {
  const prisma = getPrisma();
  const { isActive, page, limit, sortBy, sortOrder } = query;

  const where = {};
  if (isActive !== undefined) where.isActive = isActive;

  const order = buildSortedOrder(sortBy, sortOrder, ['createdAt', 'effectiveFrom', 'name']);
  const total = await prisma.gradeConfiguration.count({ where });
  const items = await prisma.gradeConfiguration.findMany({
    where,
    skip: (page - 1) * limit,
    take: limit,
    orderBy: order,
    select: SELECT,
  });

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function getActive() {
  const prisma = getPrisma();
  const config = await prisma.gradeConfiguration.findFirst({
    where: { isActive: true },
    orderBy: { effectiveFrom: 'desc' },
    select: SELECT,
  });
  return config;
}

export async function getById(id) {
  const prisma = getPrisma();
  const config = await prisma.gradeConfiguration.findUnique({ where: { id }, select: SELECT });
  if (!config) {
    throw new AppError('Grade configuration not found', { status: 404, code: 'NOT_FOUND' });
  }
  return config;
}

export async function createConfig({ payload, req }) {
  const prisma = getPrisma();
  validateWeights(payload.companyWeight, payload.academicWeight, payload.defenseWeight);

  const effectiveFrom = payload.effectiveFrom instanceof Date ? payload.effectiveFrom : new Date(payload.effectiveFrom);
  const effectiveTo = payload.effectiveTo instanceof Date ? payload.effectiveTo : (payload.effectiveTo ? new Date(payload.effectiveTo) : null);
  if (effectiveTo && effectiveTo <= effectiveFrom) {
    throw new AppError('effectiveTo must be after effectiveFrom', { status: 422, code: 'VALIDATION' });
  }

  const [config] = await prisma.$transaction(async (tx) => {
    const created = await tx.gradeConfiguration.create({
      data: {
        name: payload.name,
        companyWeight: payload.companyWeight,
        academicWeight: payload.academicWeight,
        defenseWeight: payload.defenseWeight,
        minimumPassScore: payload.minimumPassScore,
        isActive: payload.isActive,
        effectiveFrom,
        effectiveTo,
      },
      select: SELECT,
    });
    if (payload.isActive) await deactivateAllExcept(tx, created.id);
    return [created];
  });

  return config;
}

export async function updateConfig({ id, payload, req }) {
  const prisma = getPrisma();
  const existing = await prisma.gradeConfiguration.findUnique({ where: { id }, select: SELECT });
  if (!existing) {
    throw new AppError('Grade configuration not found', { status: 404, code: 'NOT_FOUND' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data = {};
    if (payload.name !== undefined) data.name = payload.name;
    if (payload.companyWeight !== undefined) data.companyWeight = payload.companyWeight;
    if (payload.academicWeight !== undefined) data.academicWeight = payload.academicWeight;
    if (payload.defenseWeight !== undefined) data.defenseWeight = payload.defenseWeight;
    if (payload.minimumPassScore !== undefined) data.minimumPassScore = payload.minimumPassScore;
    if (payload.effectiveFrom !== undefined) data.effectiveFrom = payload.effectiveFrom instanceof Date ? payload.effectiveFrom : new Date(payload.effectiveFrom);
    if (payload.effectiveTo !== undefined) data.effectiveTo = payload.effectiveTo instanceof Date ? payload.effectiveTo : new Date(payload.effectiveTo);
    if (payload.isActive !== undefined) data.isActive = payload.isActive;

    const w = {
      companyWeight: data.companyWeight ?? existing.companyWeight,
      academicWeight: data.academicWeight ?? existing.academicWeight,
      defenseWeight: data.defenseWeight ?? existing.defenseWeight,
    };
    validateWeights(w.companyWeight, w.academicWeight, w.defenseWeight);

    if (data.effectiveTo && data.effectiveTo <= (data.effectiveFrom || existing.effectiveFrom)) {
      throw new AppError('effectiveTo must be after effectiveFrom', { status: 422, code: 'VALIDATION' });
    }

    const result = await tx.gradeConfiguration.update({ where: { id }, data, select: SELECT });
    if (data.isActive) await deactivateAllExcept(tx, id);
    return result;
  });

  return updated;
}

export default { listConfigs, getActive, getById, createConfig, updateConfig };