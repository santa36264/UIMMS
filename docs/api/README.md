# UIMMS API Specification

Stage 05 — API Specification & Contract Design.

All business APIs live under `/api/v1`. The existing health endpoint (`GET /api/v1/health`)
from Stage 01 remains untouched.

## API Documentation

| Document | Purpose |
| -------- | ------- |
| [Endpoints](/docs/api/endpoints.md) | Full endpoint catalog with method, path, auth, parameters, request/response |
| [Authentication](/docs/api/authentication.md) | JWT login, refresh, logout, token structure |
| [Authorization](/docs/api/authorization.md) | Role-based access control and data scope per role |
| [Errors](/docs/api/errors.md) | Error codes, HTTP status codes, error response format |
| [Pagination](/docs/api/pagination.md) | Pagination, filtering, sorting conventions |
| [File Uploads](/docs/api/file-uploads.md) | Upload security, allowed types, size limits, storage |
| [Workflows](/docs/api/workflows.md) | Placement request, placement status, assignment, evaluation, grade approval workflows |
| [API Decisions](/docs/api-decisions.md) | ADR-API-01..10 architectural decisions |

## Principles

- RESTful resource naming, JSON responses.
- Versioned under `/api/v1` (e.g. `/api/v1/organizations`, `/api/v1/placements`).
- Consistent response envelope (see [Pagination](/docs/api/pagination.md)).
- Zod validates all input before database operations.
- JWT authenticates all endpoints except those explicitly marked `PUBLIC`.
- Authorization enforced server-side — the frontend is never trusted for security.
- No passwords, password hashes, or sensitive authentication data in responses.
- Historical records are never destroyed by API operations.
- Multi-step critical operations use database transactions.

## Backend Module Structure

The API implementation follows the architecture from [docs/architecture.md](/docs/architecture.md).

```
server/src/
  app.js                     Express application setup
  server.js                  HTTP server + graceful shutdown
  config/
    env.js                   Environment variables
    corsOptions.js           CORS configuration
    db.js                    Prisma singleton (getPrisma())
  routes/
    index.js                 Root router → /api
    v1/
      index.js               /api/v1 router, mounts all domain routes
      auth.js                POST /auth/login, /auth/refresh, /auth/logout, GET /auth/me
      users.js               GET /users/me, PATCH /users/me
      departments.js         /departments
      academic-years.js      /academic-years
      semesters.js           /semesters
      organizations.js       /organizations + /organizations/:id/contacts
      company-supervisors.js /company-supervisors
      opportunities.js       /opportunities
      placement-requests.js  /placement-requests
      placements.js          /placements + /placements/:id/status, /status-history, ...
      supervisor-assignments.js /supervisor-assignments
      activities.js          /placements/:id/activities, /activities/sync
      weekly-reports.js      /placements/:id/weekly-reports
      attendance.js          /placements/:id/attendance
      visits.js              /placements/:id/visits
      documents.js           /placements/:id/documents
      evaluations.js         /placements/:id/company-evaluation, /academic-evaluation
      defense.js             /defense-sessions
      final-results.js       /placements/:id/final-result
      grade-config.js        /grade-configurations
      notifications.js       /notifications
      audit.js               /audit-logs
      dashboard.js           /dashboard/*
      analytics.js           /analytics/*
      public.js              /public/support-letters/:verificationCode
  controllers/               Thin: parse request → call service → format response
  services/                  Business rules
  validators/                Zod schemas (one per domain module)
  middleware/                 auth, authorization, validation, errorHandler, notFound
  utils/                     apiResponse.js, AppError.js, logger.js
```

## Source of Truth

All API endpoint specifications reference the actual Prisma schema
(`server/prisma/schema.prisma`) and the validated database documentation
(`docs/database.md`, `docs/erd.md`). No API resources reference nonexistent models.

## Status Convention

- `CONFIRMED` — behavior required by existing requirements.
- `CONFIGURABLE` — value that must be configurable in production.
- `NEEDS UNIVERSITY CONFIRMATION` — institutional rule pending confirmation; the API
  references configuration or marks the behavior as pending.
- `LATER` — implementation deferred to a later stage; Stage 05 only specifies the contract.
