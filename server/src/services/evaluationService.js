import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { notifyEvaluationSubmitted, notifyEvaluationPublished } from './notificationService.js';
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
 * Evaluation service — Stage 13.
 *
 * Handles COMPANY and ACADEMIC evaluation creation, score entry,
 * workflow transitions (DRAFT → SUBMITTED → REVIEWED/PUBLISHED),
 * and role-scoped authorization.
 *
 * DEFENSE evaluations are stored in the schema but are out-of-scope
 * for Stage 13; creation is blocked for DEFENSE type here.
 *
 * Authorization matrix:
 *   COMPANY_SUPERVISOR  — create/edit own COMPANY evaluation for org placement
 *   ACADEMIC_SUPERVISOR — create/edit own ACADEMIC evaluation for approved assignment
 *   COORDINATOR         — read-only, all placements; may mark REVIEWED/PUBLISHED
 *   HOD                 — read-only, own department
 *   STUDENT             — view own placement evaluations (SUBMITTED/REVIEWED/PUBLISHED only)
 *
 * No final grade aggregation — Stage 13 is evaluation management only.
 */

// ── Shared select shape ───────────────────────────────────────────────────────

const EVAL_SELECT = {
  id: true,
  placementId: true,
  evaluationType: true,
  evaluationTemplateId: true,
  evaluatorUserId: true,
  companySupervisorId: true,
  academicSupervisorId: true,
  totalScore: true,
  comments: true,
  submittedAt: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  evaluationTemplate: {
    select: { id: true, name: true, totalPoints: true, evaluationType: true },
  },
  scores: {
    select: {
      id: true,
      criterionId: true,
      score: true,
      comment: true,
      criterion: {
        select: { id: true, name: true, maxScore: true, weight: true, displayOrder: true, isRequired: true },
      },
    },
    orderBy: { criterion: { displayOrder: 'asc' } },
  },
};

const ALLOWED_SORT = ['createdAt', 'submittedAt', 'status', 'totalScore'];

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Derive the caller's evaluator identity and profile link for the given type.
 * Returns { evaluatorUserId, companySupervisorId, academicSupervisorId }
 * Throws 403 when the caller is not authorized to submit that evaluation type.
 */
async function resolveEvaluatorIdentity(user, evaluationType, placementId) {
  if (evaluationType === 'COMPANY') {
    if (!user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
      throw new AppError('Only a company supervisor may create a COMPANY evaluation', {
        status: 403, code: 'FORBIDDEN',
      });
    }
    // Managers (coordinator) may not create evaluations as a supervisor
    if (isManager(user)) {
      throw new AppError('Coordinators may not create evaluations as a company supervisor', {
        status: 403, code: 'FORBIDDEN',
      });
    }
    const cs = await getCompanySupervisorProfileForUser(user.id);
    await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, true);
    return {
      evaluatorUserId: user.id,
      companySupervisorId: cs.id,
      academicSupervisorId: null,
    };
  }

  if (evaluationType === 'ACADEMIC') {
    if (!user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
      throw new AppError('Only an academic supervisor may create an ACADEMIC evaluation', {
        status: 403, code: 'FORBIDDEN',
      });
    }
    if (isManager(user)) {
      throw new AppError('Coordinators may not create evaluations as an academic supervisor', {
        status: 403, code: 'FORBIDDEN',
      });
    }
    const as = await getAcademicSupervisorProfileForUser(user.id);
    await assertAcademicSupervisorPlacementScope(placementId, as.id, true);
    return {
      evaluatorUserId: user.id,
      companySupervisorId: null,
      academicSupervisorId: as.id,
    };
  }

  // DEFENSE — not supported in Stage 13
  throw new AppError('DEFENSE evaluations are not managed in this stage', {
    status: 422, code: 'UNPROCESSABLE',
  });
}

/**
 * Assert the caller owns (or may read) this evaluation.
 * Returns the evaluation record.
 */
async function assertReadScope(evaluation, user) {
  const { evaluationType, placementId } = evaluation;
  const p = evaluation._placement;

  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.studentId !== sp.id) {
      throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });
    }
    // Students only see submitted/reviewed/published evaluations
    if (evaluation.status === 'DRAFT') {
      throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });
    }
    return;
  }

  if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (p.organizationId !== cs.organizationId) {
      throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });
    }
    return;
  }

  if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    // Academic supervisors can read evaluations for any placement they're assigned to
    await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    return;
  }

  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.departmentId !== hod.departmentId) {
      throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });
    }
    return;
  }
  // COORDINATOR: unrestricted read.
  // Terminal else: any role that matched none of the branches above must NOT
  // fall through into coordinator-level access.
  if (!user.roles.includes('COORDINATOR')) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }
}

/**
 * Assert the caller owns this evaluation and it is in an editable state (DRAFT).
 * Ownership is checked first to avoid leaking status to unauthorized users.
 */
async function assertWriteScope(evaluation, user) {
  // Check ownership first — unauthorized users must not learn the status
  if (evaluation.evaluatorUserId !== user.id) {
    throw new AppError('You are not the evaluator for this evaluation', {
      status: 403, code: 'FORBIDDEN',
    });
  }

  if (evaluation.status !== 'DRAFT') {
    throw new AppError(
      `Cannot edit evaluation in status ${evaluation.status}. Only DRAFT evaluations can be modified.`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }
}

/**
 * Validate and upsert scores within a transaction.
 * Returns { scores, totalScore }.
 */
async function upsertScores(tx, evaluationId, templateId, submittedScores) {
  if (!submittedScores || submittedScores.length === 0) return null;

  // Load authoritative criteria for this template
  const criteria = await tx.evaluationCriterion.findMany({
    where: { evaluationTemplateId: templateId },
    select: { id: true, maxScore: true, name: true },
  });
  const criteriaMap = new Map(criteria.map((c) => [c.id, c]));

  const seen = new Set();
  for (const s of submittedScores) {
    // Unknown criterion
    if (!criteriaMap.has(s.criterionId)) {
      throw new AppError(
        `Criterion ${s.criterionId} does not belong to the selected template`,
        { status: 422, code: 'VALIDATION_ERROR' }
      );
    }
    // Duplicate criterion in the same request
    if (seen.has(s.criterionId)) {
      throw new AppError(
        `Duplicate criterion ${s.criterionId} in scores array`,
        { status: 422, code: 'VALIDATION_ERROR' }
      );
    }
    seen.add(s.criterionId);

    const criterion = criteriaMap.get(s.criterionId);
    // Negative score
    if (s.score < 0) {
      throw new AppError(
        `Score for criterion "${criterion.name}" cannot be negative`,
        { status: 422, code: 'VALIDATION_ERROR' }
      );
    }
    // Exceeds maxScore
    if (s.score > criterion.maxScore) {
      throw new AppError(
        `Score ${s.score} for criterion "${criterion.name}" exceeds maximum ${criterion.maxScore}`,
        { status: 422, code: 'VALIDATION_ERROR' }
      );
    }
  }

  // Upsert each score (unique constraint: evaluationId + criterionId)
  for (const s of submittedScores) {
    await tx.evaluationScore.upsert({
      where: { evaluationId_criterionId: { evaluationId, criterionId: s.criterionId } },
      create: {
        evaluationId,
        criterionId: s.criterionId,
        score: s.score,
        comment: s.comment ?? null,
      },
      update: {
        score: s.score,
        comment: s.comment ?? null,
      },
    });
  }

  // Recalculate total from all current scores for this evaluation
  const allScores = await tx.evaluationScore.findMany({
    where: { evaluationId },
    select: { score: true },
  });
  const totalScore = allScores.reduce((sum, s) => sum + s.score, 0);
  return totalScore;
}

// ── LIST ─────────────────────────────────────────────────────────────────────

export async function listEvaluations(user, query) {
  const prisma = getPrisma();
  const { placementId, evaluationType, status, page, limit, sortBy, sortOrder } = query;

  let where = {};
  if (placementId)    where.placementId    = placementId;
  if (evaluationType) where.evaluationType = evaluationType;
  if (status)         where.status         = status;

  // Scope
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    where.placement = { studentId: sp.id };
    // If a specific placementId is requested, verify ownership first
    if (placementId) {
      await assertStudentOwnPlacement(placementId, sp.id, false);
    }
    // Students only see non-draft evaluations
    where.status = { in: ['SUBMITTED', 'REVIEWED', 'PUBLISHED'] };
    if (status && !['SUBMITTED', 'REVIEWED', 'PUBLISHED'].includes(status)) {
      return { items: [], meta: getPaginationMeta(0, page, limit) };
    }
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
  } else if (!user.roles.includes('COORDINATOR')) {
    // Terminal else: a role that matched no branch above must not fall through
    // to unrestricted coordinator-level reads.
    return { items: [], meta: getPaginationMeta(0, page, limit) };
  }
  // COORDINATOR: unrestricted

  const [total, items] = await prisma.$transaction([
    prisma.evaluations.count({ where }),
    prisma.evaluations.findMany({
      where,
      select: {
        id: true,
        placementId: true,
        evaluationType: true,
        status: true,
        totalScore: true,
        submittedAt: true,
        createdAt: true,
        updatedAt: true,
        evaluationTemplate: { select: { id: true, name: true, totalPoints: true } },
      },
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'createdAt'),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ── GET ONE ──────────────────────────────────────────────────────────────────

export async function getEvaluation(id, user) {
  const prisma = getPrisma();

  const evaluation = await prisma.evaluations.findUnique({
    where: { id },
    select: EVAL_SELECT,
  });

  if (!evaluation) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  // Load placement for scope checks
  const placement = await loadPlacement(evaluation.placementId);
  if (!placement) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  await assertReadScope({ ...evaluation, _placement: placement }, user);

  return evaluation;
}

// ── LIST TEMPLATES ───────────────────────────────────────────────────────────

export async function listTemplates(user, query) {
  const prisma = getPrisma();
  const { evaluationType, isActive, page, limit } = query;

  // Only coordinators and supervisors need templates
  // All authenticated users may read template list (needed to create evaluations)
  const where = {};
  if (evaluationType) where.evaluationType = evaluationType;
  if (isActive !== undefined) where.isActive = isActive;

  const [total, items] = await prisma.$transaction([
    prisma.evaluationTemplate.count({ where }),
    prisma.evaluationTemplate.findMany({
      where,
      select: {
        id: true,
        name: true,
        description: true,
        evaluationType: true,
        totalPoints: true,
        isActive: true,
        createdAt: true,
        criteria: {
          select: {
            id: true, name: true, description: true,
            maxScore: true, weight: true, displayOrder: true, isRequired: true,
          },
          orderBy: { displayOrder: 'asc' },
        },
      },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ── GET TEMPLATE ─────────────────────────────────────────────────────────────

export async function getTemplate(id) {
  const prisma = getPrisma();
  const template = await prisma.evaluationTemplate.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      evaluationType: true,
      totalPoints: true,
      isActive: true,
      createdAt: true,
      criteria: {
        select: {
          id: true, name: true, description: true,
          maxScore: true, weight: true, displayOrder: true, isRequired: true,
        },
        orderBy: { displayOrder: 'asc' },
      },
    },
  });
  if (!template) throw new AppError('Evaluation template not found', { status: 404, code: 'NOT_FOUND' });
  return template;
}

// ── CREATE ───────────────────────────────────────────────────────────────────

export async function createEvaluation(body, user, req) {
  const prisma = getPrisma();
  const { placementId, evaluationType, evaluationTemplateId, comments, scores } = body;

  // 1. Load and verify placement is ACTIVE
  const placement = await loadPlacement(placementId);
  if (!placement) throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  if (placement.status !== 'ACTIVE') {
    throw new AppError(
      `Evaluations can only be created for ACTIVE placements (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  // 2. Resolve evaluator identity and scope from server-side data
  const { evaluatorUserId, companySupervisorId, academicSupervisorId } =
    await resolveEvaluatorIdentity(user, evaluationType, placementId);

  // 3. Load and validate template
  const template = await prisma.evaluationTemplate.findUnique({
    where: { id: evaluationTemplateId },
    select: { id: true, evaluationType: true, isActive: true, totalPoints: true },
  });
  if (!template || !template.isActive) {
    throw new AppError('Evaluation template not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }
  if (template.evaluationType !== evaluationType) {
    throw new AppError(
      `Template type ${template.evaluationType} does not match evaluation type ${evaluationType}`,
      { status: 422, code: 'VALIDATION_ERROR' }
    );
  }

  // 4. Prevent duplicate in-progress evaluations (same placement + type + evaluator)
  //    A new evaluation is allowed once a previous one has reached REVIEWED or PUBLISHED.
  const existing = await prisma.evaluations.findFirst({
    where: {
      placementId,
      evaluationType,
      evaluatorUserId,
      status: { in: ['DRAFT', 'SUBMITTED'] },
    },
    select: { id: true, status: true },
  });
  if (existing) {
    throw new AppError(
      `An in-progress evaluation of type ${evaluationType} already exists for this placement (status: ${existing.status}). Submit or complete it before creating a new one.`,
      { status: 409, code: 'CONFLICT' }
    );
  }

  // 5. Create evaluation + scores in a transaction
  const evaluation = await prisma.$transaction(async (tx) => {
    const ev = await tx.evaluations.create({
      data: {
        placementId,
        evaluationType,
        evaluationTemplateId,
        evaluatorUserId,
        companySupervisorId,
        academicSupervisorId,
        comments: comments ?? null,
        status: 'DRAFT',
        totalScore: null,
      },
      select: EVAL_SELECT,
    });

    // Upsert initial scores if provided
    if (scores && scores.length > 0) {
      const total = await upsertScores(tx, ev.id, evaluationTemplateId, scores);
      if (total !== null) {
        await tx.evaluations.update({
          where: { id: ev.id },
          data: { totalScore: total },
        });
        ev.totalScore = total;
      }
    }

    return ev;
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_CREATED,
    entityType: 'Evaluation',
    entityId: evaluation.id,
    newValue: { placementId, evaluationType, evaluationTemplateId },
    ...auditCtx(req),
  });

  // Reload with fresh scores/total
  return prisma.evaluations.findUnique({ where: { id: evaluation.id }, select: EVAL_SELECT });
}

// ── UPDATE (DRAFT only) ──────────────────────────────────────────────────────

export async function updateEvaluation(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.evaluations.findUnique({
    where: { id },
    select: { ...EVAL_SELECT },
  });
  if (!existing) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  await assertWriteScope(existing, user);

  const { comments, scores } = body;

  const updated = await prisma.$transaction(async (tx) => {
    // Upsert scores first (validates against template)
    let totalScore = existing.totalScore;
    if (scores && scores.length > 0) {
      totalScore = await upsertScores(tx, id, existing.evaluationTemplateId, scores);
    }

    const data = {};
    if (comments !== undefined) data.comments = comments;
    if (totalScore !== null && totalScore !== existing.totalScore) data.totalScore = totalScore;

    if (Object.keys(data).length > 0) {
      await tx.evaluations.update({ where: { id }, data });
    }

    return tx.evaluations.findUnique({ where: { id }, select: EVAL_SELECT });
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_UPDATED,
    entityType: 'Evaluation',
    entityId: id,
    newValue: { updatedFields: Object.keys(body) },
    ...auditCtx(req),
  });

  return updated;
}

// ── SUBMIT ───────────────────────────────────────────────────────────────────

export async function submitEvaluation(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.evaluations.findUnique({
    where: { id },
    select: {
      id: true,
      placementId: true,
      evaluationType: true,
      evaluationTemplateId: true,
      evaluatorUserId: true,
      status: true,
      totalScore: true,
      scores: { select: { criterionId: true } },
    },
  });
  if (!existing) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  // Check evaluator ownership first to avoid leaking status to unauthorized users
  if (existing.evaluatorUserId !== user.id) {
    throw new AppError('You are not the evaluator for this evaluation', {
      status: 403, code: 'FORBIDDEN',
    });
  }

  // Only DRAFT → SUBMITTED allowed here
  if (existing.status !== 'DRAFT') {
    throw new AppError(
      `Evaluation cannot be submitted from status ${existing.status}`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  // Check required criteria are scored
  const requiredCriteria = await prisma.evaluationCriterion.findMany({
    where: { evaluationTemplateId: existing.evaluationTemplateId, isRequired: true },
    select: { id: true, name: true },
  });
  const scoredIds = new Set(existing.scores.map((s) => s.criterionId));
  const missing = requiredCriteria.filter((c) => !scoredIds.has(c.id));
  if (missing.length > 0) {
    throw new AppError(
      `Required criteria not yet scored: ${missing.map((c) => c.name).join(', ')}`,
      { status: 422, code: 'VALIDATION_ERROR' }
    );
  }

  // Recalculate total from DB
  const allScores = await prisma.evaluationScore.findMany({
    where: { evaluationId: id },
    select: { score: true },
  });
  const totalScore = allScores.reduce((sum, s) => sum + s.score, 0);

  const submitted = await prisma.evaluations.update({
    where: { id },
    data: {
      status: 'SUBMITTED',
      submittedAt: new Date(),
      totalScore,
      comments: body.comments !== undefined ? body.comments : undefined,
    },
    select: EVAL_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_SUBMITTED,
    entityType: 'Evaluation',
    entityId: id,
    oldValue: { status: 'DRAFT', totalScore: existing.totalScore },
    newValue: { status: 'SUBMITTED', totalScore },
    ...auditCtx(req),
  });

  await notifyEvaluationSubmitted(id);

  return submitted;
}

// ── REVIEW (COORDINATOR only: SUBMITTED → REVIEWED) ─────────────────────────

export async function reviewEvaluation(id, user, req) {
  const prisma = getPrisma();

  if (!user.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators may mark an evaluation as reviewed', {
      status: 403, code: 'FORBIDDEN',
    });
  }

  const existing = await prisma.evaluations.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  if (existing.status !== 'SUBMITTED') {
    throw new AppError(
      `Evaluation cannot be reviewed from status ${existing.status}. Must be SUBMITTED.`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const reviewed = await prisma.evaluations.update({
    where: { id },
    data: { status: 'REVIEWED' },
    select: EVAL_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_REVIEWED,
    entityType: 'Evaluation',
    entityId: id,
    oldValue: { status: 'SUBMITTED' },
    newValue: { status: 'REVIEWED' },
    ...auditCtx(req),
  });

  return reviewed;
}

// ── PUBLISH (COORDINATOR only: REVIEWED → PUBLISHED) ────────────────────────

export async function publishEvaluation(id, user, req) {
  const prisma = getPrisma();

  if (!user.roles.includes('COORDINATOR')) {
    throw new AppError('Only coordinators may publish an evaluation', {
      status: 403, code: 'FORBIDDEN',
    });
  }

  const existing = await prisma.evaluations.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) throw new AppError('Evaluation not found', { status: 404, code: 'NOT_FOUND' });

  if (existing.status !== 'REVIEWED') {
    throw new AppError(
      `Evaluation cannot be published from status ${existing.status}. Must be REVIEWED.`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }

  const published = await prisma.evaluations.update({
    where: { id },
    data: { status: 'PUBLISHED' },
    select: EVAL_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_PUBLISHED,
    entityType: 'Evaluation',
    entityId: id,
    oldValue: { status: 'REVIEWED' },
    newValue: { status: 'PUBLISHED' },
    ...auditCtx(req),
  });

  await notifyEvaluationPublished(id);

  return published;
}

export default {
  listEvaluations,
  getEvaluation,
  listTemplates,
  getTemplate,
  createEvaluation,
  updateEvaluation,
  submitEvaluation,
  reviewEvaluation,
  publishEvaluation,
};
