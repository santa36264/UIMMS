import crypto from 'node:crypto';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import env, { isProduction } from '../config/env.js';
import { hashPassword, verifyPassword, validatePasswordStrength } from '../auth/password.js';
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
  writeAuditLog,
  AuditAction,
} from './auditService.js';
import { isTokenExpired, generateActivationToken, getActivationTokenExpiry } from '../utils/tokenUtils.js';
import emailService from './emailService.js';
import logger from '../utils/logger.js';
import { sendEmail } from './mailerService.js';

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

  // Check if account is activated
  if (!user.isActivated) {
    await auditLoginFailure(email, req, user.id);
    throw new AppError('Account not activated. Please check your email for the activation link.', { 
      status: 401, 
      code: 'ACCOUNT_NOT_ACTIVATED' 
    });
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
      photoUrl: user.photoUrl,
      mustChangePassword: !user.passwordChangedAt,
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
      photoUrl: true,
      passwordChangedAt: true,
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
    photoUrl: user.photoUrl,
    mustChangePassword: !user.passwordChangedAt,
    roles: user.roleAssignments.map((ra) => ra.role.role),
  };
}

// ============================================================
// CHANGE PASSWORD (authenticated, self-service)
// ============================================================

export async function changePassword(userId, currentPassword, newPassword, req) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    const errors = validatePasswordStrength(newPassword);
    if (errors.length) {
      throw new AppError(errors[0], { status: 422, code: 'VALIDATION_ERROR' });
    }
    throw new AppError('Current password is incorrect', { status: 400, code: 'BAD_REQUEST' });
  }

  const errors = validatePasswordStrength(newPassword);
  if (errors.length) {
    throw new AppError(errors[0], { status: 422, code: 'VALIDATION_ERROR' });
  }

  const sameAsCurrent = await verifyPassword(newPassword, user.passwordHash);
  if (sameAsCurrent) {
    throw new AppError('New password must be different from the current password', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, passwordChangedAt: new Date() },
  });

  // Force re-authentication on every device: revoke all refresh sessions.
  await revokeAllForUser(userId);

  await writeAuditLog({
    userId,
    action: AuditAction.PASSWORD_CHANGE,
    entityType: 'User',
    entityId: userId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return { success: true };
}

// ============================================================
// FORGOT PASSWORD (public, always-200 to prevent enumeration)
// ============================================================

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function forgotPassword(email, req) {
  const prisma = getPrisma();

  let resetUrl = null;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true, isActivated: true, firstName: true, lastName: true },
  });

  if (existing && existing.isActive && existing.isActivated) {
    // Invalidate previously issued, still-unused tokens for this user.
    await prisma.passwordResetToken.deleteMany({
      where: { userId: existing.id, usedAt: null },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + env.RESET_TOKEN_TTL_MS);
    await prisma.passwordResetToken.create({
      data: { userId: existing.id, tokenHash: hashResetToken(token), expiresAt },
    });

    resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(token)}`;

    // Use new email service
    try {
      const fullName = `${existing.firstName} ${existing.lastName}`;
      await emailService.sendPasswordResetEmail(email, fullName, resetUrl);
    } catch (emailError) {
      logger.error(`Failed to send password reset email to ${email}:`, emailError);
      // Continue - user won't get email but we don't reveal that
    }

    await writeAuditLog({
      userId: existing.id,
      action: AuditAction.PASSWORD_RESET_REQUESTED,
      entityType: 'User',
      entityId: existing.id,
      ipAddress: req?.ip,
      userAgent: req?.headers?.['user-agent'],
    });
  }

  // Production responses never reveal whether the account exists; in development
  // the link is echoed back to make the flow usable without an SMTP host.
  return { message: 'If that account exists, a reset link has been sent.', resetUrl };
}

export function shouldEchoResetLink() {
  return !isProduction;
}

// ============================================================
// RESET PASSWORD (public, token-gated)
// ============================================================

export async function resetPassword(token, newPassword, req) {
  const prisma = getPrisma();

  const errors = validatePasswordStrength(newPassword);
  if (errors.length) {
    throw new AppError(errors[0], { status: 422, code: 'VALIDATION_ERROR' });
  }

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    include: { user: { select: { id: true, isActive: true, passwordHash: true } } },
  });
  if (!record || record.usedAt) {
    throw new AppError('Reset token is invalid or has already been used', { status: 400, code: 'BAD_REQUEST' });
  }
  if (record.expiresAt <= new Date()) {
    throw new AppError('Reset token has expired', { status: 400, code: 'BAD_REQUEST' });
  }
  if (!record.user.isActive) {
    throw new AppError('Account is not active', { status: 401, code: 'UNAUTHORIZED' });
  }

  const sameAsOld = await verifyPassword(newPassword, record.user.passwordHash);
  if (sameAsOld) {
    throw new AppError('New password must be different from the previous one', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  await revokeAllForUser(record.userId);

  await writeAuditLog({
    userId: record.userId,
    action: AuditAction.PASSWORD_RESET_COMPLETED,
    entityType: 'User',
    entityId: record.userId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return { success: true };
}

// ============================================================
// ACCOUNT ACTIVATION
// ============================================================

/**
 * Activate user account with activation token and set password
 * @param {string} token - Activation token from email
 * @param {string} newPassword - User's chosen password
 * @param {Object} req - Request object for audit
 * @returns {Promise<Object>} Success message
 */
export async function activateAccount(token, newPassword, req) {
  const prisma = getPrisma();

  // Find user by activation token
  const user = await prisma.user.findUnique({
    where: { activationToken: token },
    include: {
      roleAssignments: { include: { role: true } },
    },
  });

  if (!user) {
    throw new AppError('Invalid or expired activation token', { 
      status: 400, 
      code: 'INVALID_TOKEN' 
    });
  }

  // Check if already activated
  if (user.isActivated) {
    throw new AppError('Account is already activated', { 
      status: 400, 
      code: 'ALREADY_ACTIVATED' 
    });
  }

  // Check token expiry
  if (isTokenExpired(user.activationTokenExpiry)) {
    throw new AppError('Activation token has expired. Please contact support to request a new one.', { 
      status: 400, 
      code: 'TOKEN_EXPIRED' 
    });
  }

  // Validate new password
  const passwordErrors = validatePasswordStrength(newPassword);
  if (passwordErrors.length > 0) {
    throw new AppError(passwordErrors.join('. '), { 
      status: 422, 
      code: 'VALIDATION_ERROR' 
    });
  }

  // Hash the new password
  const passwordHash = await hashPassword(newPassword);

  // Update user: activate account, set password, clear activation token
  await prisma.user.update({
    where: { id: user.id },
    data: {
      isActivated: true,
      passwordHash,
      passwordChangedAt: new Date(),
      activationToken: null,
      activationTokenExpiry: null,
    },
  });

  // Audit log
  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACCOUNT_ACTIVATED ?? 'ACCOUNT_ACTIVATED',
    entityType: 'User',
    entityId: user.id,
    newValue: { email: user.email, activatedAt: new Date() },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  // Send welcome email
  try {
    const fullName = `${user.firstName} ${user.lastName}`;
    const role = user.roleAssignments[0]?.role.role || 'USER';
    await emailService.sendWelcomeEmail(user.email, fullName, role);
  } catch (emailError) {
    logger.error(`Failed to send welcome email to ${user.email}:`, emailError);
  }

  return {
    message: 'Account activated successfully. You can now log in.',
    email: user.email,
  };
}

/**
 * Resend activation email
 * @param {string} email - User email
 * @param {Object} req - Request object for audit
 * @returns {Promise<Object>} Success message
 */
export async function resendActivationEmail(email, req) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    // Don't reveal if email exists
    return {
      message: 'If an account exists with this email, an activation link will be sent.',
    };
  }

  if (user.isActivated) {
    throw new AppError('Account is already activated', { 
      status: 400, 
      code: 'ALREADY_ACTIVATED' 
    });
  }

  // Generate new token
  const activationToken = generateActivationToken();
  const activationTokenExpiry = getActivationTokenExpiry();

  await prisma.user.update({
    where: { id: user.id },
    data: {
      activationToken,
      activationTokenExpiry,
    },
  });

  // Send activation email
  try {
    const fullName = `${user.firstName} ${user.lastName}`;
    await emailService.sendActivationEmail(email, fullName, activationToken);
  } catch (emailError) {
    logger.error(`Failed to send activation email to ${email}:`, emailError);
    throw new AppError('Failed to send activation email. Please try again later.', { 
      status: 500, 
      code: 'EMAIL_ERROR' 
    });
  }

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.ACTIVATION_EMAIL_RESENT ?? 'ACTIVATION_EMAIL_RESENT',
    entityType: 'User',
    entityId: user.id,
    newValue: { email },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return {
    message: 'If an account exists with this email, an activation link will be sent.',
  };
}
