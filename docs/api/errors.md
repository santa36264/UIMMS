# UIMMS API Errors

Stage 05 — API Specification & Contract Design.

## 1. Standard Error Response

All error responses use a consistent JSON envelope:

```json
{
  "success": false,
  "message": "Human-readable error summary",
  "errors": {
    "fieldName": ["specific problem"]
  }
}
```

- `message` — short, stable summary suitable for display or logging.
- `errors` — an object of per-field validation/conflict problems. Omitted or `null` when
  not a field-level error.
- Never include stack traces or raw database internals in responses. In development, the
  server log (not the response) may include internal detail.

## 2. Error Codes

The API returns a stable `code` string in addition to `message` to allow clients to branch
without parsing text:

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": { "email": ["Invalid email address"] }
}
```

Standard codes:

| Code | HTTP | Meaning |
| ---- | ---- | ------- |
| `VALIDATION_ERROR` | 422 | Zod validation failed |
| `BAD_REQUEST` | 400 | Malformed request / invalid query |
| `UNAUTHORIZED` | 401 | Not authenticated / bad or expired token |
| `FORBIDDEN` | 403 | Authenticated but not permitted for this resource/action |
| `NOT_FOUND` | 404 | Resource does not exist |
| `CONFLICT` | 409 | State/unique conflict (e.g. duplicate weekly report, wrong status transition) |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Unexpected server error |
| `UNPROCESSABLE` | 422 | Request valid syntax but rejected for business rules (e.g. score > maxScore) |

## 3. HTTP Status Code Policy

Consistent use across all modules:

| Status | Usage |
| ------ | ----- |
| `200 OK` | Successful read/update actions with a body |
| `201 Created` | Resource successfully created (e.g. POST /placements, POST /organizations) |
| `204 No Content` | Successful action with no body (e.g. DELETE, some POST actions) |
| `400 Bad Request` | Malformed syntax, invalid query parameter, missing required parameter |
| `401 Unauthorized` | Missing/invalid/expired authentication |
| `403 Forbidden` | Authenticated but not allowed (wrong role/ownership) |
| `404 Not Found` | Resource not found (never reveal resource existence via 403 vs 404 for public endpoints) |
| `409 Conflict` | Uniqueness / state conflict (duplicate weekly report, duplicate request, duplicate notification action) |
| `422 Unprocessable Entity` | Zod validation or business-rule rejection (e.g. score out of range) |
| `429 Too Many Requests` | Rate limit exceeded |
| `500 Internal Server Error` | Unexpected failure (generic message) |

Guidance:

- **Validation** (malformed fields) → `422` (Zod) — the most common response for bad input.
- **Wrong type / malformed JSON body** → `400`.
- **Business-rule rejection** that is valid input but not allowed by current state → `422`.
- **Duplicate unique key** (weekly report per placement+week, attendance per placement+date,
  evaluation criterion per evaluation) → `409 CONFLICT`.
- **Illegal status transition** (e.g. student sets APPROVED) → `403` if role, or `422/409`
  if the transition is not valid from current state.

## 4. Field-Level Validation Response

Zod errors map to the `errors` object keyed by path:

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": {
    "name": ["String must contain at least 1 character(s)"],
    "organizationType": ["Invalid enum value. Expected COMPANY | NGO | GOVERNMENT | OTHER"],
    "startDate": ["Invalid date"]
  }
}
```

Nested paths use dot notation (`companyAddress.city`).

## 5. Conflict / Duplicate Responses

Example — creating a duplicate weekly report:

```json
{
  "success": false,
  "code": "CONFLICT",
  "message": "A weekly report already exists for this placement and week",
  "errors": null
}
```

The database unique constraints (Stage 04) are the final integrity backstop; the API maps a
Prisma `P2002` to this controlled `409` response. Concrete endpoints: weekly reports
(`(placementId, weekNumber)`), attendance (`(placementId, attendanceDate)`), evaluation scores
(`(evaluationId, criterionId)`), support letters per placement, final report/results per
placement.

## 6. When Each Status Is Used (summary)

| Condition | Status |
| --------- | ------ |
| No/bad token | 401 |
| Right token, wrong role/ownership | 403 |
| Missing/invalid query param | 400 |
| Body fails Zod validation | 422 |
| Duplicate unique key | 409 |
| Illegal state transition | 422 |
| Resource missing | 404 |
| Rate limited | 429 |
| Unexpected | 500 |
