import crypto from 'crypto';

/**
 * Generate a secure random activation token
 * @returns {string} Hex-encoded token (64 characters)
 */
export function generateActivationToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Generate activation token expiry (24 hours from now)
 * @returns {Date} Expiry datetime
 */
export function getActivationTokenExpiry() {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 24);
  return expiry;
}

/**
 * Generate password reset token expiry (1 hour from now)
 * @returns {Date} Expiry datetime
 */
export function getPasswordResetTokenExpiry() {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1);
  return expiry;
}

/**
 * Check if a token has expired
 * @param {Date} expiryDate - Token expiry date
 * @returns {boolean} True if expired
 */
export function isTokenExpired(expiryDate) {
  if (!expiryDate) return true;
  return new Date() > new Date(expiryDate);
}
