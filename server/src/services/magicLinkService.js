import { randomBytes, createHash } from 'node:crypto';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import env from '../config/env.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { resolvePlacementAccess } from './stage12Scopes.js';

/**
 * Company evaluation magic-link token service (ADR-SEC-07 / ADR-API-06).
 *
 * - Tokens are cryptographically random (32-byte base64url) and stored ONLY as
 *   a SHA-256 hash (the raw value is returned to the generator exactly once).
 * - Time-limited (env EVALUATION_TOKEN_TTL_HOURS), single-use (invalidated on
 *   successful submission), mapped to exactly one placement.
 * - The public GET returns only the evaluation form (organization name +
 *   active COMPANY template + criteria) — never student data, internal notes
 *   or audit records.
 * - Submit creates + submits a COMPANY evaluation (no coordinator/advisor
 *   identity attached), then invalidates the token.
 */

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

async function loadActiveCompanyTemplate(prisma) {
  return prisma.evaluationTemplate.findFirst({
    where: { evaluationType: 'COMPANY', isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      totalPoints: true,
      criteria: {
        select: { id: true, name: true, description: true, maxScore: true, weight: true, displayOrder: true, isRequired: true },
        orderBy: { displayOrder: 'asc' },
      },
    },
  });
}

async function findToken(prisma, rawToken) {
  return prisma.evaluationToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      id: true,
      placementId: true,
      expiresAt: true,
      usedAt: true,
      placement: { select: { status: true, organization: { select: { id: true, name: true } }, organizationId: true } },
    },
  });
}

function assertTokenValid(tokenRecord) {
  if (!tokenRecord) {
    throw new AppError('Invalid or expired evaluation link', { status: 404, code: 'NOT_FOUND' });
  }
  if (tokenRecord.usedAt) {
    throw new AppError('This evaluation link has already been used', { status: 410, code: 'TOKEN_USED' });
  }
  if (tokenRecord.expiresAt <= new Date()) {
    throw new AppError('This evaluation link has expired', { status: 410, code: 'TOKEN_EXPIRED' });
  }
}

// ============================================================
// GENERATION (authenticated: COORDINATOR / HOD dept-scoped)
// ============================================================

export async function generateToken({ user, placementId, req }) {
  const prisma = getPrisma();
  const placement = await resolvePlacementAccess(user, placementId);

  if (placement.status !== 'ACTIVE') {
    throw new AppError(
      `Company evaluations can only be requested for ACTIVE placements (current: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }
  const roles = user.roles || [];
  if (!roles.includes('COORDINATOR') && !roles.includes('HOD')) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }

  const existing = await prisma.evaluationToken.findFirst({
    where: { placementId, usedAt: null, expiresAt: { gt: new Date() } },
  });
  if (existing) {
    throw new AppError('A valid evaluation link already exists for this placement', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const rawToken = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + env.EVALUATION_TOKEN_TTL_HOURS * 60 * 60 * 1000);

  const created = await prisma.evaluationToken.create({
    data: {
      placementId: placement.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
      createdByUserId: user.id,
    },
    select: { id: true, expiresAt: true, createdAt: true },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.EVALUATION_TOKEN_CREATED,
    entityType: 'EvaluationToken',
    entityId: created.id,
    newValue: { placementId: placement.id, expiresAt },
    ...auditCtx(req),
  });

  return {
    id: created.id,
    token: rawToken, // returned exactly once; DB stores only the hash
    expiresAt: created.expiresAt,
  };
}

// ============================================================
// PUBLIC REDEEM (GET form, POST submit) — no auth required
// ============================================================

export async function getEvaluationForm(rawToken) {
  const prisma = getPrisma();
  const tokenRecord = await findToken(prisma, rawToken);
  assertTokenValid(tokenRecord);

  const template = await loadActiveCompanyTemplate(prisma);
  if (!template) {
    throw new AppError('No active company evaluation template is configured', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }

  return {
    organization: tokenRecord.placement.organization,
    placementStatus: tokenRecord.placement.status,
    template: {
      id: template.id,
      name: template.name,
      description: template.description,
      totalPoints: template.totalPoints,
      criteria: template.criteria,
    },
  };
}

export async function submitEvaluation(rawToken, payload, req) {
  const prisma = getPrisma();
  const tokenRecord = await findToken(prisma, rawToken);
  assertTokenValid(tokenRecord);

  const template = await loadActiveCompanyTemplate(prisma);
  if (!template) {
    throw new AppError('No active company evaluation template is configured', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  if (payload.evaluationTemplateId !== template.id) {
    throw new AppError('Evaluation template does not match the current form', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }

  const criteriaById = new Map(template.criteria.map((c) => [c.id, c]));
  const seen = new Set();
  let totalScore = 0;
  const scores = [];

  for (const item of payload.scores || []) {
    const criterion = criteriaById.get(item.criterionId);
    if (!criterion) {
      throw new AppError(`Criterion ${item.criterionId} does not belong to this template`, {
        status: 422,
        code: 'VALIDATION_ERROR',
      });
    }
    if (seen.has(item.criterionId)) {
      throw new AppError('Duplicate criterion in score list', { status: 422, code: 'VALIDATION_ERROR' });
    }
    seen.add(item.criterionId);
    if (item.score < 0 || item.score > criterion.maxScore) {
      throw new AppError(
        `Score for "${criterion.name}" must be between 0 and ${criterion.maxScore}`,
        { status: 422, code: 'VALIDATION_ERROR' }
      );
    }
    totalScore += item.score;
    scores.push({ criterionId: item.criterionId, score: item.score, comment: item.comment ?? null });
  }

  const required = template.criteria.filter((c) => c.isRequired).map((c) => c.id);
  const missing = required.filter((id) => !seen.has(id));
  if (missing.length > 0) {
    throw new AppError('All required criteria must be scored', { status: 422, code: 'VALIDATION_ERROR' });
  }

  const [evaluation, invalidated] = await prisma.$transaction([
    prisma.evaluations.create({
      data: {
        placementId: tokenRecord.placementId,
        evaluationType: 'COMPANY',
        evaluationTemplateId: template.id,
        comments: payload.comments ?? null,
        totalScore: Number(totalScore.toFixed(2)),
        status: 'SUBMITTED',
        submittedAt: new Date(),
        scores: { create: scores },
      },
      select: {
        id: true,
        placementId: true,
        evaluationType: true,
        evaluationTemplateId: true,
        totalScore: true,
        status: true,
        submittedAt: true,
        scores: { select: { id: true, criterionId: true, score: true, comment: true } },
      },
    }),
    prisma.evaluationToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: new Date() },
    }),
  ]);

  await writeAuditLog({
    userId: null,
    action: AuditAction.EVALUATION_TOKEN_USED,
    entityType: 'EvaluationToken',
    entityId: tokenRecord.id,
    newValue: {
      placementId: tokenRecord.placementId,
      evaluationId: evaluation.id,
      totalScore: evaluation.totalScore,
    },
    ...auditCtx(req),
  });

  return evaluation;
}

export default { generateToken, getEvaluationForm, submitEvaluation };