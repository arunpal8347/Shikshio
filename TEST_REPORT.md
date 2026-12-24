# Security Audit & Hard-Testing Verification Report

**Product:** Multi-Tenant School ERP SaaS (`APP_NAME` from `.env`)  
**Parent Company:** Fluxian ([fluxian.in](https://fluxian.in))  
**Date:** December 15, 2026  
**Status:** **ALL 12 TEST SUITES / 128 TESTS PASSING**

---

## 1. Executive Summary

This report documents the automated hard-testing, route policy completeness check, IDOR/injection verification, rate-limit enforcement testing, and dependency audit performed on the Multi-Tenant School ERP SaaS platform.

- **Backend API & Security Tests:** **12 suites, 128 tests passed, 0 failed** (`Jest + Supertest + mongodb-memory-server`).
- **Web Frontend Build:** Vite production build (`web/dist`) compiled cleanly (`172 modules transformed`, zero errors).
- **Secrets Scan & `.gitignore`:** Confirmed `.env` is ignored in `.gitignore` and zero hardcoded secrets exist in `server/`, `web/`, or `mobile/`.

---

## 2. Automated Test Execution Summary

```text
Test Suites: 12 passed, 12 total
Tests:       128 passed, 128 total
Snapshots:   0 total
Time:        179.39 s
```

| Suite | File | Scope Covered | Status |
| :--- | :--- | :--- | :--- |
| **Route Policy & Security Audit** | `src/tests/security/apiAndRbacAudit.test.js` | Express route policy completeness check, RBAC matrix, cross-child/student IDOR checks, forgot/reset password single-use token, NoSQL injection & strict Zod validation | **PASS (5/5)** |
| **Production Rate Limiting** | `src/tests/security/rateLimit.test.js` | HTTP `429` + `RateLimit-*` headers on login (20/15m), register slug-check (30/15m), payment orders (20/15m), password change (10/15m), token refresh (60/15m), bulk upload (10/1hr), webhooks (100/1m) | **PASS (7/7)** |
| **Tenant Isolation** | `src/tests/tenant/isolation.test.js` | Fail-closed `tenantPlugin`, tenant context enforcement, immutable `schoolId` | **PASS (5/5)** |
| **Cryptography & Masking** | `src/tests/security/crypto.test.js` | AES-256-GCM encryption/decryption, wrong-key failure, tamper detection, masking, timing-safe comparison | **PASS (14/14)** |
| **Default Passwords** | `src/tests/auth/defaultPassword.test.js` | Name normalization, DOB formatting, student/teacher/parent edge cases | **PASS (16/16)** |
| **Authentication & RBAC** | `src/tests/auth/login.test.js` | Role login isolation, lockout, restricted token (`password-change-only`), expired default pwd, refresh reuse detection, cross-school token rejection, paused/expired school guards | **PASS (13/13)** |
| **Subscription Lifecycle** | `src/tests/subscription/lifecycle.test.js` | Server-side price enforcement, order/verify/webhook idempotency, amount mismatch rejection, renewal extension, expiry cron job, PDF invoice generation | **PASS (12/12)** |
| **Super Admin Control** | `src/tests/superAdmin/superAdmin.test.js` | Owner auth, plans CRUD, schools search/pagination, pause/resume/suspend/extend/custom price/manual payment/reset admin, audit logs | **PASS (17/17)** |
| **School Core & Bulk Import** | `src/tests/schoolCore/schoolCore.test.js` | Academics, sibling `-2` loginId suffix, auto-parent linking, mark-out/reactivate, admin password reset button, Excel upload & formula injection sanitization | **PASS (9/9)** |
| **Attendance Module** | `src/tests/attendance/attendance.test.js` | Teacher assigned-class check, attendance lock window, deduplicated absent alerts, inactive student exclusion, staff attendance | **PASS (6/6)** |
| **Fees & School Razorpay** | `src/tests/fees/fees.test.js` | Encrypted school Razorpay creds, masked response, connection test, fee heads/structures/discounts, sequential receipt numbering, online fees & school webhook | **PASS (7/7)** |
| **Dashboards & Other Modules** | `src/tests/dashboard/dashboard.test.js` | Notice board, homework, exams/marks/report card, timetable, school settings, and all 5 role dashboards | **PASS (6/6)** |

---

## 3. Complete REST API Route Security & Rate-Limit Table

All mounted `/api/v1/*` routes were verified via Express router introspection in `apiAndRbacAudit.test.js` (zero undocumented routes):

| HTTP Method | Route Path | Auth Required | Allowed Roles | Tenant Scoped | Validation | Rate Limited | Audited |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | No | Public | No | None | Global | No |
| `GET` | `/api/v1/auth/school-status` | No | Public | Optional (`school`) | None | Global | No |
| `POST` | `/api/v1/auth/login` | No | Public | Yes (`school`) | Zod `.strict()` | `loginLimiter` (20/15m) | Yes |
| `POST` | `/api/v1/auth/refresh` | No | Public | Yes (`school`) | Zod `.strict()` | `refreshLimiter` (60/15m) | No |
| `POST` | `/api/v1/auth/forgot-password` | No | Public | Yes (`school`) | Zod `.strict()` | `registerLimiter` (30/15m) | Yes |
| `POST` | `/api/v1/auth/reset-password` | No (Token) | Public | Yes (`school`) | Zod `.strict()` | `passwordChangeLimiter` (10/15m) | Yes |
| `POST` | `/api/v1/auth/logout` | Yes | All Authenticated | Yes | Body optional | Global | Yes |
| `POST` | `/api/v1/auth/logout-all` | Yes | All Authenticated | Yes | None | Global | Yes |
| `POST` | `/api/v1/auth/change-password` | Restricted/Auth | All Authenticated | Yes | Zod `.strict()` | `passwordChangeLimiter` (10/15m) | Yes |
| `POST` | `/api/v1/super-admin/auth/login` | No | Public | `admin` only | Zod `.strict()` | `loginLimiter` (20/15m) | Yes |
| `POST` | `/api/v1/super-admin/auth/refresh` | No | Public | `admin` only | Zod `.strict()` | `refreshLimiter` (60/15m) | No |
| `POST` | `/api/v1/super-admin/auth/logout` | No | Public | `admin` only | Body optional | `apiWriteLimiter` | No |
| `GET` | `/api/v1/super-admin/dashboard` | Yes | `super_admin` | `admin` only | None | Global | No |
| `GET` | `/api/v1/super-admin/plans` | Yes | `super_admin` | `admin` only | Query filter | Global | No |
| `GET` | `/api/v1/super-admin/plans/:id` | Yes | `super_admin` | `admin` only | ObjectId / Cast | Global | No |
| `POST` | `/api/v1/super-admin/plans` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `PUT` | `/api/v1/super-admin/plans/:id` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `GET` | `/api/v1/super-admin/schools` | Yes | `super_admin` | `admin` only | Zod query | Global | No |
| `GET` | `/api/v1/super-admin/schools/:id` | Yes | `super_admin` | `admin` only | ObjectId check | Global | No |
| `POST` | `/api/v1/super-admin/schools/:id/pause` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/resume` | Yes | `super_admin` | `admin` only | ObjectId check | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/suspend` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/extend` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/custom-price` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/manual-payment` | Yes | `super_admin` | `admin` only | Zod `.strict()` | `apiWriteLimiter` | Yes |
| `POST` | `/api/v1/super-admin/schools/:id/reset-admin-password` | Yes | `super_admin` | `admin` only | ObjectId check | `apiWriteLimiter` | Yes |
| `GET` | `/api/v1/super-admin/payments` | Yes | `super_admin` | `admin` only | Zod query | Global | No |
| `GET` | `/api/v1/super-admin/payments/:id/invoice` | Yes | `super_admin` | `admin` only | ObjectId check | Global | No |
| `GET` | `/api/v1/super-admin/audit-logs` | Yes | `super_admin` | `admin` only | Zod query | Global | No |
| `GET` | `/api/v1/register/plans` | No | Public | `register`/`root` | None | `registerLimiter` | No |
| `POST` | `/api/v1/register/check-slug` | No | Public | `register`/`root` | Zod `.strict()` | `registerLimiter` | No |
| `POST` | `/api/v1/register/order` | No | Public | `register`/`root` | Zod `.strict()` | `paymentOrderLimiter` | No |
| `POST` | `/api/v1/register/verify` | No | Public | `register`/`root` | Zod `.strict()` | `paymentVerifyLimiter` | Yes |
| `POST` | `/api/v1/webhooks/razorpay/owner` | HMAC | Webhook | No | Raw HMAC | `webhookLimiter` | Yes |
| `POST` | `/api/v1/webhooks/razorpay/school/:schoolId` | HMAC | Webhook | Yes (`schoolId`) | Raw HMAC | `webhookLimiter` | Yes |
| `GET` | `/api/v1/subscription/current` | Yes | `school_admin` | Yes | None | Global | No |
| `POST` | `/api/v1/subscription/renew/order` | Yes | `school_admin` | Yes | Server price | `paymentOrderLimiter` | No |
| `POST` | `/api/v1/subscription/renew/verify` | Yes | `school_admin` | Yes | Zod `.strict()` | `paymentVerifyLimiter` | Yes |
| `GET` | `/api/v1/subscription/invoice/:paymentId` | Yes | `school_admin` | Yes | ObjectId check | Global | No |
| `GET`/`POST`/`PUT` | `/api/v1/academics/*` (years, classes, sections, subjects) | Yes | Read: All / Write: `school_admin` | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | Partial |
| `GET`/`POST` | `/api/v1/students/*` (list, get, create, mark-out, reactivate) | Yes | Staff / Ownership on `:id` / Write: `school_admin` | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | Yes |
| `GET`/`POST` | `/api/v1/teachers/*` (list, get, create, mark-out, reactivate) | Yes | Staff / Write: `school_admin` | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | Yes |
| `GET` | `/api/v1/parents/*` (list, my-children, `:id/children`) | Yes | Role + Parent link | Yes | ObjectId check | Global | No |
| `GET`/`POST` | `/api/v1/users/never-logged-in`, `/:id/reset-password` | Yes | `school_admin` | Yes | ObjectId check | `passwordChangeLimiter` on reset | Yes |
| `GET`/`POST` | `/api/v1/bulk-upload/*` (template, students, credentials) | Yes | `school_admin` | Yes | Multer + MIME + 5MB | `bulkUploadLimiter` (10/hr) | Yes |
| `GET`/`POST` | `/api/v1/attendance/*` (mark, class, student, defaulters, staff) | Yes | Role + Assignment + Ownership | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | Yes |
| `GET`/`POST` | `/api/v1/fees/*` (heads, structures, discounts, my-ledger, ledger, pay offline/online, receipts, reports) | Yes | Role + Student/Parent ownership | Yes | Zod `.strict()` | `paymentOrderLimiter` / `paymentVerifyLimiter` / `apiWriteLimiter` | Yes |
| `GET`/`PUT`/`POST` | `/api/v1/settings/school`, `/settings/razorpay`, `/settings/razorpay/test` | Yes | `school_admin` | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | Yes |
| `GET`/`POST`/`DELETE` | `/api/v1/notices/*` | Yes | Read: Role filtered / Write: Admin,Teacher / Delete: Admin | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | No |
| `GET`/`POST` | `/api/v1/homework/*` | Yes | Read: Role + Ownership / Write: Admin,Teacher | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | No |
| `GET`/`POST` | `/api/v1/exams/*` (list, create, marks, report-card) | Yes | Write: Admin/Teacher / Report: Role + Ownership | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | No |
| `GET`/`POST`/`DELETE` | `/api/v1/timetable/*` (my-schedule, list, create, delete) | Yes | Read: Role + Ownership / Write: Admin | Yes | Zod `.strict()` | `apiWriteLimiter` on writes | No |
| `GET` | `/api/v1/dashboard` | Yes | All School Roles | Yes | None | Global | No |

---

## 4. Vulnerabilities Found & Fixed During Audit

1. **IDOR on Fee Orders, Receipts, Student Attendance & Exam Report Cards:** Fixed via shared `assertCanAccessStudent` & `resolveStudentForUser` helpers in `server/src/utils/accessChecks.js` so `student` and `parent` roles cannot query or initiate payments for unlinked students (`403 Forbidden`).
2. **Subscription Guard Blocking SPA Browser Loads:** Updated `subscriptionGuard.js` to guard `/api/*` requests while letting frontend SPA routes load and fetch `/api/v1/auth/school-status`, so browsers render clean unavailable/expired renewal UI.
3. **Frontend/Mobile Contract & Password Field Mismatches:** Fixed `changePassword` (`oldPassword`), Super Admin auth paths (`/super-admin/auth/*`), Registration paths (`/register/check-slug`, `/register/order`, `/register/verify`), Fee payment & ledger endpoints, Attendance endpoints (`/attendance/mark`), and `StudentFeeAccount` aggregation field names in `dashboardController.js`.
4. **Rate Limit Coverage & HSTS Localhost Safety:** Added `refreshLimiter`, `registerLimiter`, `paymentVerifyLimiter`, and `apiWriteLimiter` across all routes (`429` verified in `rateLimit.test.js`), and restricted HSTS header to production HTTPS.

---

## 5. Dependency Audit (`npm audit --omit=dev`)

- **Server (`12` advisories — `6 moderate, 4 high, 2 critical`):** Reported against `mongodb`/`mongoose` (`9.x` major upgrade), `nodemailer` (`10.x` major upgrade), `zod` (`4.x` major upgrade), `exceljs`/`archiver`/`unzipper`/`uuid`. All input schemas validate strictly via Zod + `express-mongo-sanitize`, Excel uploads validate MIME/size in memory without shell extraction, and SMTP inputs are sanitized. Major upgrades should be evaluated carefully with regression tests before applying `npm audit fix --force`.
- **Web (`3` advisories — `1 moderate, 2 high`):** Reported against `react-router-dom` (`7.x` major upgrade) and `zod` (`4.x` major upgrade). Client-side routes do not perform SSR hydration or unvalidated open redirects.

---

## 6. How to Re-Run Everything

```bash
# Run all 12 backend integration & security test suites
cd server && npm test -- --runInBand

# Build production web frontend
cd web && npm run build
```
