# Security Architecture & Threat Model: Multi-Tenant School ERP SaaS

## 1. Multi-Tenant Data Isolation Strategy

Data isolation is guaranteed at three non-bypassable layers:

1. **Subdomain Resolution:**
   - Every request is resolved to a `schoolId` based on the `Host` header (`<slug>.<ROOT_DOMAIN>`).
   - The resolved school is verified against database records.
2. **JWT Cryptographic Tenant Binding:**
   - Every user JWT includes `schoolId`.
   - On every request, `req.schoolId === req.user.schoolId` is validated. A valid token from School A is immediately rejected with `403 Forbidden` if sent to School B's subdomain.
3. **Mongoose Database Query Layer (`tenantPlugin`):**
   - Applies to every tenant collection.
   - Automatically injects `schoolId: req.schoolId` from `AsyncLocalStorage` into all `find`, `findOne`, `update`, `delete`, `count`, and `aggregate` calls.
   - **Fail-Closed:** If a query is attempted on a tenant model without an active tenant context, the plugin throws an exception rather than returning unscoped data.

---

## 2. School Razorpay Credentials Encryption (AES-256-GCM)

- School Razorpay Key Secrets and Webhook Secrets are encrypted at rest using authenticated **AES-256-GCM**.
- Key: 32-byte master key from `ENCRYPTION_KEY` in `.env`.
- Ciphertext format: `iv:authTag:encryptedData` (hex encoded).
- Decryption happens exclusively in-memory when communicating with Razorpay API.
- Secrets are **never** logged, never returned to the browser, and displayed masked in the UI (e.g. `rzp_live_****abcd`).

---

## 3. Authentication & Credential Security

- **Hashing Algorithm:** Argon2id with memory cost 64MB, 3 iterations, and 4 parallelism lanes.
- **Default Password Security:**
  - Auto-generated deterministically: `FIRSTNAME` + `DDMMYYYY`.
  - Only the Argon2 hash is stored in MongoDB.
  - Accounts with default passwords have `mustChangePassword = true` and `defaultPasswordExpiresAt = now + DEFAULT_PASSWORD_VALID_DAYS`.
  - Logging in with a default password returns a **Restricted Token** (scope `password-change-only`) that can only call `POST /auth/change-password` and `POST /auth/logout`.
- **Token Rotation & Invalidation:**
  - Access tokens expire in 15 minutes.
  - Refresh tokens are rotated upon each use; old tokens are deleted.
  - Replay of an old refresh token revokes all family sessions immediately.
  - `tokenVersion` on the User document increments upon password reset or administrative mark-out, immediately invalidating all outstanding tokens.

---

## 4. Injection & Client-Side Attacks Defense

- **NoSQL Injection:** Sanitized via `express-mongo-sanitize` stripping all `$` and `.` operators.
- **Parameter Pollution:** Sanitized via `hpp` middleware.
- **Header Hardening:** Configured via `helmet` (HSTS, Content Security Policy, Frameguard, X-XSS-Protection).
- **CSV / Excel Formula Injection:** All bulk import and export fields sanitize cells starting with `=`, `+`, `-`, or `@` by prepending a single quote `'`.
- **Rate Limiting:**
  - Global IP rate limiting: 100 requests per 15 minutes.
  - Auth rate limiting: 5 failed attempts per account locks the account for 15 minutes.
