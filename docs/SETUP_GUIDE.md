# Complete Setup Guide: Multi-Tenant School ERP SaaS

Welcome to the complete installation and operations manual for the Multi-Tenant School ERP SaaS, a product of **Fluxian** ([fluxian.in](https://fluxian.in)).

This guide covers everything required to run the platform locally for testing, configure wildcard subdomains, set up Razorpay test and live keys, handle webhooks, and deploy to production.

---

## 1. Quick Architecture Overview

- **Backend:** Node.js 20+ / Express / MongoDB / Redis (BullMQ)
- **Web App:** React / Vite / Tailwind CSS (A single build serving `admin.<domain>`, `app.<domain>`, and `*.<domain>`)
- **Mobile App:** React Native / Expo (Resolves school subdomain on first launch)
- **Tenant Isolation:** Automatic request-scoped `schoolId` injection at the Mongoose database layer via AsyncLocalStorage.
- **Payment Architecture:**
  - **SaaS Subscriptions:** Payments for school licenses go to the **SaaS Owner's Razorpay Account** (configured via `.env`).
  - **Student Fees:** Payments from parents go to the **Individual School's Razorpay Account** (entered by school admin and stored encrypted using **AES-256-GCM** in MongoDB).

---

## 2. Prerequisites

1. **Node.js**: v20.x or higher
2. **Docker & Docker Compose**: (for local MongoDB and Redis instances)
3. **Razorpay Account**: With Test Mode enabled ([dashboard.razorpay.com](https://dashboard.razorpay.com))
4. **Tunnel Utility**: `ngrok` or `cloudflared` (Cloudflare Tunnel) for receiving Razorpay webhooks locally.

---

## 3. Environment Variables Configuration (`.env`)

Copy the example file to create your local `.env`:
```bash
cp .env.example .env
```

### Detailed Breakdown of Every Environment Variable:

| Key | Example Value | Description |
| :--- | :--- | :--- |
| `APP_NAME` | `Edunova Cloud ERP` | The brand name of your SaaS product. Displayed on all UI headers, emails, and invoices. |
| `APP_PARENT_COMPANY` | `Fluxian` | The parent enterprise owning the product. |
| `APP_PARENT_URL` | `https://fluxian.in` | Official website of the parent company, linked in footers. |
| `APP_SUPPORT_EMAIL` | `support@fluxian.in` | Shown in receipts and customer help links. |
| `ROOT_DOMAIN` | `localhost` (dev) / `yourdomain.com` (prod) | Base domain used for wildcard subdomain routing. |
| `APP_ADMIN_SUBDOMAIN` | `admin` | Subdomain for SaaS owner control panel (`admin.<ROOT_DOMAIN>`). |
| `APP_REGISTER_SUBDOMAIN` | `app` | Subdomain for public onboarding and subscription purchases (`app.<ROOT_DOMAIN>`). |
| `FRONTEND_PROTOCOL` | `http` (dev) / `https` (prod) | Protocol used to construct redirect and subdomain URLs. |
| `PORT` | `5000` | Port on which the Express REST API runs. |
| `MONGO_URI` | `mongodb://localhost:27017/school_erp` | Connection string for MongoDB database. |
| `REDIS_URL` | `redis://localhost:6379` | Connection string for Redis (email queue and cron workers). |
| `JWT_ACCESS_SECRET` | *(64-char hex)* | Cryptographic secret for short-lived access tokens (15m). |
| `JWT_REFRESH_SECRET` | *(64-char hex)* | Cryptographic secret for rotating refresh tokens (7d). |
| `ENCRYPTION_KEY` | *(32-byte / 64-char hex)* | Master AES-256-GCM key used to encrypt school Razorpay secrets. |
| `DEFAULT_PASSWORD_VALID_DAYS` | `30` | Number of days before an unused default password expires. |
| `MAX_LOGIN_ATTEMPTS` | `5` | Maximum failed attempts before temporary account lockout. |
| `LOGIN_LOCK_MINUTES` | `15` | Duration of lockout after consecutive failures. |
| `OWNER_RAZORPAY_KEY_ID` | `rzp_test_xxxxxx` | Owner's Razorpay Key ID for subscription payments. |
| `OWNER_RAZORPAY_KEY_SECRET` | `xxxxxxx` | Owner's Razorpay Secret (never stored in DB). |
| `OWNER_RAZORPAY_WEBHOOK_SECRET`| `xxxxxxx` | Webhook verification secret from Razorpay dashboard. |
| `SUPERADMIN_EMAIL` | `admin@fluxian.in` | Seed email address for the initial Super Admin account. |
| `SUPERADMIN_PASSWORD` | `SuperAdmin@2026!` | Seed password for the initial Super Admin account. |
| `SMTP_HOST` | `smtp.gmail.com` | SMTP relay server for transactional emails. |
| `SMTP_PORT` | `587` | SMTP port (587 for TLS, 465 for SSL). |
| `SMTP_USER` | `notifications@fluxian.in` | Email account username. |
| `SMTP_PASS` | `app-specific-password` | SMTP password or app-specific token. |
| `EMAIL_FROM` | `"Edunova Alerts" <no-reply@fluxian.in>` | From header on outgoing emails. |

---

## 4. How to Generate Cryptographic Secrets

Run the following Node.js command in your terminal to generate high-entropy 32-byte hex secrets:

```bash
# Generate ENCRYPTION_KEY (32 bytes = 64 hex characters)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate JWT_ACCESS_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate JWT_REFRESH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> [!CAUTION]
> Once your platform is live, **never change `ENCRYPTION_KEY`**. Changing this key will make all existing school Razorpay credentials stored in the database unreadable.

---

## 5. Local Development Setup (Using Docker)

### Step 1: Start MongoDB and Redis
In the root directory, run:
```bash
docker compose up -d
```
This starts:
- MongoDB at `localhost:27017`
- Redis at `localhost:6379`

### Step 2: Start the Backend Server
```bash
cd server
npm install
npm run seed     # Seeds super admin account and default 9999 INR/year plan
npm run dev      # Starts Express API at http://localhost:5000
```

### Step 3: Local Subdomain Testing (`/etc/hosts` or `*.localhost`)
Modern Chromium browsers (Chrome, Edge, Brave) automatically resolve `*.localhost` to `127.0.0.1` without any configuration!
- Super Admin: `http://admin.localhost:3000`
- Public Registration: `http://app.localhost:3000`
- School Tenant: `http://greenwood.localhost:3000`

If your browser does not support `*.localhost`, add these entries to your hosts file (`C:\Windows\System32\drivers\etc\hosts` on Windows, or `/etc/hosts` on Linux/macOS):
```
127.0.0.1 admin.localhost
127.0.0.1 app.localhost
127.0.0.1 demo.localhost
127.0.0.1 greenwood.localhost
```

---

## 6. Setting Up Owner's Razorpay Test Account & Webhooks

1. Log into your **Razorpay Dashboard** in **Test Mode**.
2. Navigate to **Settings → API Keys** and click **Generate Test Key**.
   - Copy **Key ID** into `OWNER_RAZORPAY_KEY_ID`.
   - Copy **Key Secret** into `OWNER_RAZORPAY_KEY_SECRET`.
3. To receive webhooks locally, expose your local backend server using `ngrok`:
   ```bash
   ngrok http 5000
   ```
   Note the HTTPS URL (e.g., `https://abc1234.ngrok-free.app`).
4. In Razorpay Dashboard, go to **Settings → Webhooks → Add New Webhook**:
   - **Webhook URL:** `https://abc1234.ngrok-free.app/api/v1/webhooks/razorpay/owner`
   - **Secret:** Enter a strong secret and copy it into `OWNER_RAZORPAY_WEBHOOK_SECRET` in `.env`.
   - **Active Events:**
     - `payment.captured`
     - `payment.failed`
     - `order.paid`

---

## 7. Production Deployment, Wildcard DNS & SSL

### Wildcard DNS
In your DNS provider (Cloudflare, AWS Route 53, GoDaddy):
1. Add an `A` record pointing `@` to your server IP.
2. Add a wildcard `A` record pointing `*` to your server IP:
   ```
   Type: A
   Name: *
   Value: 123.45.67.89
   TTL: Auto / 300
   ```

### Wildcard SSL with Let's Encrypt / Certbot
To issue a wildcard SSL certificate for all subdomains (`*.yourdomain.com`):
```bash
sudo certbot certonly --manual --preferred-challenges=dns -d "yourdomain.com" -d "*.yourdomain.com"
```
Follow the prompt to add the requested `_acme-challenge` TXT record in your DNS.

---

## 8. Mobile App Setup (React Native / Expo)

1. Open `/mobile`:
   ```bash
   cd mobile
   npm install
   npm start
   ```
2. Scan the QR code using the **Expo Go** app on iOS or Android.
3. On initial launch, the user is prompted for the **School Code (slug)** (e.g. `greenwood-high`).
4. The mobile app automatically resolves `https://<slug>.<ROOT_DOMAIN>/api/v1` and persists it securely via `expo-secure-store`.
