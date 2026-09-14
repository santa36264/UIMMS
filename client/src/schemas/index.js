/**
 * UIMMS client-side validation schemas.
 *
 * These schemas mirror the API contract for use in form validation on the
 * frontend. They provide UX-level feedback only — the backend remains the
 * authoritative validator. Never copy backend business rules here and assume
 * the client check is sufficient.
 *
 * Pattern: import only the schema you need in your feature file.
 *
 * Example:
 *   import { loginSchema } from '../../schemas';
 *   const result = loginSchema.safeParse({ email, password });
 */

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = {
  validate({ email, password }) {
    const errors = {};
    if (!email || !email.includes('@')) errors.email = 'Valid email is required.';
    if (!password || password.length < 1) errors.password = 'Password is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Profile ──────────────────────────────────────────────────────────────────

export const updateProfileSchema = {
  validate({ firstName, lastName }) {
    const errors = {};
    if (!firstName?.trim()) errors.firstName = 'First name is required.';
    if (!lastName?.trim()) errors.lastName = 'Last name is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Placement request ────────────────────────────────────────────────────────

export const placementRequestSchema = {
  validate({ organizationId, academicYearId }) {
    const errors = {};
    if (!organizationId) errors.organizationId = 'Organisation is required.';
    if (!academicYearId) errors.academicYearId = 'Academic year is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Organisation ─────────────────────────────────────────────────────────────

export const organizationSchema = {
  validate({ name, organizationType }) {
    const errors = {};
    if (!name?.trim()) errors.name = 'Organisation name is required.';
    const validTypes = ['COMPANY', 'NGO', 'GOVERNMENT', 'OTHER'];
    if (!organizationType || !validTypes.includes(organizationType)) {
      errors.organizationType = 'A valid organisation type is required.';
    }
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Opportunity ──────────────────────────────────────────────────────────────

export const opportunitySchema = {
  validate({ title }) {
    const errors = {};
    if (!title?.trim()) errors.title = 'Title is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Evaluation score ─────────────────────────────────────────────────────────

/**
 * Validate a single score entry against a criterion's maximum.
 * The server enforces the real limit; this provides instant UX feedback.
 * @param {number|string} score
 * @param {number} maxScore
 * @returns {{ ok: boolean, error?: string }}
 */
export function validateScore(score, maxScore) {
  const n = Number(score);
  if (Number.isNaN(n)) return { ok: false, error: 'Score must be a number.' };
  if (n < 0) return { ok: false, error: 'Score cannot be negative.' };
  if (n > maxScore) return { ok: false, error: `Score cannot exceed ${maxScore}.` };
  return { ok: true };
}

// ─── Weekly report ────────────────────────────────────────────────────────────

export const weeklyReportSchema = {
  validate({ weekNumber, summary }) {
    const errors = {};
    const n = Number(weekNumber);
    if (!weekNumber || Number.isNaN(n) || n < 1) {
      errors.weekNumber = 'A positive week number is required.';
    }
    if (!summary?.trim()) errors.summary = 'Summary is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};

// ─── Daily activity ───────────────────────────────────────────────────────────

export const dailyActivitySchema = {
  validate({ activityDate, activities }) {
    const errors = {};
    if (!activityDate) errors.activityDate = 'Activity date is required.';
    if (!activities?.trim()) errors.activities = 'Activity description is required.';
    return { ok: Object.keys(errors).length === 0, errors };
  },
};
