# UIMMS API Pagination, Filtering & Sorting

Stage 05 — API Specification & Contract Design.

## 1. Standard Response Envelope

**Single resource:**

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

**Collection (paginated):**

```json
{
  "success": true,
  "message": "Records retrieved successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

- `meta.total` — total matching records (before pagination).
- `meta.totalPages` — ceiling of `total / limit`.
- `meta.page`, `meta.limit` — echo of the requested/effective values.

**Create/update of a single resource** uses the single-resource envelope with
`201`/`200` and the created/updated object in `data`.

## 2. Pagination

Every collection endpoint supports:

| Query param | Default | Max | Description |
| ----------- | ------- | --- | ----------- |
| `page` | `1` | — | 1-based page number (>= 1) |
| `limit` | `20` | `100` | Number of records per page. Values > 100 are clamped to 100. |

There is **no unlimited** collection response. All list endpoints are paginated.

Validation (Zod):

```ts
page: z.coerce.number().int().min(1).default(1)
limit: z.coerce.number().int().min(1).max(100).default(20)
```

## 3. Filtering

Standard filter query parameters. Only the filters that make sense for each resource are
supported (see the endpoint catalog); unsupported filters are rejected.

| Param | Applies to (examples) |
| ----- | --------------------- |
| `search` | names / titles (organizations, departments, opportunities, users) |
| `status` | placements, placement-requests, documents, evaluations, opportunities, defense-sessions, final-reports, final-results |
| `departmentId` | placements, opportunities, academic supervisors, students, defense-sessions |
| `academicYearId` | placements, placement-requests, defense-sessions, supervisor assignments |
| `semesterId` | placements |
| `organizationId` | placements, opportunities, placement-requests, company supervisors, contacts |
| `companySupervisorId` | placements |
| `academicSupervisorId` | assessments, supervisor-assignments |
| `studentId` | placements, requests, activities, attendance |
| `type` | organizations (OrganizationType), evaluations (EvaluationType) |
| `dateFrom` / `dateTo` | placements (period), activities, attendance, visits |
| `userId` | audit-logs, notifications |

References to IDs (e.g. `organizationId`) are validated as UUIDs. `search` is limited to a
maximum length and is matched case-insensitively via Prisma `contains` (parameterized — no
SQL injection).

**Role scoping:** For non-admin roles, filters combine with the mandatory ownership/scope
conditions from [authorization.md](/docs/api/authorization.md). A STUDENT requesting
`studentId=<another student>` cannot see other students — the filter is overridden by the
own-record scope (not silently applied).

## 4. Sorting

Sorting uses an **allowlist** per endpoint. User-supplied sort fields are never inserted
directly into SQL.

| Param | Default | Description |
| ----- | ------- | ----------- |
| `sortBy` | per-endpoint (usually `createdAt`) | One of the endpoint's allowed sort fields |
| `sortOrder` | `desc` | `asc` or `desc` |

Example:

```
GET /api/v1/organizations?sortBy=name&sortOrder=asc
```

Valid `sortBy` values (examples across endpoints):

- organizations: `name`, `createdAt`
- placements: `startDate`, `expectedEndDate`, `createdAt`, `status`
- activities: `activityDate`, `createdAt`
- attendance: `attendanceDate`
- weekly reports: `weekNumber`
- companies/supervisors: `createdAt`
- departments/academic-years: `name`, `createdAt`
- audit-logs: `createdAt`

Any other `sortBy` value returns `422 VALIDATION_ERROR`.

## 5. Example Requests

Organizations with search + filter + pagination + sort:

```
GET /api/v1/organizations?search=abd&city=Ankara&type=COMPANY&page=1&limit=20&sortBy=name&sortOrder=asc
```

Placements for the current student, paginated:

```
GET /api/v1/placements?page=1&limit=20&sortBy=startDate&sortOrder=desc
```

## 6. Implementation Notes

- All filters and sort mapping are resolved before the Prisma query.
- Pagination and filters are validated at the middleware/validator layer before reaching
  the controller.
- `meta` reflects the effective `page`/`limit` (after clamping).
