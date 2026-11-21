/**
 * Domain constants shared across the UI (labels + status color keys).
 * Values mirror the backend Prisma enums; no new policy is invented here.
 */

export const ROLES = {
  STUDENT: 'Student',
  COMPANY_SUPERVISOR: 'Company Supervisor',
  ACADEMIC_SUPERVISOR: 'Academic Supervisor',
  COORDINATOR: 'Internship Coordinator',
  HOD: 'Head of Department',
};

export const PLACEMENT_STATUSES = [
  'DRAFT',
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'LETTER_GENERATED',
  'COMPANY_ACCEPTED',
  'ACTIVE',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'TRANSFERRED',
  'WITHDRAWN',
  'FAILED',
];

/** Allowed placement status transitions (mirrors server ALLOWED_TRANSITIONS). */
export const PLACEMENT_TRANSITIONS = {
  DRAFT: ['REQUESTED', 'CANCELLED'],
  REQUESTED: ['UNDER_REVIEW', 'CANCELLED', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['LETTER_GENERATED', 'CANCELLED'],
  LETTER_GENERATED: ['COMPANY_ACCEPTED', 'CANCELLED'],
  COMPANY_ACCEPTED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['COMPLETED', 'TRANSFERRED', 'FAILED', 'CANCELLED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
  TRANSFERRED: [],
  WITHDRAWN: [],
  FAILED: [],
};

export const REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
];

export const ASSIGNMENT_STATUSES = ['PROPOSED', 'APPROVED', 'REJECTED', 'CANCELLED'];

export const ACTIVITY_STATUSES = ['DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'REJECTED'];

export const REPORT_STATUSES = ['DRAFT', 'SUBMITTED', 'COMPANY_REVIEW', 'APPROVED', 'RETURNED'];

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

export const EVALUATION_TYPES = ['COMPANY', 'ACADEMIC', 'DEFENSE'];

export const EVALUATION_STATUSES = ['DRAFT', 'SUBMITTED', 'REVIEWED', 'PUBLISHED'];

export const DEFENSE_STATUSES = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export const FINAL_RESULT_STATUSES = ['DRAFT', 'CALCULATED', 'APPROVED', 'PUBLISHED'];

export const ORGANIZATION_TYPES = ['COMPANY', 'NGO', 'GOVERNMENT', 'OTHER'];

export const VISIT_TYPES = ['PHYSICAL', 'PHONE', 'ONLINE', 'OTHER'];

export const ACCEPTANCE_STATUSES = [
  'PENDING',
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'REJECTED',
  'NOT_SUBMITTED',
];

/** Map backend Document.status to the acceptance workflow label (mirrors server). */
export function acceptanceLabel(status) {
  switch (status) {
    case 'UPLOADED': return 'SUBMITTED';
    case 'PENDING_REVIEW': return 'UNDER_REVIEW';
    case 'VERIFIED': return 'ACCEPTED';
    case 'REJECTED': return 'REJECTED';
    default: return status || 'UNKNOWN';
  }
}

/** Maps a status/type string to a semantic tone used by <StatusBadge>. */
export function statusTone(value) {
  if (!value) return 'slate';
  const v = String(value).toUpperCase();
  const positive = ['ACTIVE', 'APPROVED', 'VERIFIED', 'PRESENT', 'COMPLETED', 'PUBLISHED', 'SYNCED', 'VALID'];
  const warning = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'PROPOSED', 'PENDING', 'LATE', 'SCHEDULED', 'COMPANY_REVIEW', 'EXCUSED', 'REVIEWED', 'CALCULATED', 'WAITING'];
  const danger = ['REJECTED', 'ABSENT', 'CANCELLED', 'FAILED', 'INVALID', 'FAILED_TO_SYNC'];
  const info = ['REQUESTED', 'LETTER_GENERATED', 'COMPANY_ACCEPTED', 'IN_PROGRESS', 'RETURNED', 'SUBSCRIBED', 'SYNCING'];
  if (positive.includes(v)) return 'green';
  if (warning.includes(v)) return 'amber';
  if (danger.includes(v)) return 'red';
  if (info.includes(v)) return 'blue';
  return 'slate';
}

export function capitalize(value) {
  if (!value) return '';
  return String(value).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/* -------------------------------------------------------------------------- */
/* Design-system additions (additive only).                                   */
/* -------------------------------------------------------------------------- */

/**
 * Human-readable label for a backend enum value without changing the value.
 * `UNDER_REVIEW` → `Under review`; `syncing` → `Syncing`.
 */
export function humanizeStatus(value) {
  if (value === undefined || value === null || value === '') return 'Unknown';
  const acronyms = new Set(['UIMMS', 'KIOT', 'NGO', 'HOD', 'QR', 'PDF', 'CSV']);
  return String(value)
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (acronyms.has(upper)) return upper;
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Chart palette derived from the navy/gold identity and complementary
 * semantic tones. Mirrored by `theme.colors.chart` in tailwind.config.js.
 */
export const CHART_COLORS = Object.freeze({
  brand: '#2a5fa6',
  sky: '#82abd9',
  gold: '#d18d1c',
  amber: '#eec75c',
  teal: '#0f766e',
  emerald: '#047857',
  violet: '#7c3aed',
  rose: '#be123c',
  cyan: '#0e7490',
  slate: '#64748b',
  grid: '#e2e8f0',
});

/** Ordered palette for categorical series (donuts, multi-series charts). */
export const CHART_PALETTE = Object.freeze([
  CHART_COLORS.brand,
  CHART_COLORS.gold,
  CHART_COLORS.teal,
  CHART_COLORS.violet,
  CHART_COLORS.rose,
  CHART_COLORS.cyan,
  CHART_COLORS.sky,
  CHART_COLORS.emerald,
  CHART_COLORS.amber,
  CHART_COLORS.slate,
]);

// Legacy call sites pass raw indigo/emerald/etc. hex values. Translate those
// to the brand palette so existing pages adopt the new system without edits.
const LEGACY_CHART_COLORS = Object.freeze({
  '#6366f1': CHART_COLORS.brand,
  '#22c55e': CHART_COLORS.emerald,
  '#f59e0b': CHART_COLORS.gold,
  '#ef4444': CHART_COLORS.rose,
  '#06b6d4': CHART_COLORS.cyan,
  '#a855f7': CHART_COLORS.violet,
  '#64748b': CHART_COLORS.slate,
  '#f97316': CHART_COLORS.gold,
  '#14b8a6': CHART_COLORS.teal,
  '#ec4899': CHART_COLORS.rose,
  '#8b5cf6': CHART_COLORS.violet,
  '#f1f5f9': CHART_COLORS.grid,
});

/** Resolve a caller-supplied chart color to a design-system token. */
export function chartColor(value, fallback = 'brand') {
  if (!value) return CHART_COLORS[fallback] || CHART_COLORS.brand;
  const key = String(value).toLowerCase();
  if (LEGACY_CHART_COLORS[key]) return LEGACY_CHART_COLORS[key];
  if (CHART_COLORS[value]) return CHART_COLORS[value];
  // CSS color names / custom values from callers are passed through as-is.
  return value;
}

/** Nth color of the categorical palette, wrapped for long series. */
export function chartColorAt(index) {
  return CHART_PALETTE[((index % CHART_PALETTE.length) + CHART_PALETTE.length) % CHART_PALETTE.length];
}