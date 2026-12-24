# Multi-Tenant School ERP SaaS

A production-ready multi-tenant School ERP SaaS built on **Node.js 20+, Express, MongoDB, Redis, React + Vite + Tailwind CSS, and React Native (Expo)** — a product of **Fluxian** ([fluxian.in](https://fluxian.in)).

Brand name (`APP_NAME`), domain (`ROOT_DOMAIN`), and credentials are 100% environment-driven.

---

## Architecture Highlights

- **Subdomain Multi-Tenancy:**
  - `https://<slug>.<ROOT_DOMAIN>` — School Web Portal & REST API
  - `https://admin.<ROOT_DOMAIN>` — SaaS Owner Super Admin Panel
  - `https://app.<ROOT_DOMAIN>` — Public School Registration & Checkout
- **Database Isolation:** Shared MongoDB with fail-closed `tenantPlugin` (`AsyncLocalStorage` request scoping) + JWT `schoolId === host.schoolId` verification.
- **Dual Razorpay Routing:**
  - SaaS subscription & renewal payments go to **Owner Razorpay** (`.env` only).
  - Student fee payments go directly to **each School's own Razorpay** (stored encrypted via **AES-256-GCM**).
- **Rate Limiting & Hardening:** Multi-layer `express-rate-limit` (global, login, refresh, password reset, payment orders, payment verify, webhooks, bulk upload, write endpoints), Argon2id password hashing, restricted `password-change-only` JWTs for default passwords, Helmet CSP, HPP, and Mongo sanitize.

---

## SaaS Owner's Manual

1. **Change Plan Prices:**
   - Open `https://admin.<ROOT_DOMAIN>` → Sign in as Super Admin → **Plans & Pricing** → Click **Edit** on any plan to update `Base Price`, `Offer Price`, `Offer Label`, or `Duration`. All new registrations and renewals immediately use the updated price without touching code; historical payments retain their purchase price.
2. **Pause / Resume / Suspend a School:**
   - Go to **Schools** → Click **Pause** (or **Resume**) and enter a mandatory audit reason. Paused schools immediately revoke sessions and block all logins/APIs with zero data loss.
3. **Extend a Subscription or Record Manual Payment:**
   - Go to **Schools** → Click **Extend** (adds days + logs extension) or **Manual Pay** (records offline UTR/reference + extends expiry).
4. **Reset a School Admin's Password:**
   - Go to **Schools** → Click **Reset Admin**. Generates a single-use 24-hour password-reset link and invalidates all active sessions.
5. **Inspect Audit Logs:**
   - Go to **Audit Logs** to view an immutable, timestamped log of logins, status changes, price edits, password resets, and fee adjustments.

---

## Documentation

- [Setup & Deployment Guide](docs/SETUP_GUIDE.md)
- [REST API Reference](docs/API.md)
- [Security & Threat Model](docs/SECURITY.md)
- [Test & Security Audit Report](TEST_REPORT.md)
