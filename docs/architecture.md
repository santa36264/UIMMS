# UIMMS System Architecture & Technical Design

Stage 03 — System Architecture & Technical Design.

This document defines the complete technical architecture of UIMMS before API and
frontend feature implementation. It is a design specification: it describes *how the
system will be built*, not the finished implementation. Feature implementation happens
in later stages.

Related documents:

- [Database Documentation](/docs/database.md) — schema, enums, indexes, migrations.
- [Database Decisions](/docs/database-decisions.md) — DB-level ADRs (ADR-0004..0018).
- [Architecture Decisions](/docs/architecture-decisions.md) — ADR-ARCH-01..14.
- [ERD](/docs/erd.md) — entity-relationship diagram.
- [Data Flow](/docs/data-flow.md) — major end-to-end flows.
- [Component Diagram](/docs/component-diagram.md) — runtime components.

---

## 1. System Overview

UIMMS is a **layered client-server system** for managing the complete internship lifecycle
of students at **one university**.

```
React PWA (client)
    │  HTTPS / REST API (JSON) under /api/v1
    ▼
Node.js + Express API (server)
    ├── Authentication
    ├── Authorization
    ├── Validation
    ├── Business Logic (services)
    ├── Document Management
    ├── Notification Services
    ├── QR Verification
    ├── Evaluation Services
    ├── Reporting Services
    └── Audit Logging
    │
    ▼
Prisma ORM
    │
    ▼
MySQL Database
```

External/supporting services:

```
Node/Express
    ├── Email provider (Nodemailer — later)
    ├── SMS provider (optional / configurable — later)
    └── File storage (local now, object storage later)
```

Company supervisors access the system through the React web interface or a future
secure token/magic-link for completing evaluations:

```
Company Supervisor
    ▼
React/Web interface OR secure evaluation link
    ▼
UIMMS API
    ▼
Authorization (organization + placement ownership checks)
    ▼
Company evaluation
```

### Scope constraints

- The system serves **one university**. There is no multi-university/multi-tenant scope.
- Students from other universities who happen to intern at the same company are **outside** the system.
- The database is already normalized for this in Stage 02 (`Organization`, `Placement`,
  `StudentProfile` etc. carry no university concept).

---

## 2. Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients
        A1["Student / Academic Supervisor / Coordinator / HOD<br/>(React PWA)"]
        A2["Company Supervisor<br/>(React Web or secure evaluation link)"]
        A3["Public verifier<br/>(support letter QR scan)"]
    end

    subgraph Edge
        B["Reverse Proxy / Web Server<br/>(HTTPS, static assets, rate limiting)"]
    end

    subgraph Backend
        C["Express API<br/>(/api/v1)"]
        C --> C1["Middleware<br/>(request-id, security, auth, authorization, validation)"]
        C --> C2["Controllers<br/>(thin)"]
        C2 --> C3["Services<br/>(business rules)"]
        C3 --> C4["Prisma ORM"]
        C4 --> D["MySQL"]
        E["External Providers<br/>Email | SMS | File Storage"]
        C3 -.-> E
    end

    A1 --> B --> C
    A2 --> B --> C
    A3 --> B --> C
```

---

## 3. Frontend Architecture

The frontend is a **React single-page application** (Vite build) organized by feature.

> **Stage 06:** The complete frontend architecture and UI/UX specification is documented in
> [docs/frontend/README.md](/docs/frontend/README.md) (feature-oriented structure, routes,
> components, state management, API integration, PWA/offline, role navigation, ADR-FE-01..12 in
> [docs/frontend-decisions.md](/docs/frontend-decisions.md)).

Current (Stage 01) structure that Stage 03 builds on:

```
client/src/
  main.jsx              React root (StrictMode)
  App.jsx               ErrorBoundary + RouterProvider
  index.css             Tailwind + base styles
  components/           Reusable UI (ErrorBoundary, layout/)
  layouts/              MainLayout (sidebar+header), AuthLayout
  pages/                DashboardPage, LoginPage, NotFoundPage
  routes/               createBrowserRouter definition
  services/             api.js — centralized Axios client
  stores/               uiStore.js — Zustand (sidebar state demo)
  hooks/  utils/        placeholders
```

### Target feature-oriented organization

As features are implemented, application code will be organized **by domain** under
`client/src/features/`, keeping cross-cutting code in the shared folders:

```
client/src/
  app/          App providers, error boundary, router
  assets/       Static assets
  components/   Shared/reusable components
  features/
    auth/            login/logout, session state
    students/        student profile, own placements
    organizations/   organization directory
    placements/      placement lifecycle
    logbook/         daily activities + weekly reports
    evaluations/     company/academic/defense evaluation views
    defense/         defense sessions
    documents/       uploads and support letters
    notifications/   notification center
    dashboard/       role dashboards
  layouts/      Page layouts
  pages/        Route-level screens
  routes/       Route tree + guards
  services/     Domain API modules (authApi, placementApi, ...)
  stores/       Zustand stores (by domain)
  hooks/  utils/  types/  lib/
```

Do **not** place all application code into one `components/` directory.

### State management (Zustand)

Zustand stores **client-side application state**:

- authenticated user and role information
- UI state (sidebar, filters)
- notification state
- offline synchronization state
- selected/cached application state

Rules:

- Keep stores organized by domain; never one giant global store.
- **Server state is not duplicated across independent components** — fetch through
  feature hooks/services and share via appropriate stores.

### Data flow (frontend)

```
React component
    ▼
Feature hook / store
    ▼
Axios service module
    ▼
REST API (/api/v1)
    ▼
Express backend
    ▼
JSON response
    ▼
Zustand / local state
    ▼
React UI
```

---

## 4. Backend Architecture

The backend is a **modular layered Express API** (ES Modules). Conceptual layers:

```
Routes
    ▼
Controllers        (thin — no business logic)
    ▼
Services           (business rules)
    ▼
Repositories / Prisma (data access)
    ▼
Prisma
    ▼
MySQL
```

Supporting layers: **middleware**, **validation**, **authentication**, **authorization**,
**error handling**, **logging**, **audit**.

Rules:

- Business logic lives in **services**, never directly in route handlers.
- Controllers are thin: parse request, validate, call service, format response.
- Database access is isolated behind the centralized Prisma accessor (`server/src/config/db.js`
  → `getPrisma()`), which returns a single shared `PrismaClient` instance.
- No raw SQL in business services unless documented (Prisma is the primary access layer).

### Current backend layout (Stage 01/02)

```
server/src/
  app.js               Express app: helmet, CORS, morgan, JSON, routes, error handling
  server.js            HTTP server + graceful shutdown
  config/
    env.js             Central env object (dotenv)
    corsOptions.js     Environment-based CORS
    db.js              getPrisma() singleton accessor
  controllers/         healthController.js (present); domain controllers in later stages
  middleware/          errorHandler.js, notFound.js
  routes/              index.js → /api → v1/index.js → /health
  services/            empty (business logic lives here later)
  validators/          empty (Zod schemas live here later)
  utils/               apiResponse.js, AppError.js, logger.js
```

---

## 5. Backend Module Boundaries

Backend functionality is organized by **business domain** (one area of responsibility each,
no giant controller/service):

| Module | Responsibility |
| ------ | -------------- |
| `auth` | Login, logout, refresh, password reset |
| `users` / `roles` | Account + role assignment |
| `departments` | Department catalog |
| `academic-years` / `semesters` | Academic calendar |
| `students` | Student profiles |
| `organizations` | Persistent organization records + contacts |
| `company-supervisors` | Company supervisor profiles |
| `academic-supervisors` | Academic supervisor profiles |
| `opportunities` | Published internship opportunities |
| `placement-requests` | Student-found organization requests |
| `placements` | Central placement lifecycle + status history |
| `supervisor-assignments` | Coordinator proposal + HOD approval |
| `logbook` | Daily activities |
| `weekly-reports` | Weekly progress |
| `attendance` | Attendance records |
| `documents` | Managed documents + file storage |
| `support-letters` | Support letter generation/verification foundation |
| `evaluations` | Templates, criteria, company/academic/defense evaluation |
| `defense` | Defense sessions, panel, scores |
| `final-results` | Final grade calculation + approval |
| `notifications` | Notification records + delivery abstraction |
| `audit` | Audit log writing |
| `dashboard` | Role dashboards |
| `analytics` | Derived statistics |

### Request flow (authenticated)

```
Client
  ▼
Express
  ▼
Request ID / logging middleware
  ▼
CORS / security middleware
  ▼
JWT authentication middleware
  ▼
Role/permission authorization
  ▼
Zod validation (body, query, params, headers)
  ▼
Controller
  ▼
Service
  ▼
Prisma
  ▼
MySQL
  ▼
Service → Controller → Standard response
  ▼
React client
```

### Public request example — QR verification

```
Browser
  ▼
Public verification endpoint (e.g. /api/v1/verify/... )
  ▼
Validation
  ▼
Verification service
  ▼
Database
  ▼
Verification result
```

A public verifier must **not** be required to hold an authenticated university account
merely to verify a valid public support-letter QR code.

---

## 6. Database Architecture

- Database: **MySQL** (via MariaDB in local development).
- ORM: **Prisma** (`prisma-client-js`, MySQL provider, `DATABASE_URL` from env).
- All 34 models, 17 enums, indexes, and relationships are implemented (Stage 02).
- UUID primary keys; `createdAt`/`updatedAt` timestamps; `isActive` for soft deactivation.
- **Historical records are never destructively deleted**; status history is append-only.
- Full reference: [docs/database.md](/docs/database.md), [docs/erd.md](/docs/erd.md).

Migration workflow is managed with Prisma Migrate. On the local MariaDB setup,
`prisma migrate deploy` is preferred for applying migrations (see database docs §7).

---

## 7. Authentication Architecture

Authentication uses **JWT** and belongs to a later stage. The Stage 03 architecture:

- Required authenticated accounts: Student, Academic Supervisor, Coordinator, HOD,
  and Registered Company Supervisor.
- JWT access token + refresh strategy (short-lived access token, longer-lived refresh token;
  both secrets come from env, never committed).
- **Password hashing** with a strong algorithm (bcrypt or Argon2) — never plaintext.
- Login, logout, token expiration, refresh, password reset, and account
  activation/deactivation flows are supported by the `User.isActive` flag and
  `passwordHash` only (Stage 02 schema already provides the foundation).
- Role-aware access via the many-to-many `User ↔ Role` model.

Security notes: passwords are never logged, tokens are not stored in business tables,
and JWT secrets are never stored in source.

---

## 8. Authorization Architecture

Authorization is **enforced server-side**. The frontend is never trusted for security —
route guards and hidden buttons are UX only.

### Company Supervisor

A company supervisor may access **only** students/placements they are authorized to
supervise. Conceptual chain:

```
Authenticated company supervisor
  ▼
Company supervisor profile
  ▼
Organization
  ▼
Authorized placement/student
  ▼
Requested resource
```

Organization/ownership checks happen server-side; knowing a student's ID is not sufficient.

### Academic Supervisor

Access limited to students/placements they are **assigned** to supervise
(`SupervisorAssignment`), subject to later institutional rules. Resource scope:

- student internship information
- logbook
- weekly reports
- supervision records
- academic evaluation
- relevant documents

### Coordinator / HOD

- **Coordinator** — operational manager: registration, organizations, placement requests,
  support letters, placement approval, supervisor proposals, monitoring, documents,
  reports, defense scheduling, notifications, operational analytics.
- **HOD** — departmental oversight: reviews/approves supervisor assignments, departmental
  monitoring, reviews/approves final results where policy requires, departmental analytics.
- HOD does **not** automatically inherit every Coordinator task; permissions are finalized
  in Stage 07.

### Student

A student may access **only their own** internship information:

- own profile, placement requests, placements
- own support letter, logbook, weekly reports, attendance
- own documents, own evaluation/result information where permitted

Students must never access another student's records.

---

## 9. File / Document Architecture

Documents are **managed resources**:

- The database stores **metadata only** (`Document`: fileName, filePath, mimeType, fileSize).
- Actual files live behind an abstracted **storage layer**.
- Business logic must not be tightly coupled to a single physical storage implementation.

```
DocumentService
    ▼
StorageProvider
    ├── Local storage (initial / development)
    └── Cloud/object storage (future)
```

### File security (upload implementation — later stage)

Upload validation must cover: file type, MIME type, extension, size, filename, and
authorization. Requirements:

- Files must not be executable.
- Uploaded filenames are never trusted — the system generates safe internal storage names.
- The application references files through controlled paths/identifiers; arbitrary
  filesystem paths are never exposed to users.
- Access to private documents is authorized server-side.

### PDF architecture

Official documents (support letters, official summaries, reports) are generated by an
isolated `PdfService`:

```
Business module  ──structured data──►  PdfService  ──►  PDF document
```

PDF-generation code stays out of controllers.

---

## 10. QR Architecture

Support letters carry a QR code using a **unique verification identifier**. The DB already
stores `SupportLetter.qrToken` (unique) and `letterNumber`.

Conceptual flow (implementation in a later stage):

```
Support Letter
  ▼
Unique verification identifier
  ▼
Signed / public verification URL
  ▼
QR Code (embedded in PDF/printed letter)
  ▼
Scanner
  ▼
Public verification endpoint
  ▼
Database verification
  ▼
Authenticity / status information
```

Constraints:

- The QR code must **not** expose sensitive student information.
- The public endpoint reveals only what is needed to verify authenticity.
- A public verifier needs no university account.

---

## 11. Notification Architecture

Notifications use an **abstraction** so delivery providers stay interchangeable:

```
NotificationService
    ├── InAppNotificationProvider
    ├── EmailProvider
    └── SmsProvider
```

- The `Notification` table (Stage 02) is the record base for in-app notifications.
- Provider availability is **configurable**; the system continues functioning when an
  optional external provider (email/SMS) is unavailable — failures are logged and the
  notification record is preserved.
- Provider-specific code (e.g. Nodemailer calls) is never placed directly in controllers;
  it is isolated behind services (`EmailService`, `SmsService`).

Future notifications: account invitation, password reset, placement update,
supervisor assignment, missing-document reminder, evaluation reminder, defense notification.

---

## 12. PWA / Offline Architecture

The **student logbook** will support unreliable internet. Expected architecture:

```
Student React PWA
  ▼
Local IndexedDB
  ▼
Offline log entry
  ▼
Sync queue
  ▼
(Internet available)
  ▼
API synchronization
  ▼
Server validation
  ▼
Database
```

Principles:

- The **server remains the source of truth**; offline data never bypasses server
  validation/authorization.
- The sync design covers: temporary offline creation, sync queue, retry, failure handling,
  duplicate prevention, sync status, and conflict handling.
- **Idempotency**: use stable client-generated identifiers (or an equivalent strategy) so
  a queued record that already exists on the server is not inserted twice.

Implementation of the complete offline system, PWA manifest, service worker, and
IndexedDB layer is deferred to the PWA/API stage.

---

## 13. Evaluation Architecture

Evaluations are **configurable** (the rubric is not frozen):

- `EvaluationTemplate` (COMPANY | ACADEMIC | DEFENSE) → `EvaluationCriterion`
  (maxScore, weight, displayOrder, isRequired) → `Evaluations` → `EvaluationScore`.
- Final grade calculation uses `GradeConfiguration` weights
  (companyWeight, academicWeight, defenseWeight, minimumPassScore, effective dates).
- The values **40% / 20% / 40%** are only a seed/possible default and must be confirmed
  by the university; they are never hard-coded.
- Exact rubric and defense rules need university confirmation.

### Company evaluation access

Two access mechanisms, same evaluation business logic:

```
CompanyEvaluationService
    ├── Registered Supervisor Access
    └── Secure External Token Access (time-limited, generated securely,
         scoped to intended evaluation, invalidated after submission)
```

Token policy details are finalized later.

---

## 14. Audit / Logging Architecture

### Audit log

- Important operations create `AuditLog` records: login/security events, placement
  approval/rejection, organization changes, supervisor assignment, document verification,
  evaluation submission, grade approval, status changes.
- Audit records are **append-oriented**; ordinary users cannot modify historical records.
- Record structure: user, action, entity type/id, old/new value (JSON), IP, user-agent.

### Application logging

`server/src/utils/logger.js` provides leveled logging (info/warn/error/debug).

- Levels distinguish info, warning, error, and security-related events.
- Never log: passwords, JWT secrets, full authentication tokens, or unnecessary sensitive
  personal information.
- Use request IDs / correlation IDs where practical.

### Observability

The architecture will later support monitoring of: API errors, response times, database
failures, notification failures, file upload failures, synchronization failures, and
authentication failures. A full monitoring platform is **not** built in Stage 03; the
documented logging/audit hooks are where observability will attach.

---

## 15. Security Architecture

- **HTTPS** in production (terminated by reverse proxy).
- **Password hashing** (bcrypt/Argon2), never plaintext.
- **JWT security** — short-lived access, refresh strategy, secrets via env only.
- **RBAC + permission checks** enforced server-side.
- **Input validation** (Zod) on the backend — authoritative, not frontend-only.
- **Secure file uploads** (type/size/name validation, non-executable, safe internal names).
- **Rate limiting** for login, password reset, token verification, public QR verification,
  and external evaluation links (exact values configured later, no aggressive limits).
- **Secure headers** (helmet) and explicit **CORS** (never `*` for authenticated APIs;
  dev origins configurable via env).
- **Audit logging** for accountability.
- No plaintext passwords, no sensitive data in QR codes/public URLs, no unrestricted file access.
- **Least privilege** principle throughout.

---

## 16. Deployment Architecture

### Development

```
Developer
  ▼
React dev server (vite, :5173)
  ▼
Node/Express dev server (:5000)
  ▼
Local MySQL/MariaDB (:3306)
  ▼
Prisma
```

The Stage 01 monorepo workspaces (`client` + `server`) and `npm run dev` remain functional.

### Production (conceptual)

```
User Browser
  ▼
HTTPS
  ▼
Reverse Proxy / Web Server
  ▼
React frontend (static build)  +  Node/Express API
  ▼
Prisma
  ▼
MySQL
```

External: email provider, SMS provider, file storage. **Exact hosting provider is not
decided at this stage.**

---

## 17. Data Flow and Module Boundaries Summary

- See [docs/data-flow.md](/docs/data-flow.md) for the 10 major end-to-end flows.
- See [docs/component-diagram.md](/docs/component-diagram.md) for runtime component view.
- Backend modules: see §5 above.
- Frontend features: see §3 above.

---

## Status Legend

- `CONFIRMED` — required behavior confirmed for the architecture.
- `CONFIGURABLE` — value/provider that must be configurable, never hard-coded.
- `NEEDS UNIVERSITY CONFIRMATION` — rule pending university decision (documented, not assumed).
- `LATER` / `deferred` — implementation happens in a later stage; Stage 03 only documents the design.