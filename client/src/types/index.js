/**
 * UIMMS frontend type definitions.
 *
 * This project uses plain JavaScript. Types here are documented as JSDoc
 * @typedef entries so editors provide autocomplete and inline docs without
 * requiring TypeScript compilation.
 *
 * All types mirror the API contract (docs/api/endpoints.md) and the Prisma
 * schema (server/prisma/schema.prisma). Never invent fields that the backend
 * does not return.
 */

// ─── Enums (mirror Prisma schema) ────────────────────────────────────────────

/** @typedef {'STUDENT'|'COMPANY_SUPERVISOR'|'ACADEMIC_SUPERVISOR'|'COORDINATOR'|'HOD'} UserRole */

/** @typedef {'DRAFT'|'REQUESTED'|'UNDER_REVIEW'|'APPROVED'|'LETTER_GENERATED'|'COMPANY_ACCEPTED'|'ACTIVE'|'COMPLETED'|'REJECTED'|'CANCELLED'|'TRANSFERRED'|'WITHDRAWN'|'FAILED'} PlacementStatus */

/** @typedef {'DRAFT'|'SUBMITTED'|'UNDER_REVIEW'|'APPROVED'|'REJECTED'|'CANCELLED'} PlacementRequestStatus */

/** @typedef {'PROPOSED'|'APPROVED'|'REJECTED'|'CANCELLED'} SupervisorAssignmentStatus */

/** @typedef {'COMPANY'|'ACADEMIC'|'DEFENSE'} EvaluationType */

/** @typedef {'DRAFT'|'SUBMITTED'|'REVIEWED'|'PUBLISHED'} EvaluationStatus */

/** @typedef {'DRAFT'|'SUBMITTED'|'UNDER_REVIEW'|'APPROVED'|'REVISION_REQUIRED'|'REJECTED'} FinalReportStatus */

/** @typedef {'SCHEDULED'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED'} DefenseSessionStatus */

/** @typedef {'DRAFT'|'CALCULATED'|'APPROVED'|'PUBLISHED'} FinalResultStatus */

/** @typedef {'PRESENT'|'ABSENT'|'LATE'|'EXCUSED'} AttendanceStatus */

/** @typedef {'UPLOADED'|'PENDING_REVIEW'|'VERIFIED'|'REJECTED'} DocumentStatus */

/** @typedef {'SUPPORT_LETTER'|'ACCEPTANCE_LETTER'|'HOST_AGREEMENT'|'LOGBOOK'|'FINAL_REPORT'|'COMPANY_EVALUATION'|'CLEARANCE_FORM'|'OTHER'} DocumentType */

/** @typedef {'OPPORTUNITY'|'STUDENT_FOUND'} PlacementSource */

/** @typedef {'COMPANY'|'NGO'|'GOVERNMENT'|'OTHER'} OrganizationType */

/** @typedef {'PHYSICAL'|'PHONE'|'ONLINE'|'OTHER'} VisitType */

// ─── Core entities ────────────────────────────────────────────────────────────

/**
 * @typedef {Object} User
 * @property {string} id
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} email
 * @property {string|null} phone
 * @property {boolean} isActive
 * @property {UserRole[]} roles
 */

/**
 * @typedef {Object} Placement
 * @property {string} id
 * @property {string} studentId
 * @property {string} organizationId
 * @property {string} academicYearId
 * @property {string} departmentId
 * @property {PlacementStatus} status
 * @property {PlacementSource} placementSource
 * @property {string|null} startDate
 * @property {string|null} expectedEndDate
 * @property {string|null} actualEndDate
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} PlacementRequest
 * @property {string} id
 * @property {string} studentId
 * @property {string} organizationId
 * @property {string} academicYearId
 * @property {PlacementRequestStatus} status
 * @property {string|null} rejectionReason
 * @property {string} submittedAt
 * @property {string} createdAt
 */

/**
 * @typedef {Object} Organization
 * @property {string} id
 * @property {string} name
 * @property {OrganizationType} organizationType
 * @property {string|null} city
 * @property {boolean} isActive
 * @property {boolean} isVerified
 */

/**
 * @typedef {Object} Evaluation
 * @property {string} id
 * @property {string} placementId
 * @property {EvaluationType} evaluationType
 * @property {EvaluationStatus} status
 * @property {number|null} totalScore
 * @property {string|null} comments
 * @property {string|null} submittedAt
 * @property {EvaluationScore[]} scores
 */

/**
 * @typedef {Object} EvaluationScore
 * @property {string} id
 * @property {string} evaluationId
 * @property {string} criterionId
 * @property {number} score
 */

/**
 * @typedef {Object} EvaluationCriterion
 * @property {string} id
 * @property {string} evaluationTemplateId
 * @property {string} name
 * @property {number} maxScore
 * @property {number} weight
 * @property {number} displayOrder
 * @property {boolean} isRequired
 */

/**
 * @typedef {Object} Notification
 * @property {string} id
 * @property {string} userId
 * @property {string} type
 * @property {string} title
 * @property {string} message
 * @property {boolean} isRead
 * @property {string|null} readAt
 * @property {string} createdAt
 */

/**
 * @typedef {Object} FinalResult
 * @property {string} id
 * @property {string} placementId
 * @property {number|null} companyScore
 * @property {number|null} academicScore
 * @property {number|null} defenseScore
 * @property {number|null} finalScore
 * @property {string|null} grade
 * @property {FinalResultStatus} status
 * @property {string} calculatedAt
 */

/**
 * @typedef {Object} ApiMeta
 * @property {number} page
 * @property {number} limit
 * @property {number} total
 * @property {number} totalPages
 */

/**
 * @template T
 * @typedef {Object} ApiListResponse
 * @property {boolean} success
 * @property {string} message
 * @property {T[]} data
 * @property {ApiMeta} meta
 */
