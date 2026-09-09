import argon2 from 'argon2';
import env from '../config/env.js';

/**
 * Password hashing and verification (Argon2id).
 *
 * Algorithm: argon2id (resistant to both GPU and side-channel tradeoffs).
 * Parameters are OWASP 2023-aligned defaults (memory 64 MiB, time 3, parallelism 4).
 *
 * Never log passwords or password hashes.
 */

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 4,
};

export async function hashPassword(plaintext) {
  return argon2.hash(plaintext, ARGON2_OPTIONS);
}

export async function verifyPassword(plaintext, hash) {
  return argon2.verify(hash, plaintext);
}

/**
 * Password strength rules.
 * Policy is CONFIGURABLE via environment (see PASSWORD_POLICY in env.js);
 * defaults are OWASP-aligned. Returns an array of problem messages (empty = OK).
 * Not a university policy — a security control. Never hard-coded academic rules.
 */
export function validatePasswordStrength(password) {
  const { MIN_LENGTH: minLength, MAX_LENGTH: maxLength, REQUIRE_COMPLEXITY: requireComplexity } = env.PASSWORD_POLICY;
  const errors = [];

  if (typeof password !== 'string') {
    return ['Password must be a string'];
  }
  if (password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters`);
  }
  if (password.length > maxLength) {
    errors.push(`Password must be at most ${maxLength} characters`);
  }
  if (requireComplexity) {
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/];
    const matched = classes.filter((re) => re.test(password)).length;
    if (matched < 3) {
      errors.push('Password must contain at least three of: lowercase, uppercase, digit, symbol');
    }
  }

  return errors;
}

export default { hashPassword, verifyPassword, validatePasswordStrength };