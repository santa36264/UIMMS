import crypto from 'node:crypto';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  getJwtExpiresInSeconds,
} from '../auth/token.js';
import {
  createRefreshSession,
  findRefreshSession,
  markRotated,
  revokeFamily,
  revokeAllForUser,
} from '../auth/refreshTokenStore.js';
import {
  auditLoginSuccess,
  auditLoginFailure,
  auditLogout,
  auditRefreshSuccess,
  auditRefreshFailure,
  auditTokenReuse,
} from './auditService.js';

/**
 * Authentication service (security foundation).
 *
 * - Login: verify Argon2id hash, mint access + refresh tokens, persist a
 *   refresh session (hash only), audit success/failure.
 * - Refresh: verify signature, resolve session by hash, detect rotation reuse
 *   (revoke the whole family + TOKEN_REUSE event), rotate, audit.
 * - Logout: revoke the presented session/family (or all sessions) + audit.
 *
 * Never logs passwords, password hashes, or tokens.
 */

export { hashPassword, verifyPassword };

// ============================================================
// LOGIN
// ============================================================

export async function login(email, password, req) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      roleAssignments: { include: { role: true } },
    },
  });

  if (!user) {
    await auditLoginFailure(email, req);
    throw new AppError('Invalid email or password', { status: 401, code: 'UNAUTHORIZED' });
  }

  if (!user.isActive) {
    await auditLoginFailure(email, req, user.id);
    throw new AppError('Account is not active', { status: 401, code: 'UNAUTHORIZED' });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await auditLoginFailure(email, req, user.id);
    throw new AppError('Invalid email or password', { status: 401, code: 'UNAUTHORIZED' });
  }

  const roles = user.roleAssignments.map((ra) => ra.role.role);

  const accessToken = generateAccessToken(user, roles);
  const familyId = crypto.randomUUID();
  const { token: refreshToken, expiresAt } = generateRefreshToken({
    userId: user.id,
    familyId,
    jti: crypto.randomUUID(),
  });

  await createRefreshSession({
    userId: user.id,
    familyId,
    token: refreshToken,
    expiresAt,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await auditLoginSuccess(user.id, req);

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: getJwtExpiresInSeconds(),
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      roles,
    },
  };
}

// ============================================================
// REFRESH (rotation + reuse detection)
// ============================================================

export async function refresh(refreshTokenValue, req) {
  const prisma = getPrisma();

  // Signature/expiration/type verification must fail before any store lookup.
  const payload = verifyRefreshToken(refreshTokenValue);

  const session = await findRefreshSession(refreshTokenValue);
  if (!session) {
    await auditRefreshFailure(req);
    throw new AppError('Refresh token invalid or expired', { status: 401, code: 'UNAUTHORIZED' });
  }

  // Reuse detection: an already-rotated or revoked token is never accepted.
  if (session.revokedAt || session.rotatedAt) {
    await revokeFamily(session.familyId);
    await auditTokenReuse(session.userId, req, { familyId: session.familyId });
    throw new AppError('Refresh token invalid or expired', { status: 401, code: 'UNAUTHORIZED' });
  }

  if (session.expiresAt <= new Date()) {
    await revokeFamily(session.familyId);
    await auditRefreshFailure(req);
    throw new AppError('Refresh token expired', { status: 401, code: 'UNAUTHORIZED' });
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: {
      roleAssignments: { include: { role: true } },
    },
  });

  if (!user) {
    await revokeFamily(session.familyId);
    await auditRefreshFailure(req);
    throw new AppError('Refresh token invalid or expired', { status: 401, code: 'UNAUTHORIZED' });
  }

  if (!user.isActive) {
    await revokeFamily(session.familyId);
    await auditRefreshFailure(req);
    throw new AppError('Account is not active', { status: 401, code: 'UNAUTHORIZED' });
  }

  const roles = user.roleAssignments.map((ra) => ra.role.role);

  // Rotate: new token in the same family, mark the old one rotated.
  const { token: newRefreshToken, expiresAt: newExpiresAt } = generateRefreshToken({
    userId: user.id,
    familyId: session.familyId,
    jti: crypto.randomUUID(),
  });

  await markRotated(session.id);
  await createRefreshSession({
    userId: user.id,
    familyId: session.familyId,
    token: newRefreshToken,
    expiresAt: newExpiresAt,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  const accessToken = generateAccessToken(user, roles);

  await auditRefreshSuccess(user.id, req);

  return {
    accessToken,
    refreshToken: newRefreshToken,
    tokenType: 'Bearer',
    expiresIn: getJwtExpiresInSeconds(),
  };
}

// ============================================================
// LOGOUT (revocation)
// ============================================================

export async function logout(userId, refreshTokenValue, req) {
  if (refreshTokenValue) {
    const session = await findRefreshSession(refreshTokenValue);
    if (session) {
      await revokeFamily(session.familyId);
    }
  } else {
    // No session presented -> revoke all of the user's refresh sessions.
    await revokeAllForUser(userId);
  }

  await auditLogout(userId, req);
}

// ============================================================
// GET USER ROLES / IDENTITY
// ============================================================

export async function getUserRoles(userId) {
  const prisma = getPrisma();
  const assignments = await prisma.userRoleAssignment.findMany({
    where: { userId },
    include: { role: true },
  });
  return assignments.map((ra) => ra.role.role);
}

export async function getUserIdentity(userId) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      isActive: true,
      roleAssignments: { include: { role: true } },
    },
  });

  if (!user) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    isActive: user.isActive,
    roles: user.roleAssignments.map((ra) => ra.role.role),
  };
}