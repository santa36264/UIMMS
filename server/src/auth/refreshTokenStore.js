import crypto from 'node:crypto';
import getPrisma from '../config/db.js';

/**
 * Server-side refresh-token session store.
 *
 * Only the SHA-256 hash of each refresh token is persisted — never the token
 * itself (so a database leak does not expose usable credentials).
 *
 * Model (see prisma/schema.prisma -> RefreshToken):
 *   familyId  - groups the rotation chain started by one login.
 *   tokenHash - unique SHA-256 of the refresh token string.
 *   rotatedAt - set when the token was replaced by a newer one (rotation).
 *   revokedAt - set by logout / reuse compromise / family revocation.
 *
 * A token that is found but already rotated or revoked is REUSE — the whole
 * family is invalidated and a TOKEN_REUSE security event is recorded upstream.
 */

export function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createRefreshSession({
  userId,
  familyId,
  token,
  expiresAt,
  ipAddress = null,
  userAgent = null,
}) {
  const prisma = getPrisma();
  return prisma.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: hashRefreshToken(token),
      expiresAt,
      revokedAt: null,
      rotatedAt: null,
      ipAddress: ipAddress ? String(ipAddress).substring(0, 45) : null,
      userAgent: userAgent ? String(userAgent).substring(0, 500) : null,
    },
  });
}

export async function findRefreshSession(token) {
  const prisma = getPrisma();
  return prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(token) },
  });
}

export async function markRotated(sessionId) {
  const prisma = getPrisma();
  return prisma.refreshToken.update({
    where: { id: sessionId },
    data: { rotatedAt: new Date() },
  });
}

export async function revokeFamily(familyId) {
  const prisma = getPrisma();
  return prisma.refreshToken.updateMany({
    where: { familyId },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllForUser(userId) {
  const prisma = getPrisma();
  return prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export default {
  hashRefreshToken,
  createRefreshSession,
  findRefreshSession,
  markRotated,
  revokeFamily,
  revokeAllForUser,
};