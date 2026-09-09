# UIMMS Database Documentation

Stage 02 — Database Architecture & Core Data Model

## 1. Database Purpose

UIMMS (University Internship Management and Monitoring System) manages internship
activities for students of **one university**. The database stores the full internship
lifecycle: student profiles, persistent organizations, company and academic supervisors,
placements, supervision visits, logbooks, attendance, documents, support letters,
evaluations, defense sessions, final results, notifications, and audit logs.

It is a relational MySQL database accessed exclusively through Prisma ORM.

## 2. Main Entities

| Model (Prisma) | Table | Purpose |
| --------------- | ----- | ------- |
| `User` | `users` | Central user account. Email unique, password stored as hash only. |
| `Role` / `UserRoleAssignment` | `roles`, `user_role_assignments` | Role catalog (many-to-many with users). |
| `Department` | `departments` | Academic department (e.g. Computer Engineering). |
| `AcademicYear` / `Semester` | `academic_years`, `semesters` | e.g. 2025/2026 with its semesters. |
| `StudentProfile` | `student_profiles` | Persistent university student linked 1:1 to a `User`. |
| `Organization` | `organizations` | Persistent company/NGO/government entity across all academic years. |
| `OrganizationContact` | `organization_contacts` | A contact person of an organization (not necessarily a system login). |
| `CompanySupervisorProfile` | `company_supervisor_profiles` | Company-side supervisor linked to a `User` and an `Organization`. |
| `AcademicSupervisorProfile` | `academic_supervisor_profiles` | University staff supervising students. |
| `InternshipOpportunity` | `internship_opportunities` | A published internship slot by an organization. |
| `Placement` | `placements` | **Central internship record** for one student, one organization, one year. |
| `PlacementStatusHistory` | `placement_status_history` | Immutable trace of every placement status transition. |
| `PlacementRequest` | `placement_requests` | Student-found organization request; rejected requests are kept. |
| `SupervisorAssignment` | `supervisor_assignments` | Coordinator-proposed, HOD-approved academic supervisor assignment. |
| `SupervisionVisit` | `supervision_visits` | Physical/phone/online/other supervision visits. |
| `DailyActivity` | `daily_activities` | Daily logbook entries of a placement. |
| `WeeklyReport` | `weekly_reports` | Weekly summary reports of a placement. |
| `AttendanceRecord` | `attendance_records` | Daily attendance (PRESENT/ABSENT/LATE/EXCUSED). |
| `Document` | `documents` | File metadata and path (binary stored outside MySQL). |
| `SupportLetter` | `support_letters` | Support letter foundation incl. unique QR token (QR generation is later). |
| `EvaluationTemplate` / `EvaluationCriterion` | `evaluation_templates`, `evaluation_criteria` | Configurable evaluation rubrics. |
| `Evaluations` / `EvaluationScore` | `evaluations`, `evaluation_scores` | Actual company/academic/defense evaluations with per-criterion scores. |
| `FinalReport` | `final_reports` | Student final internship report workflow. |
| `DefenseSession` / `DefensePanelMember` / `DefenseScore` | `defense_sessions`, `defense_panel_members`, `defense_scores` | Defense sessions with multiple panel members. |
| `FinalResult` | `final_results` | Aggregated final result with advisor/HOD approval chain. |
| `GradeConfiguration` | `grade_configurations` | Configurable grading weights (never hard-coded). |
| `Notification` | `notifications` | In-app notification records (delivery is later). |
| `AuditLog` | `audit_logs` | Accountability log for important system actions. |

## 3. Important Relationships

- `User` 1:1 `StudentProfile`, 1:1 `CompanySupervisorProfile`, 1:1 `AcademicSupervisorProfile`
- `User` m:n `Role` (via `UserRoleAssignment`)
- `Department` 1:n `StudentProfile`, `AcademicSupervisorProfile`, `Placement`, `DefenseSession`
- `AcademicYear` 1:n `Semester`, `Placement`, `DefenseSession`
- `Organization` 1:n `OrganizationContact`, `CompanySupervisorProfile`, `InternshipOpportunity`, `Placement`, `PlacementRequest`
- `StudentProfile` 1:n `Placement` (each student may have placements across years)
- `Placement` is the hub: 1:n `PlacementStatusHistory`, `DailyActivity`, `WeeklyReport`, `AttendanceRecord`, `Document`, `SupervisionVisit`; 1:1 `SupervisorAssignment`, `SupportLetter`, `FinalReport`, `FinalResult`; 1:n `Evaluations`, `DefenseScore`
- `EvaluationCriterion` 1:n `EvaluationScore`; `Evaluations` 1:n `EvaluationScore`
- `DefenseSession` 1:n `DefensePanelMember`, `DefenseScore`

## 4. Important Business Rules

- One university only; organizations are not duplicated per academic year or department.
- A company supervisor account is persistent; leaving the company sets `isActive = false`.
- Historical records are never destructively deleted (rejected requests, previous statuses,
  previous supervisor assignments, evaluations, completed internships all remain).
- Cascade deletes are used only where logically safe (child history of a placement, roles,
  contacts/opportunities of an organization); core references use `RESTRICT`/`SET NULL`.
- Placement is the central record per student + organization + academic year.
- Two placement sources: published opportunity (`OPPORTUNITY`) or student-found (`STUDENT_FOUND`).
- Academic supervisor assignment requires Coordinator proposal + HOD approval.
- Supervisor workload limits, grading weights, evaluation criteria, and deadline rules are
  configurable — never hard-coded.
- No GPS/biometric/facial attendance, no QR generation, no binary files in MySQL (this stage).

## 5. Status Enums

| Enum | Values |
| ---- | ------ |
| `UserRole` | STUDENT, COMPANY_SUPERVISOR, ACADEMIC_SUPERVISOR, COORDINATOR, HOD |
| `PlacementSource` | OPPORTUNITY, STUDENT_FOUND |
| `PlacementStatus` | DRAFT, REQUESTED, UNDER_REVIEW, APPROVED, LETTER_GENERATED, COMPANY_ACCEPTED, ACTIVE, COMPLETED, REJECTED, CANCELLED, TRANSFERRED, WITHDRAWN, FAILED |
| `PlacementRequestStatus` | DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED |
| `SupervisorAssignmentStatus` | PROPOSED, APPROVED, REJECTED, CANCELLED |
| `VisitType` | PHYSICAL, PHONE, ONLINE, OTHER |
| `DailyActivityStatus` | DRAFT, SUBMITTED, REVIEWED, APPROVED, REJECTED |
| `AttendanceStatus` | PRESENT, ABSENT, LATE, EXCUSED |
| `DocumentType` | SUPPORT_LETTER, ACCEPTANCE_LETTER, HOST_AGREEMENT, LOGBOOK, FINAL_REPORT, COMPANY_EVALUATION, CLEARANCE_FORM, OTHER |
| `DocumentStatus` | UPLOADED, PENDING_REVIEW, VERIFIED, REJECTED |
| `EvaluationType` | COMPANY, ACADEMIC, DEFENSE |
| `EvaluationStatus` | DRAFT, SUBMITTED, REVIEWED, PUBLISHED |
| `FinalReportStatus` | DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REVISION_REQUIRED, REJECTED |
| `DefenseSessionStatus` | SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED |
| `FinalResultStatus` | DRAFT, CALCULATED, APPROVED, PUBLISHED |
| `OrganizationType` | COMPANY, NGO, GOVERNMENT, OTHER |
| `AcademicLevel` | YEAR_1, YEAR_2, YEAR_3, YEAR_4, YEAR_5 |

## 6. Major Indexes

Single-field indexes:

- `users.email`
- `student_profiles.studentId`, `student_profiles.departmentId`
- `organizations.name`, `organizations.city`, `organizations.isActive`
- `placements.studentId`, `placements.organizationId`, `placements.academicYearId`,
  `placements.status`, `placements.startDate`, `placements.expectedEndDate`
- `company_supervisor_profiles.organizationId`
- `academic_supervisor_profiles.departmentId`
- `supervisor_assignments.placementId` (Stage 04: unique constraint removed for reassignment)
- `supervisor_assignments.academicSupervisorId`
- `daily_activities.placementId`, `daily_activities.activityDate`
- `weekly_reports.placementId`
- `attendance_records.placementId`, `attendance_records.attendanceDate`
- `documents.placementId`
- `evaluations.placementId`, `evaluations.evaluationType`
- `notifications.userId`
- `audit_logs.userId`
- `placement_status_history.placementId` (Stage 04)
- `defense_scores.placementId` (Stage 04)
- `placement_requests.studentId` (Stage 04)

Unique constraints: `users.email`, `roles.role`, `user_role_assignments(userId, roleId)`,
`departments.code`, `academic_years.name`, `student_profiles.userId`, `student_profiles.studentId`,
`company_supervisor_profiles.userId`, `academic_supervisor_profiles.userId`,
`support_letters.placementId`, `support_letters.letterNumber`,
`support_letters.qrToken`, `final_reports.placementId`, `final_reports.documentId`,
`final_results.placementId`.
Stage 04 additions: `evaluation_scores(evaluationId, criterionId)`,
`weekly_reports(placementId, weekNumber)`,
`attendance_records(placementId, attendanceDate)`.

## 7. Migration Instructions

Requirements: MySQL/MariaDB running, `.env` with `DATABASE_URL` (e.g. `mysql://root:@localhost:3306/uimms`).

```bash
# From the server workspace
cd server

# Validate schema, format, generate client
npx prisma format
npx prisma validate
npx prisma generate

# Create a new migration (development only)
npx prisma migrate dev --name <migration_name>
# For a new environment / CI: apply existing migrations only
npx prisma migrate deploy

# Inspect applied state
npx prisma migrate status
```

> Note: on the local XAMPP/MariaDB setup, `prisma migrate dev` applies migrations correctly
> but its shadow-database cleanup can stall. `prisma migrate deploy` avoids the shadow database
> and is preferred for applying migrations.

Mapping to package scripts (run from repo root or server workspace):

- `npm run prisma:generate` — `prisma generate`
- `npm run prisma:migrate` — `prisma migrate dev`
- `npm run prisma:studio` — `prisma studio`

## 8. Seed Instructions

Minimal development seed data is provided (`server/prisma/seed.js`), enabled via the
`prisma.seed` config in `server/package.json`.

```bash
cd server
npm run prisma:seed        # or: node prisma/seed.js
```

Seed contents (idempotent — safe to re-run):
- The 5 roles
- Academic year 2025/2026 with Fall and Spring semesters
- 3 departments (Computer Engineering, Software Engineering, Information Systems)
- 1 sample organization (Sample Tech Company)
- 1 default grade configuration
- Default company and academic evaluation templates with criteria

No fake real-world university/student data is created.

## 9. Important Design Decisions

See `docs/database-decisions.md` for the full decision log. Highlights:

- One university only; no multi-tenant organization scope.
- Organizations are persistent across academic years and departments.
- Company supervisors are persistent accounts; one organization may have many supervisors.
- Placement is the central record; each student has a separate placement per year.
- Historical records are preserved (no destructive deletion).
- Student-found organizations and published opportunities are both supported.
- Grading weights and evaluation criteria are configurable, not hard-coded.
- Support letter stores a unique QR token now; QR generation is deferred to a later stage.

See also `docs/erd.md` for the Mermaid ER diagram that mirrors the schema exactly.

## 10. Stage 04 Schema Corrections

Stage 04 performed a detailed database and ERD validation against confirmed UIMMS requirements.
The following corrections were applied:

### Supervisor reassignment support (critical)

- `SupervisorAssignment`: removed `@@unique([placementId])` constraint.
- `Placement.supervisorAssignment SupervisorAssignment?` → `Placement.supervisorAssignments SupervisorAssignment[]`.
- A placement can now have **multiple** assignment records; `status` (PROPOSED/APPROVED/REJECTED/CANCELLED) distinguishes the current assignment from historical ones.
- This enables the confirmed scenario: a student reassigned from Supervisor X to Supervisor Y retains both records in history.

### Duplicate-prevention unique constraints added

| Table | Constraint | Prevents |
| ----- | ---------- | -------- |
| `evaluation_scores` | `@@unique([evaluationId, criterionId])` | Duplicate criterion scores for the same evaluation |
| `weekly_reports` | `@@unique([placementId, weekNumber])` | Duplicate weekly reports for the same placement and week |
| `attendance_records` | `@@unique([placementId, attendanceDate])` | Duplicate attendance records for the same placement and day |

### Missing indexes added

| Table | Index | Supports |
| ----- | ----- | -------- |
| `placement_status_history` | `placement_status_history_placementId_idx` | Placement status history lookups by placement |
| `defense_scores` | `defense_scores_placementId_idx` | Final-grade computation queries by placement |
| `placement_requests` | `placement_requests_studentId_idx` | Student querying their own placement requests |

### Constraints left to service layer

- **Score ≤ maxScore**: `EvaluationScore.score` can exceed `EvaluationCriterion.maxScore` at the database level. The application service must enforce this.
- **Negative scores**: Not prevented at the DB level (no CHECK constraint on MySQL/MariaDB 10.4). The service layer must reject negative scores.
- **EvaluationType ↔ profile consistency**: `Evaluations.companySupervisorId` is nullable regardless of `evaluationType`. The service layer must ensure the correct profile reference is set based on evaluation type.

### Migration

- Migration name: `20260908180000_stage04_schema_validation`
- Applied via `prisma migrate deploy` (XAMPP/MariaDB compatible)
- No data loss: only index changes; all existing seed data preserved