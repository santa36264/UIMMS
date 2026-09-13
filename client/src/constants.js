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