# Security — Business Rules

Stage 07 — Security, Authorization & Business Rules.

## 1. Enforcement model

Business rules are enforced **server-side** (authoritative), with frontend validation for UX only and
database constraints for additional integrity:

```
Frontend validation          UX only
      +
API validation (Zod)         API boundary
      +
Service business rules       authoritative business logic
      +
Database constraints         Prisma/MySQL integrity (unique, FK, enum)
```

## 2. Confirmed rules (from previous stages, Stage 07 §65)

- One university scope (no multi-university tenancy).
- Organizations are persistent across academic years; reappearing companies are never recreated.
- One company supervisor can supervise many UIMMS students; a company can host students from multiple
  departments.
- Students may have multiple **historical** placement requests; rejected requests remain historical
  and are never overwritten.
- Supervisor reassignment preserves historical assignments.
- Placement status transitions are controlled (state machine, immutable status history).
- Weekly reports unique by `placement + week`; attendance unique by `placement + date`.
- Evaluation criterion score must never exceed `criterion.maxScore` (service-layer bound because
  MySQL/MariaDB lacks database-level conditional validation).
- Final results belong to one placement.
- Company evaluation via registered supervisor access **or** secure token mode.
- Backend is authoritative for authorization.
- Offline operations require idempotency; server remains authoritative for offline data.
- Frontend validation is never sufficient security.

## 3. Controlled status transitions

Clients can never set arbitrary `status`. Every transition must (a) verify current state, (b) verify
actor authority, (c) verify business conditions, (d) update the placement in a Prisma transaction,
(e) create immutable status history, (f) audit the action. Invalid transitions → `409 CONFLICT`.
The exact lifecycle follows the actual Prisma/API enums and the Stage 05
[workflows.md](/docs/api/workflows.md).

## 4. Offline synchronization / idempotency

- Client-generated IDs / request identifiers let the server recognize retries.
- Re-submitting the same offline operation must **not** create duplicates; the server returns the
  existing successful result or a controlled idempotent response.
- The authenticated student must be authorized to create each synchronized record; client timestamps
  and ownership identifiers are never trusted blindly.

## 5. Transactions & concurrency

- Multi-step mutations use Prisma transactions (e.g., placement status transition = update placement +
  create status history + audit event atomically; evaluation submission = create/update evaluation +
  scores + audit atomically).
- Concurrent-risk operations are protected by unique database constraints, state checks,
  transactions, and idempotency (duplicate placement approval, duplicate evaluation submission,
  duplicate weekly report/attendance, simultaneous reassignment/final-result approval).

## 6. Configurable business rules — NEEDS UNIVERSITY CONFIRMATION

The following are **not** hard-coded; they remain configurable / pending confirmation (Stage 07 §64):

| Rule | Status |
| ---- | ------ |
| Exact internship duration per department | CONFIGURABLE / NEEDS UNIVERSITY CONFIRMATION |
| Final grading weights | CONFIGURABLE (never hard-code 40/20/40) |
| Final result approval authority | NEEDS UNIVERSITY CONFIRMATION |
| Required documents | CONFIGURABLE |
| Exact evaluation rubric | CONFIGURABLE |
| Defense rules | CONFIGURABLE |
| Supervisor workload limits | CONFIGURABLE (never hard-coded 3/4/5) |

The grade formula is computed **server-side from approved components** per the active configuration —
a client-submitted final grade is never trusted.

## 7. Reference

- `server/src/config/env.js` — `PASSWORD_POLICY`, `RATE_LIMIT`, `MAX_FILE_SIZE_BYTES` (configurable
  security controls).
- Stage 05 [workflows.md](/docs/api/workflows.md), [file-uploads.md](/docs/api/file-uploads.md).
- ADR-SEC-11, ADR-SEC-12.