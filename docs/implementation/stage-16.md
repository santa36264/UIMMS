# Stage 16 - Notifications & Communication

## 1. Objective

IMPLEMENTED. Build the UIMMS backend/API notification and communication system on top of the existing Prisma schema, existing workflow modules (Stages 08-15), the existing authorization/security architecture, and the existing `Notification` model. Notifications are generated server-side from authoritative workflow events; recipients are derived from database relationships, never from client input. No frontend, no dashboards, no email/SMS platform, no deployment, no Stage 17.

## 2. Existing Notification model inspected

IMPLEMENTED (reused, unmodified). `server/prisma/schema.prisma`, model `Notification` (`@@map("notifications")`):

- Primary key: `id String @id @default(uuid())`
- Recipient: `userId String` → `user User @relation(fields: [userId], references: [id], onDelete: Cascade)`
- Content: `type VarChar(50)`, `title VarChar(200)`, `message Text`
- State: `isRead Boolean @default(false)`, `readAt DateTime?`
- Timestamps: `createdAt DateTime @default(now())`
- Indexes: `@@index([userId])`
- Related-entity fields: NONE (no `relatedEntityType`/`relatedEntityId`/`entityId` column)
- Unique constraints: NONE

Conclusion: no schema change is required. Related-resource links are NOT stored on rows (see Known limitations); there is nothing to migrate, and Prisma schema is byte-identical to Stage 15.

## 3. Notification service

IMPLEMENTED. `server/src/services/notificationService.js` - a single centralized module (no duplicated creation logic in controllers):

- `createNotifications(rows)` - batch `prisma.notification.createMany`; collapses duplicate user IDs within a batch (one row per user); never throws (failure is logged and the workflow is untouched, mirroring `writeAuditLog` semantics).
- `safeNotifier(fn)` - wraps every event notifier so an unexpected error is logged (`Notification notifier failed`) without breaking the underlying workflow.
- `createNotifications`-level helpers and per-event notifiers - one named notifier per event (`notifyPlacementRequestSubmitted`, ..., `notifyFinalResultCalculated`).
- User-facing operations: `listNotifications(user, query)`, `getNotification(id, user)`, `markAsRead(id, user, req)`, `markAllAsRead(user, req)`.

Architecture (matches the project convention):

```
Route → Controller → Zod validation → Notification Service → Prisma
```

Notifiers are called by the existing workflow services after their business transition + audit commit (post-commit, failure-tolerant).

## 4. Notification types

IMPLEMENTED. Notification types are strings (existing `type VarChar(50)`); all values fit. Only events that exist in Stages 08-15 are represented:

`PLACEMENT_REQUEST_SUBMITTED`, `PLACEMENT_REQUEST_APPROVED`, `PLACEMENT_REQUEST_REJECTED`, `SUPPORT_LETTER_GENERATED`, `ACCEPTANCE_SUBMITTED`, `ACCEPTANCE_VERIFIED`, `ACCEPTANCE_REJECTED`, `PLACEMENT_ACTIVATED`, `SUPERVISOR_ASSIGNMENT_PROPOSED`, `SUPERVISOR_ASSIGNMENT_APPROVED`, `SUPERVISOR_ASSIGNMENT_REJECTED`, `SUPERVISOR_ASSIGNMENT_ADJUSTED`, `WEEKLY_REPORT_SUBMITTED`, `WEEKLY_REPORT_RETURNED`, `WEEKLY_REPORT_APPROVED`, `EVALUATION_SUBMITTED`, `EVALUATION_PUBLISHED`, `DEFENSE_SCHEDULED`, `DEFENSE_UPDATED`, `DEFENSE_COMPLETED`, `DEFENSE_CANCELLED`, `DEFENSE_PANEL_MEMBER_ADDED`, `FINAL_RESULT_CALCULATED`.

No types are created for events that do not exist. `EVALUATION_REVIEWED` exists as a workflow state but is intentionally NOT a notification event (intermediate, coordinator-internal). No unresolved-policy notifications are invented.

## 5. Event → recipient matrix

IMPLEMENTED. Recipients are always derived from database relationships of the authoritative workflow records. "Active" users/profiles only.

| Event | Recipients |
| --- | --- |
| Placement request submitted | All active coordinators |
| Placement request approved | Student |
| Placement request rejected | Student (rejection reason embedded in message) |
| Support letter generated | Student |
| Acceptance submitted (incl. resubmission) | All active coordinators |
| Acceptance verified | Student |
| Acceptance rejected | Student (reason embedded) |
| Placement activated | Student, all company supervisors of the placement organization, all approved academic supervisors of the placement |
| Supervisor proposal created / reassigned | HODs of the placement department |
| Supervisor assignment approved | Student + the academic supervisor |
| Supervisor assignment rejected | The proposing coordinator |
| Supervisor assignment adjusted | Student + the (new) academic supervisor |
| Weekly report submitted | Company supervisors of the placement organization |
| Weekly report returned | Student (reason embedded) |
| Weekly report approved | Student |
| Evaluation submitted | All active coordinators (the reviewers) |
| Evaluation published | Student |
| Defense scheduled | HODs of the session department |
| Defense updated | Panel members of the session |
| Defense panel member added | The added panel member |
| Defense completed | Students with a recorded score in the session |
| Defense cancelled | Panel members + students with a recorded score in the session |
| Final result calculated | Student (first calculation only) |

Deviations from the §6 example list, each a deliberate reading of the actual workflow (the spec: "These examples are NOT automatically policy"):

- Defense scheduled notifies department HODs, not students - at scheduling time no placements/students are yet attached to the session, so "affected students" cannot be resolved; HOD is the acting/actionable recipient.
- Acceptance verified notifies the student only - the company supervisor is already covered at activation; no unresolved policy justifies more.
- Weekly report approved notifies the student only - the academic supervisor has no acting role on company reports.
- Evaluation submitted notifies the coordinators (the reviewing role), evaluation published notifies the student (preexisting student visibility of published evaluations).

NO unauthorized recipients: students never receive coordinator/HOD/panel-only events, HODs never receive student/coordinator-only events, and one HOD never receives another department's department-scoped events.

## 6. API endpoints

IMPLEMENTED. `server/src/routes/v1/notificationRoutes.js`, mounted at `/api/v1/notifications` in `routes/v1/index.js`. All routes are `authenticateRequest`-gated (401 without a token). The API is plain REST (no WebSockets/push) so a later PWA/frontend can integrate normally.

| Method | Path | Purpose | Authorization |
| --- | --- | --- | --- |
| GET | `/notifications` | List own notifications (filters `isRead`, `type`; `page`/`limit`; sorted newest-first; pagination meta in `meta`) | Any authenticated user, own-scoped |
| GET | `/notifications/:id` | Get one own notification | Any authenticated user, own-scoped; 404 if not own |
| PATCH | `/notifications/:id/read` | Mark one own notification read (idempotent; strict empty body) | Any authenticated user, own-scoped; 404 if not own |
| PATCH | `/notifications/read-all` | Mark all own notifications read (strict empty body) | Any authenticated user |

Notes:

- The spec documented read actions as POST ("potential endpoints"); the project-wide REST convention for state changes is PATCH (attendance, supervisor-assignment entries, defense update, etc.), and `docs/api/endpoints.md` lists PATCH. PATCH is used and is documented so.
- `GET /notifications/:id` is the spec's potential endpoint and is a strict superset of `endpoints.md`.
- `read-all` is registered before any `/:id` route so it can never be captured as a parameterized id (verified: `GET /notifications/read-all` → 422 uuid validation).
- There is NO `POST /notifications` endpoint - clients cannot create notifications (404 for any such request, verified).
- Response shape: standard `{ success, message, data, meta }`. List `data` = items array, `meta` = pagination metadata. Item fields exposed: `id`, `userId` (own), `type`, `title`, `message`, `isRead`, `readAt`, `createdAt`. No internal DB fields are leaked.

Validation (Zod only): `notificationIdParamsSchema` (uuid), `listNotificationsQuerySchema` (`isRead` enum `true|false`, `type` ≤ 50 chars, page/limit bounded ≤ 100), `emptyBodySchema` (strict `{}`). Unknown/mass-assignment fields on read actions → 422. No Joi.

## 7. Authorization

IMPLEMENTED. Ownership is ALWAYS derived from the authenticated token (`userId: user.id` in every query). The client can never choose a recipient, type, or owner.

- Student: sees only own notifications.
- Company Supervisor: sees only notifications addressed to that supervisor (their org's events), none of the student/coordinator events.
- Academic Supervisor: sees only notifications addressed to that supervisor (own assignment/panel events).
- Coordinator: sees only coordinator-addressed events; never student- or HOD-only events.
- HOD: sees only notifications addressed to that HOD; department isolation preserved exactly (a deptA HOD never receives a deptB session/proposal event).
- A notification never grants permission: opening the referenced resource still goes through the normal resource authorization checks.

## 8. IDOR protection

IMPLEMENTED, tested:

- `GET /notifications/:id` and `PATCH /notifications/:id/read` filter on `id AND userId`; another user's notification → 404 (no existence leak).
- Non-existent uuid → 404; malformed id → 422.
- Cross-user: Student A reading/marking Student B's notification → 404.
- Cross-department: a deptA session/proposal notification is only ever created for deptA HODs; deptB HOD never receives it (verified at creation and listing).
- Coordinator/student/company-supervisor scopes never overlap (verified by type-based negative checks).
- Mass assignment: `PATCH /:id/read` with `{ userId }`, `{ type }`, `{ isRead }` bodies → 422 (strict empty body); the client cannot change owner, recipient, type, or read state.

## 9. Read/unread behavior

IMPLEMENTED:

- `GET /notifications?isRead=false|true` filters.
- `PATCH /notifications/:id/read` sets `isRead=true`, `readAt=new Date()`. Idempotent - repeated mark on an already-read row returns 200 with content unchanged (title/message never rewritten).
- `PATCH /notifications/read-all` bulk-marks all own unread (returns `{ updated }` count); subsequent events appear unread again.
- A user can never mark another user's notification read (404).

## 10. Duplicate prevention

IMPLEMENTED (workflow-layer, since the model has no unique constraint):

- Notifiers run only after a state transition actually succeeds.
- Rejected/idempotent retries in the workflow services never reach the notifier (invalid transitions throw before the notifier runs).
- Verified by tests: repeated approve of an already-approved placement request → 409 with no new `PLACEMENT_REQUEST_APPROVED`; re-submit of an APPROVED weekly report → rejected with no new `WEEKLY_REPORT_APPROVED`; second final-result calculation → no new `FINAL_RESULT_CALCULATED`.
- A batch-level dedup collapses the same user appearing twice within one event emission.

## 11. Transaction behavior

IMPLEMENTED. Notifications are created AFTER the business transaction and its audit commit, wrapped in `safeNotifier`. A failed notification never rolls back or corrupts the workflow (a failed notifier is logged and the workflow stays committed). There is no partial-commit risk and no case where a failed transition can produce a notification.

## 12. Audit behavior

IMPLEMENTED (minimal, as the spec permits treating notifications as low-risk informational data):

- `NOTIFICATION_READ` - recorded with `entityId` = notification id when a user marks one read.
- `NOTIFICATION_READ_ALL` - recorded on bulk mark-all.
- No `NOTIFICATION_CREATED` audit: workflow events already have their existing audit actions; notification creation is driven by those audited transitions and this stage does not replace or duplicate workflow auditing.

## 13. Email / external communication status

NOT IMPLEMENTED by design. The repository contains no Nodemailer/SMTP/queue/worker infrastructure (verified by search during implementation). Per spec §18, this stage implements reliable in-app notifications first and does not build an external email platform or claim delivery that does not exist.

## 14. Schema changes

NONE. The existing `Notification` model is sufficient. No migration was created; the Prisma schema is unchanged (validated with `prisma validate`, client regenerated with `prisma generate`). No redesign of unrelated models.

## 15. Tests

IMPLEMENTED. `server/tests/stage16-smoke.mjs` - a real-API suite against `http://localhost:5000/api/v1` (same harness as Stages 10-15) that seeds users/roles/org/profiles/placements directly and drives real workflows via HTTP.

Coverage (74 assertions):

- Setup (4): templates, placements A (deptA) + B (deptB) ACTIVE.
- Workflow → creation + recipient correctness (10): placement request submitted(coordinator)/approved(student); support letter(student); acceptance submitted(coordinator)/verified(student); placement activated(student + company supervisor); negative recipient checks (company supervisor never gets student-only events; HOD never gets student/coordinator-only events).
- Rejection flows (4): coordinator submission event count; rejected request notifies student with the rejection reason embedded.
- Supervisor assignment + HOD isolation (9): proposal → dept HOD only (cross-dept negative); approved → student + supervisor; rejected → coordinator; adjusted → student + new (dept-matched) supervisor.
- Weekly reports (3): submitted→company supervisor; approved/returned → student.
- Evaluations (4): submitted → coordinator (both company + academic); published → student; negative (company supervisor not notified of publish).
- Defense (9): scheduled → dept HOD only (cross-dept negative, count-unchanged check); panel member added → member; updated → panel members (PATCH); completed/cancelled → scored student + cancelled → panel; student never notified of scheduling/update.
- Final result (4): calculated → student once; recalculation does not duplicate; coordinator/company supervisor never notified.
- Notifications API (19): 401 unauthenticated (list/read/mark/read-all); pagination `{items,meta}` honored; `isRead` filter; `type` filter; get own → 200; get another user's → 404; non-existent → 404; malformed → 422; mark read → read state sets; idempotent re-mark (content unchanged); mark other user's → 404; mass-assignment bodies → 422 (userId/type/isRead); read-all clears unread; new event → exactly one new unread; POST /notifications → 404; `/read-all` not captured by `/:id` (GET → 422).
- Duplication guard (4): 409/422 failed retries produce no new notifications.
- Audit (3): `NOTIFICATION_READ` row with matching entityId; `NOTIFICATION_READ_ALL` row; DB read-state consistent with API.
- Message hygiene (1): no 64-hex token/secret patterns in any message body.

## 16. Regression tests

All suites re-run against the restarted server (relaxed rate-limit env for the test session):

- Stage 10: 66/66
- Stage 11: 81/81
- Stage 11 HOD security: 61/61
- Stage 12: 118/118
- Stage 13: 112/112
- Stage 14: 105/105
- Stage 15: 79/79
- Stage 16: 74/74

No historical suite regressed; no security test was weakened.

## 17. Known limitations

- IMPLEMENTED-FOR-IN-APP only: email/SMS delivery not implemented (no infra exists; documented as future).
- CONFIGURABLE/LIMITED: the `Notification` model has NO related-entity columns, so `relatedEntityType`/`relatedEntityId` are not stored on rows. Notifications carry the event type and human-readable message only; resolving the referenced record via the message text is the only link. Adding rich links would require a schema change (deliberately avoided per spec §14/§26).
- LIMITED: date-range filtering is not implemented; the existing filter set (`isRead`, `type`) plus pagination follows the project's list conventions and the spec's "do not introduce unnecessarily complicated filtering".
- LIMITED: no delete/archive endpoint - the model/policy has no retention/archive requirement (spec §20: do not invent one). Historical notifications remain available.
- LIMITED: a notifier that fails silently keeps the workflow correct but the user does not get that event; no outbox/retry exists (no queue infra). This is the documented failure-tolerant posture.

## 18. Future communication channels

FUTURE / NOT IMPLEMENTED:

- Email/SMS delivery (would require an email provider or queue/worker infra; per spec §18 do not build in this stage).
- Read receipts / delivery-time metrics.
- Related-entity links on notification rows (requires schema change + migration).
- Push/WebSocket realtime delivery (Stage 06 PWA integration is backend-compatible via the plain REST API and is intended for a later frontend stage).

## Files changed (Stage 16)

- `server/src/services/notificationService.js` (new) - types, batch creation, safeNotifier, recipient helpers, 23 event notifiers, user-facing read/list operations.
- `server/src/validators/notificationValidators.js` (new) - param/query/empty-body Zod schemas.
- `server/src/controllers/notificationController.js` (new) - list / getById / markAsRead / markAllRead.
- `server/src/routes/v1/notificationRoutes.js` (new) - the four notification routes (mounted in `routes/v1/index.js`).
- `server/src/services/auditService.js` - added `NOTIFICATION_READ`, `NOTIFICATION_READ_ALL` audit actions.
- `server/src/services/placementRequestService.js`, `supportLetterService.js`, `acceptanceService.js`, `supervisorAssignmentService.js`, `weeklyReportService.js`, `evaluationService.js`, `defenseService.js`, `finalResultService.js` - wired notifier calls after their transitions.
- `server/tests/stage16-smoke.mjs` (new) - 74-assertion suite.
- `docs/implementation/stage-16.md` (this document).