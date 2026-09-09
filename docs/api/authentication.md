# UIMMS API Authentication

Stage 05 — API Specification & Contract Design.

## 1. Authentication Scheme

UIMMS uses **JWT** for authentication. Authentication implementation is deferred to a later
stage; this document defines the contract.

Two-token strategy:

- **Access token**: short-lived (e.g. 15 minutes). Sent with every authenticated request in
  the `Authorization: Bearer <token>` header.
- **Refresh token**: longer-lived (e.g. 7 days), used to obtain new access tokens without
  re-entering credentials.

> **Design decision (ADR-API-03):** A refresh-token strategy is documented here because the
> overall architecture (§8 of Stage 05) calls for token expiration/refresh. The final token
> storage/resolution (stateless vs. server-side refresh-token store) is left as a later-stage
> implementation decision. If a storage-backed refresh-token table is needed later, it is a
> schema addition — no business table is repurposed for it. This is intentionally NOT a
> silent invention of a fixed secret-storage mechanism.

Both JWT secrets come from environment variables (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`),
never from source. No sensitive authentication data is ever exposed through the API.

## 2. Endpoints

### POST /api/v1/auth/login

- **Authorization:** PUBLIC
- **Purpose:** Authenticate a user and return tokens.
- **Request body (Zod-validated):**
  ```json
  {
    "email": "student@university.edu",
    "password": "plaintext-password"
  }
  ```
- **Behavior:**
  - Look up `User` by `email`.
  - Verify `User.isActive === true` (inactive users cannot log in; their records remain).
  - Compare hashed password (bcrypt/Argon2) against stored `passwordHash`.
  - On success, sign access + refresh tokens.
- **Success response (200):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "accessToken": "<jwt>",
      "refreshToken": "<jwt>",
      "tokenType": "Bearer",
      "expiresIn": 900,
      "user": {
        "id": "<uuid>",
        "firstName": "Ali",
        "lastName": "Yilmaz",
        "email": "student@university.edu",
        "roles": ["STUDENT"]
      }
    }
  }
  ```
- **Never** include `passwordHash` or any other credential in the response.
- **Authentication failure (401):** generic message `"Invalid email or password"` — does not
  reveal whether the email or the password was wrong.

### POST /api/v1/auth/refresh

- **Authorization:** PUBLIC (but requires a valid refresh token).
- **Purpose:** Exchange a valid refresh token for a new access token.
- **Request body:**
  ```json
  { "refreshToken": "<jwt>" }
  ```
- **Behavior:** validate refresh token, verify user exists and `isActive`, issue new access
  token. Optionally rotate the refresh token.
- **Success (200):** `data: { accessToken, refreshToken?, tokenType, expiresIn }`.
- **Failure (401):** `"Refresh token invalid or expired"`.

### POST /api/v1/auth/logout

- **Authorization:** AUTHENTICATED.
- **Purpose:** Invalidate the current session/token.
- **Behavior (contract):** With a stateless JWT there is no server revoke unless supported by
  the later refresh-token store; the client discards tokens. If a server-side revocation
  strategy is adopted later, logout records the revocation. Logout may write an audit log.
- **Success (204 No Content)** or `200 {"success":true,"message":"Logged out"}`.

### GET /api/v1/auth/me

- **Authorization:** AUTHENTICATED.
- **Purpose:** Return the current authenticated user's identity and roles.
- **Success (200):** `data: { id, firstName, lastName, email, roles, isActive }`.
- **Duplicate consideration:** `/api/v1/users/me` (§ section users) returns profile details.
  `/auth/me` returns identity + roles only. Both derive from the same authenticated subject.

## 3. Token Content

Access token payload (JWT claims):

```json
{
  "sub": "<user id>",
  "email": "<email>",
  "roles": ["STUDENT"],
  "iat": 1690000000,
  "exp": 1690000900
}
```

Roles are included for convenience but **authorization always re-checks roles/ownership
server-side** from the database where data scope requires it (see [authorization.md](/docs/api/authorization.md)).

## 4. Authentication Failure / Token Expiration

| Scenario | HTTP | Error |
| -------- | ---- | ----- |
| No / malformed `Authorization` header | 401 | `"Authentication required"` |
| Invalid or tampered token | 401 | `"Invalid token"` |
| Expired access token | 401 | `"Token expired"` |
| Inactive account | 401 | `"Account is not active"` |
| Wrong credentials at login | 401 | `"Invalid email or password"` |

The client detects a 401 and triggers `/auth/refresh` once, then retries the original request.

## 5. Logout Behavior

- Client discards its access and refresh tokens.
- Subsequent requests with the discarded access token fail with 401 until expiry.
- If the later refresh-token store/revocation list exists, logout revokes the refresh token.

## 6. Security Notes

- Passwords are hashed (bcrypt/Argon2) — never stored or returned in plaintext.
- JWT secrets via environment variables only.
- Login and refresh endpoints are rate-limited (§ sec:login rate limit in [errors.md](/docs/api/errors.md)).
- Never log tokens, passwords, or `passwordHash`.

This document defines the contract. Full implementation (hashing, signing, refresh store,
revocation) is a later stage.
