import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';

/**
 * JWT signing/verification.
 *
 * Access token  - short-lived, `type: 'access'`, used for API authorization.
 * Refresh token - longer-lived, `type: 'refresh'`, opaque to the client but a JWT
 *                 carrying sub/jti/familyId so the DB record can be resolved by hash.
 *
 * Secrets come from environment variables only (never source). A `type` claim
 * prevents cross-use of access tokens as refresh tokens and vice versa.
 */

export function generateAccessToken(user, roles) {
  const payload = {
    sub: user.id,
    jti: crypto.randomUUID(),
    type: 'access',
    email: user.email,
    roles,
  };
  return jwt.sign(payload, env.JWT.ACCESS_SECRET, {
    expiresIn: env.JWT.ACCESS_EXPIRES_IN,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT.ACCESS_SECRET, {
      algorithms: ['HS256'],
    });
    if (payload.type !== 'access') {
      throw new AppError('Invalid token', { status: 401, code: 'UNAUTHORIZED' });
    }
    return payload;
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Token expired', { status: 401, code: 'UNAUTHORIZED' });
    }
    if (err.isOperational) throw err;
    throw new AppError('Invalid token', { status: 401, code: 'UNAUTHORIZED' });
  }
}

/**
 * Sign a refresh token. Returns the JWT string and the exact expiry time
 * so the persisted record's `expiresAt` stays identical to the JWT `exp`.
 */
export function generateRefreshToken({ userId, familyId, jti }) {
  const token = jwt.sign(
    {
      sub: userId,
      jti,
      familyId,
      type: 'refresh',
    },
    env.JWT.REFRESH_SECRET,
    {
      expiresIn: env.JWT.REFRESH_EXPIRES_IN,
      algorithm: 'HS256',
    }
  );
  const payload = jwt.decode(token);
  return { token, expiresAt: new Date(payload.exp * 1000) };
}

export function verifyRefreshToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT.REFRESH_SECRET, {
      algorithms: ['HS256'],
    });
    if (payload.type !== 'refresh' || !payload.jti || !payload.familyId) {
      throw new AppError('Invalid refresh token', { status: 401, code: 'UNAUTHORIZED' });
    }
    return payload;
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Refresh token expired', { status: 401, code: 'UNAUTHORIZED' });
    }
    if (err.isOperational) throw err;
    throw new AppError('Invalid refresh token', { status: 401, code: 'UNAUTHORIZED' });
  }
}

// Exposed for testing/time-based claims.
export function getJwtExpiresInSeconds() {
  const match = /^(\d+)([smhd])$/.exec(env.JWT.ACCESS_EXPIRES_IN);
  if (!match) return 900;
  const num = parseInt(match[1], 10);
  const seconds =
    { s: num, m: num * 60, h: num * 3600, d: num * 86400 }[match[2]] ?? 900;
  return seconds;
}

export default {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  getJwtExpiresInSeconds,
};