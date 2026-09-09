# UIMMS API File Uploads

Stage 05 — API Specification & Contract Design.

The `Document` model stores metadata only (`fileName`, `filePath`, `mimeType`, `fileSize`);
binary files live outside MySQL behind an abstracted `StorageProvider`
(see [architecture.md §9](/docs/architecture.md)). This document defines the file-upload
contract and security rules. Actual upload endpoints and storage are implemented in a later stage.

## 1. Allowed MIME Types

Uploads are restricted to document/markdown types (no executable content):

| Category | MIME types |
| -------- | ---------- |
| PDF | `application/pdf` |
| Images | `image/jpeg`, `image/png` |
| Word | `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| Text | `text/plain`, `text/markdown` |

Files are validated by **both** declared MIME type and, where possible, magic-byte/extension
consistency. Anything else → `422 VALIDATION_ERROR`.

## 2. Max File Size

- **Maximum:** `10 MB` (configurable via env, not hard-coded in business logic).
- When exceeded → `413 Payload Too Large` (`"File too large"`).

## 3. Allowed Document Types

Only `DocumentType` enum values are accepted (`server/prisma/schema.prisma`):

`SUPPORT_LETTER`, `ACCEPTANCE_LETTER`, `HOST_AGREEMENT`, `LOGBOOK`, `FINAL_REPORT`,
`COMPANY_EVALUATION`, `CLEARANCE_FORM`, `OTHER`.

No random/unsupported document types are invented. The exact list of documents used by the
university in practice remains `NEEDS UNIVERSITY CONFIRMATION`.

## 4. Safe File Naming

- **Never trust the client-provided filename.**
- The system generates a safe internal storage name (random UUID + sanitized extension),
  e.g. `<uuid>.<ext>`.
- `fileName` (display name) may store the original filename for display only; `filePath`
  always uses the generated safe name.
- Storage paths are non-predictable and not directly addressable by a predictable public URL.

## 5. Storage Strategy

- `StorageProvider` interface: local disk now; cloud/object storage later
  (see [architecture.md §9](/docs/architecture.md), [ADR-ARCH-12](/docs/architecture-decisions.md)).
- The DB stores metadata + the controlled `filePath`.
- Business logic references files through the document record, never arbitrary filesystem
  paths supplied by the client.

## 6. Authorization

- Upload: the caller must be permitted to attach a document to the given placement
  (see [authorization.md](/docs/api/authorization.md)) — e.g. a student can upload their own
  placement documents; a coordinator can upload verification documents.
- Download: **server-side authorization** for the placement/document before streaming bytes.
  Public support-letter verification does not expose file bytes.

## 7. Security / Malware Considerations

- Uploaded files must not be executable; only the MIME allowlist is stored/served.
- Reject files whose served content-type / extension implies code execution
  (e.g. `.exe`, `.bat`, `.sh`, `.js`, `.html`) regardless of claimed MIME.
- Do not store uploaded files using predictable public paths; never serve user files
  directly from a public static route with the user's own name.
- Rate-limit upload endpoints.

## 8. Download Authorization

- `GET /api/v1/documents/:id` (and `/placements/:id/documents`) require authorization for
  the placement; private documents are never public.
- The response streams the file with a safe `Content-Disposition` and the stored MIME type.

This document defines the contract and security rules. Upload/storage/download
implementation is a later stage.
