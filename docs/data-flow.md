# UIMMS Data Flow

Stage 03 — System Architecture & Technical Design.

This document describes the major end-to-end flows of the system using Mermaid diagrams.
The flows match the intended architecture ([architecture.md](/docs/architecture.md)) and the
implemented Stage 02 database schema ([database.md](/docs/database.md), [erd.md](/docs/erd.md)).

Flow legend:

- **Actor** — who starts the flow.
- **Backend** — the Express layer touched (controller/service).
- **Data** — the database tables/records involved.
- Diagrams show the *design*; API endpoints and controller logic are implemented in later stages.

---

## Flow 1 — Student Placement Request

A student finds an organization themselves and requests placement through that organization.

```mermaid
sequenceDiagram
    participant S as Student (React)
    participant API as Express API<br/>placement-requests module
    participant DB as MySQL (Prisma)

    S->>API: Submit placement request (org, reason, academic year)
    Note over API: Zod validation<br/>AuthN (student) + AuthZ (own request)
    API->>DB: Create PlacementRequest (status=SUBMITTED)
    API-->>S: 201 { success, data: request }
    S-->>API: (update later if needed)
    Note over DB: Rejected requests remain historical<br/>(PlacementRequest never deleted)
```

Data: `PlacementRequest` (+ optional `Organization`, `StudentProfile`, `AcademicYear`).

---

## Flow 2 — Company Acceptance

Coordinator reviews the request; if approved, a placement record is created and the
company accepts.

```mermaid
sequenceDiagram
    participant C as Coordinator (React)
    participant API as Express API<br/>placement-requests + placements
    participant DB as MySQL (Prisma)

    C->>API: Review placement request (approve / reject)
    API->>DB: Update PlacementRequest (status=APPROVED or REJECTED)
    alt approved
        API->>DB: Create Placement (status=APPROVED, source=STUDENT_FOUND)<br/>insert PlacementStatusHistory (-> APPROVED)
        API->>DB: Create/update Document + status (company acceptance letter)
        API-->>C: 200 { success, data }
    else rejected
        API-->>C: 200 { success, data }<br/>request stays in history with rejectionReason
    end
```

Data: `PlacementRequest`, `Placement`, `PlacementStatusHistory`, `Document`.

---

## Flow 3 — Support Letter Generation

An approved placement triggers support-letter generation with a unique QR token.

```mermaid
sequenceDiagram
    participant C as Coordinator (React)
    participant API as Express API<br/>support-letters + documents
    participant PDF as PdfService
    participant DB as MySQL (Prisma)

    C->>API: Request support letter for approved placement
    API->>DB: Read Placement (must be APPROVED / LETTER_GENERATED)
    API->>DB: Create SupportLetter (letterNumber, qrToken unique)<br/>status=GENERATED
    API->>PDF: Generate letter PDF with embedded QR
    PDF-->>API: PDF buffer/path
    API->>DB: Create Document (type=SUPPORT_LETTER, filePath)
    API->>DB: Update Placement status=LETTER_GENERATED + status history
    API-->>C: 200 { success, data: letter }
```

Data: `Placement`, `SupportLetter`, `Document`, `PlacementStatusHistory`.

---

## Flow 4 — Academic Supervisor Assignment

Coordinator proposes an academic supervisor; HOD reviews and approves.

```mermaid
sequenceDiagram
    participant CO as Coordinator (React)
    participant HO as HOD (React)
    participant API as Express API<br/>supervisor-assignments
    participant DB as MySQL (Prisma)

    CO->>API: Propose academic supervisor for placement
    API->>DB: Create SupervisorAssignment (status=PROPOSED, assignedBy=Coordinator)
    API-->>CO: 200 { success }
    HO->>API: Review proposal (approve / adjust / reject)
    API->>DB: Update SupervisorAssignment (status=APPROVED/REJECTED,<br/>approvedBy=HOD, approvedAt)
    API-->>HO: 200 { success }
    Note over DB: Workload limits later enforced from configurable settings,<br/>not hard-coded.
```

Data: `SupervisorAssignment`, `Placement`, `AcademicSupervisorProfile`.

---

## Flow 5 — Daily Logbook Submission

A student records a daily activity (online, and offline-capable in the PWA stage).

```mermaid
sequenceDiagram
    participant S as Student (React PWA)
    participant O as IndexedDB (offline queue)
    participant API as Express API<br/>logbook
    participant DB as MySQL (Prisma)

    S->>S: Compose daily activity (may be offline)
    alt online
        S->>API: Submit DailyActivity (placement, date, week, activities)
        API->>DB: Create DailyActivity (status=DRAFT/SUBMITTED)
        API-->>S: 201 { success }
    else offline (later stage)
        S->>O: Store locally with stable client id<br/>enqueue for sync
        Note over O,API: On reconnect, sync with idempotency check<br/>(client id prevents duplicates)
        O->>API: Sync queue
        API->>DB: Create DailyActivity (if not already present)
    end
    API-->>S: Sync status / confirmation
```

Data: `DailyActivity`, `Placement`. Offline sync uses stable client-generated identifiers.

---

## Flow 6 — Weekly Progress

Student submits a weekly report; academic supervisor reviews it.

```mermaid
sequenceDiagram
    participant S as Student (React)
    participant A as Academic Supervisor (React)
    participant API as Express API<br/>weekly-reports + logbook
    participant DB as MySQL (Prisma)

    S->>API: Submit WeeklyReport (week#, summary, outcomes)
    API->>DB: Create WeeklyReport (submittedAt)
    API-->>S: 201 { success }
    A->>API: Review weekly report
    Note over API: AuthZ: supervisor assigned to placement
    API->>DB: Update WeeklyReport (reviewedAt) / notify student
    API-->>A: 200 { success }
```

Data: `WeeklyReport`, `Placement`, `SupervisorAssignment`, `Notification`.

---

## Flow 7 — Company Evaluation

A company supervisor evaluates a student (via registered account or a future secure
token/magic link).

```mermaid
sequenceDiagram
    participant CS as Company Supervisor<br/>(registered account OR secure token)
    participant API as Express API<br/>evaluations
    participant DB as MySQL (Prisma)

    CS->>API: Authenticate (JWT) or redeem secure evaluation token
    API->>DB: Read placement + company supervisor authorization
    API->>DB: List evaluation template + criteria
    API-->>CS: Evaluation form (criteria, weights)
    CS->>API: Submit scores + comments
    API->>DB: Create Evaluations (type=COMPANY, status=SUBMITTED)<br/>create EvaluationScore per criterion
    API->>DB: AuditLog (evaluation submitted)
    API-->>CS: 202/200 { success }
    Note over DB: Token invalidation after submission (later).<br/>Historical evaluations survive supervisor deactivation.
```

Data: `Evaluations`, `EvaluationScore`, `EvaluationTemplate`/`EvaluationCriterion`,
`Placement`, `CompanySupervisorProfile`, `AuditLog`.

---

## Flow 8 — Academic Evaluation

The academic supervisor evaluates the assigned student.

```mermaid
sequenceDiagram
    participant A as Academic Supervisor (React)
    participant API as Express API<br/>evaluations
    participant DB as MySQL (Prisma)

    A->>API: Load assigned student evaluations
    Note over API: AuthZ: supervisor assignment verified server-side
    A->>API: Submit academic evaluation (scores + comments)
    API->>DB: Create Evaluations (type=ACADEMIC, status=SUBMITTED)<br/>create EvaluationScore per criterion
    API->>DB: AuditLog (evaluation submitted)
    API-->>A: 200 { success }
```

Data: `Evaluations`, `EvaluationScore`, `SupervisorAssignment`, `Placement`, `AuditLog`.

---

## Flow 9 — Defense

A defense session is scheduled; panel members score each student.

```mermaid
sequenceDiagram
    participant CO as Coordinator (React)
    participant PM as Panel Member (React)
    participant API as Express API<br/>defense
    participant DB as MySQL (Prisma)

    CO->>API: Schedule DefenseSession (academic year, department, date, location)
    API->>DB: Create DefenseSession (status=SCHEDULED)<br/>add DefensePanelMember(s)
    API-->>CO: 201 { success }
    PM->>API: Submit individual DefenseScore (placement, score, comments)
    API->>DB: Create DefenseScore (panel member, placement)
    API-->>PM: 200 { success }
    API->>DB: After scoring, DefenseSession status → COMPLETED
```

Data: `DefenseSession`, `DefensePanelMember`, `DefenseScore`, `Placement`.

---

## Flow 10 — Final Grade Approval

Component scores are aggregated using configurable weights; advisor and HOD approve.

```mermaid
sequenceDiagram
    participant ADS as Advisor (React)
    participant HOD as HOD (React)
    participant API as Express API<br/>final-results
    participant DB as MySQL (Prisma)

    API->>DB: Read company/academic/defense scores for placement<br/>read active GradeConfiguration (weights)
    API->>DB: Compute FinalResult (finalScore, grade), status=CALCULATED
    ADS->>API: Approve result
    API->>DB: FinalResult status=APPROVED (approvedByAdvisor, advisorApprovedAt)
    HOD->>API: Approve result (where policy requires)
    API->>DB: FinalResult status=APPROVED/PUBLISHED (approvedByHod, hodApprovedAt)
    API-->>HOD: 200 { success }
    Note over DB: Weights are configurable (GradeConfiguration),<br/>never hard-coded; approval chain per university policy.
```

Data: `FinalResult`, `Placement`, `Evaluations`, `GradeConfiguration`, `User` (approvers).

---

## Summary Table

| # | Flow | Primary data |
|---|------|--------------|
| 1 | Student placement request | PlacementRequest |
| 2 | Company acceptance | PlacementRequest → Placement + status history |
| 3 | Support letter generation | SupportLetter, Document, Placement |
| 4 | Academic supervisor assignment | SupervisorAssignment |
| 5 | Daily logbook submission | DailyActivity |
| 6 | Weekly progress | WeeklyReport |
| 7 | Company evaluation | Evaluations, EvaluationScore |
| 8 | Academic evaluation | Evaluations, EvaluationScore |
| 9 | Defense | DefenseSession, DefensePanelMember, DefenseScore |
| 10 | Final grade approval | FinalResult, GradeConfiguration |

These flows are architectural specifications. Endpoint definitions are finalized in the
API specification stage, and implementations follow in later stages.