import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { notifyFinalResultCalculated } from './notificationService.js';
import {
  getStudentProfileForUser,
  getAcademicSupervisorProfileForUser,
  getHodProfileForUser,
  isManager,
  loadPlacement,
} from './stage12Scopes.js';

/**
 * Stage 15 — Final Grade Aggregation & Final Results.
 *
 * IMPORTANT SCOPE STATEMENT (see doc/stage-15.txt §2, §12, §30):
 *  - The server NEVER accepts component scores, percentages, final score,
 *    grade, or grading weights from the client.
 *  - Grading weights are ONLY read from the active GradeConfiguration row
 *    (configurable data, NOT hard-coded university policy).
 *  - No letter grade is assigned: the schema/config contain NO letter-grade
 *    boundaries, so `grade` stays NULL until university policy defines them.
 *  - No approval/rejection endpoints are implemented: final-result approval
 *    authority is a documented STOP/UNRESOLVED item (docs/frontend mark it
 *    "NEEDS UNIVERSITY CONFIRMATION"; the "advisor" identity is undefined).
 *  - Post-approval recalculation is a documented STOP/UNRESOLVED item, so an
 *    APPROVED/PUBLISHED result is never silently overwritten.
 */

const PLACEMENT_STATUSES_ELIGIBLE = ['ACTIVE', 'COMPLETED'];
const EVALUATION_STATUSES_ELIGIBLE = ['REVIEWED', 'PUBLISHED'];

const STUDENT_BASIC = {
  select: {
    id: true,
    studentId: true,
    programName: true,
    academicLevel: true,
    user: { select: { id: true, firstName: true, lastName: true, email: true } },
  },
};

const PLACEMENT_BASIC = {
  select: {
    id: true,
    status: true,
    startDate: true,
    expectedEndDate: true,
    departmentId: true,
    student: STUDENT_BASIC,
    department: { select: { id: true, name: true, code: true } },
    academicYear: { select: { id: true, name: true } },
    semester: { select: { id: true, name: true } },
  },
};

const RESULT_BASE_SELECT = {
  id: true,
  placementId: true,
  companyScore: true,
  academicScore: true,
  defenseScore: true,
  finalScore: true,
  grade: true,
  status: true,
  calculatedAt: true,
  approvedByAdvisorId: true,
  approvedByHodId: true,
  advisorApprovedAt: true,
  hodApprovedAt: true,
  createdAt: true,
  updatedAt: true,
};

const RESULT_LIST_SELECT = {
  ...RESULT_BASE_SELECT,
  placement: PLACEMENT_BASIC,
};

const RESULT_DETAIL_SELECT = RESULT_LIST_SELECT;

const ALLOWED_SORT = ['createdAt', 'updatedAt', 'calculatedAt', 'finalScore', 'status'];

// ============================================================
// INTERNAL HELPERS
// ============================================================

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

function notFound() {
  return new AppError('Final result not found', { status: 404, code: 'NOT_FOUND' });
}

function forbidden(message = 'Access denied') {
  return new AppError(message, { status: 403, code: 'FORBIDDEN' });
}

function unprocessable(message) {
  return new AppError(message, { status: 422, code: 'VALIDATION_ERROR' });
}

/**
 * Deterministic two-decimal rounding (implementation detail; NOT a university
 * grading rule — documented in docs/implementation/stage-15.md).
 * Uses round-half-up via (value + Number.EPSILON) * 100.
 */
function round2(n) {
  if (!Number.isFinite(n)) return null;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function loadResultDetail(id) {
  const prisma = getPrisma();
  return prisma.finalResult.findUnique({ where: { id }, select: RESULT_DETAIL_SELECT });
}

async function assertCalculatorScope(user, departmentId) {
  if (!isManager(user)) {
    throw forbidden('Only a coordinator or HOD may calculate a final result');
  }
  if (user.roles.includes('HOD')) {
    const hodProfile = await getHodProfileForUser(user);
    if (hodProfile.departmentId !== departmentId) {
      throw forbidden('Access denied: final result belongs to a different department');
    }
  }
}

/**
 * Read-scope guard (mirrors Stage 13 evaluation read conventions: inaccessible
 * results present as NOT_FOUND to avoid leaking existence).
 */
async function assertCanReadResult(result, user) {
  const p = result.placement;
  if (user.roles.includes('STUDENT')) {
    const studentProfile = await getStudentProfileForUser(user.id);
    if (p.student.id !== studentProfile.id) throw notFound();
    return;
  }
  if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    // Stage 15 §17 — final results are a university matter; company
    // supervisors have no final-result visibility.
    throw notFound();
  }
  if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const prisma = getPrisma();
    const academicProfile = await getAcademicSupervisorProfileForUser(user.id);
    const match = await prisma.supervisorAssignment.count({
      where: {
        placementId: p.id,
        academicSupervisorId: academicProfile.id,
        status: 'APPROVED',
      },
    });
    if (match === 0) throw notFound();
    return;
  }
  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hodProfile = await getHodProfileForUser(user);
    if (hodProfile.departmentId !== p.departmentId) throw notFound();
    return;
  }
  // COORDINATOR: unrestricted read.
}

/**
 * Resolve the authoritative active GradeConfiguration.
 * A configuration window is honored when effective dates are modeled:
 *   effectiveFrom <= now AND (effectiveTo IS NULL OR effectiveTo >= now).
 */
async function loadActiveGradeConfiguration() {
  const prisma = getPrisma();
  const now = new Date();
  const config = await prisma.gradeConfiguration.findFirst({
    where: {
      isActive: true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!config) {
    throw unprocessable('No active grading configuration is currently in effect');
  }
  return config;
}

/**
 * Config-integrity validation (NOT invented university policy). The weighted
 * formula only yields a percentage scale when weights are finite, within
 * [0, 1] and sum to 1.0 — matching the schema defaults (0.4/0.2/0.4).
 */
function assertValidConfiguration(config) {
  const weights = [config.companyWeight, config.academicWeight, config.defenseWeight];
  if (weights.some((w) => !Number.isFinite(w))) {
    throw unprocessable('Grade configuration contains a non-finite weight');
  }
  if (weights.some((w) => w < 0 || w > 1)) {
    throw unprocessable('Grade configuration weights must be between 0 and 1');
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-9) {
    throw unprocessable(
      `Grade configuration weights sum to ${sum}; they must sum to 1.0 for a percentage-scale final score`
    );
  }
}

/**
 * Load the authoritative evaluation component for one evaluation type.
 * Uses the existing Stage 13 "published/reviewed" state semantics:
 *   - eligible statuses: REVIEWED and PUBLISHED
 *   - PUBLISHED beats REVIEWED; tie-break by latest createdAt
 * Returns { id, status, percentage } or null when no eligible evaluation exists.
 */
async function loadEvaluationComponent(placementId, evaluationType) {
  const prisma = getPrisma();
  const evaluations = await prisma.evaluations.findMany({
    where: {
      placementId,
      evaluationType,
      status: { in: EVALUATION_STATUSES_ELIGIBLE },
    },
    select: {
      id: true,
      status: true,
      totalScore: true,
      createdAt: true,
      evaluationTemplate: { select: { totalPoints: true } },
    },
  });
  if (evaluations.length === 0) return null;

  const published = evaluations.filter((e) => e.status === 'PUBLISHED');
  const pool = published.length > 0 ? published : evaluations;
  const chosen = pool.sort((a, b) => {
    const rankA = a.status === 'PUBLISHED' ? 1 : 0;
    const rankB = b.status === 'PUBLISHED' ? 1 : 0;
    if (rankA !== rankB) return rankB - rankA;
    return new Date(b.createdAt) - new Date(a.createdAt);
  })[0];

  if (chosen.totalScore == null) {
    throw unprocessable(
      `${evaluationType} evaluation ${chosen.id} has no computed total score`
    );
  }
  const totalPoints = chosen.evaluationTemplate?.totalPoints;
  if (!totalPoints || totalPoints <= 0) {
    throw unprocessable(
      `${evaluationType} evaluation ${chosen.id} references a template without a valid totalPoints`
    );
  }
  return {
    id: chosen.id,
    status: chosen.status,
    percentage: round2((chosen.totalScore / totalPoints) * 100),
  };
}

/**
 * Load the defense component from Stage 14 persisted data.
 * Only scores in COMPLETED sessions count. The authoritative ceiling is the
 * session `maxScore`; a missing maxScore blocks the calculation loudly.
 * percentage = sum(score) / sum(session maxScore) * 100  (per-score denominators
 * keep multiple completed sessions deterministic).
 * Returns { sessionIds, count, percentage } or null when no finalized defense.
 */
async function loadDefenseComponent(placementId) {
  const prisma = getPrisma();
  const scores = await prisma.defenseScore.findMany({
    where: { placementId },
    select: {
      score: true,
      defenseSession: { select: { id: true, status: true, maxScore: true } },
    },
  });
  if (scores.length === 0) return null;

  const completed = scores.filter((s) => s.defenseSession.status === 'COMPLETED');
  if (completed.length === 0) return null;

  const missingCeiling = completed.find((s) => s.defenseSession.maxScore == null);
  if (missingCeiling) {
    throw unprocessable(
      `Defense session ${missingCeiling.defenseSession.id} has no configured maxScore; the defense component cannot be computed`
    );
  }

  const numerator = completed.reduce((sum, s) => sum + s.score, 0);
  const denominator = completed.reduce((sum, s) => sum + s.defenseSession.maxScore, 0);
  if (denominator <= 0) {
    throw unprocessable('Defense scores have a zero maximum; the defense component cannot be computed');
  }

  return {
    sessionIds: [...new Set(completed.map((s) => s.defenseSession.id))],
    count: completed.length,
    percentage: round2((numerator / denominator) * 100),
  };
}

// ============================================================
// ACTIVE GRADING CONFIGURATION (read)
// ============================================================

export async function getActiveGradeConfiguration() {
  const config = await loadActiveGradeConfiguration();
  return {
    id: config.id,
    name: config.name,
    companyWeight: config.companyWeight,
    academicWeight: config.academicWeight,
    defenseWeight: config.defenseWeight,
    minimumPassScore: config.minimumPassScore,
    isActive: config.isActive,
    effectiveFrom: config.effectiveFrom,
    effectiveTo: config.effectiveTo,
  };
}

// ============================================================
// LIST
// ============================================================

export async function listFinalResults(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const where = {};
  if (query.status) where.status = query.status;

  if (user.roles.includes('STUDENT')) {
    const studentProfile = await getStudentProfileForUser(user.id);
    where.placement = { studentId: studentProfile.id };
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    return { items: [], meta: getPaginationMeta(0, page, limit) };
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const academicProfile = await getAcademicSupervisorProfileForUser(user.id);
    where.placement = {
      supervisorAssignments: { some: { academicSupervisorId: academicProfile.id, status: 'APPROVED' } },
    };
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hodProfile = await getHodProfileForUser(user);
    where.placement = { departmentId: hodProfile.departmentId };
  }
  // COORDINATOR: unrestricted.

  const orderBy = buildSortedOrder(query.sortBy, query.sortOrder, ALLOWED_SORT, 'updatedAt');
  const skip = (page - 1) * limit;

  const [total, items] = await Promise.all([
    prisma.finalResult.count({ where }),
    prisma.finalResult.findMany({ where, select: RESULT_LIST_SELECT, orderBy, skip, take: limit }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ============================================================
// GET
// ============================================================

export async function getFinalResult(id, user) {
  const result = await loadResultDetail(id);
  if (!result) throw notFound();
  await assertCanReadResult(result, user);
  return result;
}

export async function getFinalResultByPlacement(placementId, user) {
  const prisma = getPrisma();
  const placement = await loadPlacement(placementId);
  if (!placement) throw notFound();

  const result = await prisma.finalResult.findUnique({
    where: { placementId },
    select: RESULT_DETAIL_SELECT,
  });
  if (!result) throw notFound();
  await assertCanReadResult(result, user);
  return result;
}

// ============================================================
// CALCULATE / RECALCULATE
// ============================================================

export async function calculateFinalResult(placementId, user, req) {
  const prisma = getPrisma();

  const placement = await loadPlacement(placementId);
  if (!placement) throw notFound();
  if (!PLACEMENT_STATUSES_ELIGIBLE.includes(placement.status)) {
    throw unprocessable(
      `Placement is not eligible for final-result calculation (current status: ${placement.status})`
    );
  }
  await assertCalculatorScope(user, placement.departmentId);

  // Recalculation guard: an approved/published result must never be silently
  // overwritten (post-approval correction policy is UNRESOLVED — STOP item).
  // Checked FIRST so protected results fast-fail regardless of component state.
  const existing = await prisma.finalResult.findUnique({
    where: { placementId },
    select: { id: true, status: true, companyScore: true, academicScore: true, defenseScore: true, finalScore: true },
  });
  if (existing && ['APPROVED', 'PUBLISHED'].includes(existing.status)) {
    throw unprocessable(
      `Final result is ${existing.status} and cannot be recalculated. Post-approval correction policy is unresolved.`
    );
  }

  const config = await loadActiveGradeConfiguration();
  assertValidConfiguration(config);

  // Load authoritative persisted components (server-derived only).
  const company = await loadEvaluationComponent(placementId, 'COMPANY');
  const academic = await loadEvaluationComponent(placementId, 'ACADEMIC');
  const defense = await loadDefenseComponent(placementId);

  // A component with weight > 0 is REQUIRED; weight === 0 components are optional.
  const missing = [];
  if (config.companyWeight > 0 && !company) missing.push('a published/reviewed COMPANY evaluation');
  if (config.academicWeight > 0 && !academic) missing.push('a published/reviewed ACADEMIC evaluation');
  if (config.defenseWeight > 0 && !defense) missing.push('a completed DEFENSE assessment');
  if (missing.length > 0) {
    throw unprocessable(`Final result cannot be calculated: missing ${missing.join(', ')}`);
  }

  const companyPct = company ? company.percentage : 0;
  const academicPct = academic ? academic.percentage : 0;
  const defensePct = defense ? defense.percentage : 0;

  const finalScore = round2(
    companyPct * config.companyWeight +
      academicPct * config.academicWeight +
      defensePct * config.defenseWeight
  );

  const isRecalculation = Boolean(existing);

  const result = await prisma.$transaction(async (tx) => {
    return tx.finalResult.upsert({
      where: { placementId },
      create: {
        placementId,
        companyScore: companyPct,
        academicScore: academicPct,
        defenseScore: defensePct,
        finalScore,
        grade: null,
        status: 'CALCULATED',
        calculatedAt: new Date(),
      },
      update: {
        companyScore: companyPct,
        academicScore: academicPct,
        defenseScore: defensePct,
        finalScore,
        grade: null,
        status: 'CALCULATED',
        calculatedAt: new Date(),
      },
      select: RESULT_DETAIL_SELECT,
    });
  });

  const basis = {
    placementId,
    status: 'CALCULATED',
    companyScore: companyPct,
    academicScore: academicPct,
    defenseScore: defensePct,
    finalScore,
    grade: null,
    config: {
      id: config.id,
      name: config.name,
      companyWeight: config.companyWeight,
      academicWeight: config.academicWeight,
      defenseWeight: config.defenseWeight,
      minimumPassScore: config.minimumPassScore,
    },
  };

  await writeAuditLog({
    userId: user.id,
    action: isRecalculation ? AuditAction.FINAL_RESULT_RECALCULATED : AuditAction.FINAL_RESULT_CALCULATED,
    entityType: 'FinalResult',
    entityId: result.id,
    oldValue: isRecalculation
      ? {
          status: existing.status,
          companyScore: existing.companyScore,
          academicScore: existing.academicScore,
          defenseScore: existing.defenseScore,
          finalScore: existing.finalScore,
        }
      : null,
    newValue: basis,
    ...auditCtx(req),
  });

  // Notify the student ONLY on the first calculation (duplicate-prevention:
  // recalculation of an existing result emits no new notification, stage-16 §16).
  if (!isRecalculation) {
    await notifyFinalResultCalculated(placementId);
  }

  return result;
}

export default {
  getActiveGradeConfiguration,
  listFinalResults,
  getFinalResult,
  getFinalResultByPlacement,
  calculateFinalResult,
};