# UIMMS Entity-Relationship Diagram

Stage 02 — Database Architecture & Core Data Model.

This ERD mirrors the implemented Prisma schema (`server/prisma/schema.prisma`) exactly.
Table names below match the physical MySQL tables.

## ER Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o| student_profiles : "1:1 profile"
    users ||--o| company_supervisor_profiles : "1:1 profile"
    users ||--o| academic_supervisor_profiles : "1:1 profile"
    users ||--o{ user_role_assignments : ""
    roles ||--o{ user_role_assignments : ""

    user_role_assignments }o--|| users : ""
    user_role_assignments }o--|| roles : ""

    users ||--o{ placement_status_history : "changedBy"
    users ||--o{ placement_requests : "reviewedBy"
    users ||--o{ daily_activities : "reviewedBy"
    users ||--o{ attendance_records : "recordedBy"
    users ||--o{ documents : "uploadedBy"
    users ||--o{ documents : "verifiedBy"
    users ||--o{ support_letters : "generatedBy"
    users ||--o{ supervisor_assignments : "assignedBy (Coordinator)"
    users ||--o{ supervisor_assignments : "approvedBy (HOD)"
    users ||--o{ final_results : "advisorApproved"
    users ||--o{ final_results : "hodApproved"
    users ||--o{ defense_panel_members : ""
    users ||--o{ final_reports : "reviewedBy"
    users ||--o{ notifications : ""
    users ||--o{ audit_logs : ""
    users ||--o{ evaluations : "evaluator"

    departments ||--o{ student_profiles : ""
    departments ||--o{ academic_supervisor_profiles : ""
    departments ||--o{ internship_opportunities : ""
    departments ||--o{ placements : ""
    departments ||--o{ defense_sessions : ""
    departments ||--o{ placement_requests : "requestedDepartment"

    academic_years ||--o{ semesters : ""
    academic_years ||--o{ placements : ""
    academic_years ||--o{ placement_requests : ""
    academic_years ||--o{ defense_sessions : ""
    semesters ||--o{ placements : ""

    organizations ||--o{ organization_contacts : ""
    organizations ||--o{ company_supervisor_profiles : ""
    organizations ||--o{ internship_opportunities : ""
    organizations ||--o{ placements : ""
    organizations ||--o{ placement_requests : ""

    student_profiles ||--o{ placements : ""
    student_profiles ||--o{ placement_requests : ""

    internship_opportunities ||--o{ placements : ""
    company_supervisor_profiles ||--o{ placements : ""
    company_supervisor_profiles ||--o{ evaluations : "companySupervisor"
    academic_supervisor_profiles ||--o{ supervisor_assignments : ""
    academic_supervisor_profiles ||--o{ supervision_visits : ""
    academic_supervisor_profiles ||--o{ evaluations : "academicSupervisor"

    placements ||--|{ placement_status_history : ""
    placements ||--o{ supervisor_assignments : ""
    placements ||--o{ supervision_visits : ""
    placements ||--o{ daily_activities : ""
    placements ||--o{ weekly_reports : ""
    placements ||--o{ attendance_records : ""
    placements ||--o{ documents : ""
    placements ||--o| support_letters : ""
    placements ||--o{ evaluations : ""
    placements ||--o| final_reports : ""
    placements ||--o| final_results : ""
    placements ||--o{ defense_scores : ""

    evaluation_templates ||--o{ evaluation_criteria : ""
    evaluation_templates ||--o{ evaluations : ""
    evaluation_criteria ||--o{ evaluation_scores : ""
    evaluations ||--o{ evaluation_scores : ""

    documents |o--o| final_reports : "optional document"

    defense_sessions ||--o{ defense_panel_members : ""
    defense_sessions ||--o{ defense_scores : ""
    defense_panel_members ||--o{ defense_scores : ""
```

## Legend

| Symbol | Meaning |
| ------ | ------- |
| `||--o{` | one to zero-or-many |
| `||--|{` | one to exactly-many |
| `||--o|` | one to zero-or-one |
| `||--||` | one to one |
| `o{--o{` | zero-or-many to zero-or-many |

## Relation Notes

- All models use `String` UUID primary keys (`@default(uuid())`).
- One-to-one profile links (`users ↔ *_profiles`) are enforced with `@unique` foreign keys and
  `onDelete: Cascade` (deleting a user removes optional profiles referencing it).
- `Placement` is the hub of the internship lifecycle. All sub-records (status history, visits,
  logbook, weekly reports, attendance, documents, evaluations, results) reference it directly.
- **Supervisor reassignment:** `SupervisorAssignment` is now **one-to-many** from `Placement`
  (`@@unique([placementId])` removed in Stage 04). Multiple assignment rows per placement
  preserve the full supervisor history; the `status` field (PROPOSED/APPROVED/REJECTED/CANCELLED)
  distinguishes the current assignment from historical ones.
- `EvaluationScore` has a composite unique constraint `(evaluationId, criterionId)` to prevent
  duplicate criterion scores for the same evaluation (Stage 04).
- `WeeklyReport` has a composite unique constraint `(placementId, weekNumber)` to prevent
  duplicate weekly reports per placement week (Stage 04).
- `AttendanceRecord` has a composite unique constraint `(placementId, attendanceDate)` to prevent
  duplicate attendance records per placement day (Stage 04).
- Historical protection: `Placement.status` transitions are captured immutably in
  `placement_status_history`; rejected `placement_requests` are never deleted; supervisor
  `isActive` flags preserve history when staff leave.
- `Evaluations` unifies company/academic/defense-type evaluations against `evaluation_templates`,
  and `evaluation_scores` store per-criterion scores. Defense-specific panel scoring lives in
  `defense_scores`.
- `documentId` on `final_reports` is `@unique` and optional, giving a 1-to-at-most-1 link from
  `documents`.