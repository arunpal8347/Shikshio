# API Documentation: Multi-Tenant School ERP SaaS

Base URL: `https://<slug>.<ROOT_DOMAIN>/api/v1`

---

## 1. Authentication & Session (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Role-panel login (`school_admin`, `teacher`, `student`, `parent`, `accountant`). Returns access token + refresh token cookie. |
| `POST` | `/auth/refresh` | Public | Rotates refresh token and issues fresh access token. |
| `POST` | `/auth/logout` | Authenticated | Revokes current session refresh token. |
| `POST` | `/auth/logout-all` | Authenticated | Increments `tokenVersion` to invalidate all active user sessions. |
| `POST` | `/auth/change-password` | Authenticated (or Restricted Token) | Required for first-time login with auto-generated default password. |

---

## 2. Super Admin Control (`/api/v1/super-admin`)
*Accessible only on `admin.<ROOT_DOMAIN>`*

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/super-admin/login` | Super admin credentials authentication. |
| `GET` | `/super-admin/dashboard` | Platform metrics, MRR, active schools count. |
| `GET` | `/super-admin/schools` | List all school tenants with pagination and filters. |
| `POST` | `/super-admin/schools/:id/pause` | Pauses school access without deleting data. |
| `POST` | `/super-admin/schools/:id/resume` | Resumes a paused school. |
| `POST` | `/super-admin/schools/:id/suspend` | Suspends school access for terms violation. |
| `POST` | `/super-admin/schools/:id/extend-subscription` | Extends school subscription end date manually. |
| `POST` | `/super-admin/schools/:id/custom-price` | Sets bespoke subscription pricing for a specific school. |
| `GET` | `/super-admin/plans` | List global pricing plans. |
| `POST` | `/super-admin/plans` | Create a new subscription plan tier. |
| `PUT` | `/super-admin/plans/:id` | Update plan price or features. |
| `GET` | `/super-admin/payments` | Subscription payments ledger. |
| `GET` | `/super-admin/payments/:id/invoice` | Generates and downloads official PDF tax invoice. |
| `GET` | `/super-admin/audit-logs` | Immutable audit trail of administrative actions. |

---

## 3. Registration & Onboarding (`/api/v1/register`)
*Accessible on `app.<ROOT_DOMAIN>`*

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/register/plans` | List active plans with calculated effective pricing. |
| `GET` | `/register/check-slug` | Live check if a requested school subdomain slug is available. |
| `POST` | `/register/create-order` | Server-side Razorpay order creation for SaaS license. |
| `POST` | `/register/verify-payment` | Cryptographic signature verification, school activation & admin provisioning. |

---

## 4. School Core & Academics (`/api/v1`)
*Accessible on `<slug>.<ROOT_DOMAIN>`*

### Academics
- `GET /api/v1/academics/years`: Academic years
- `GET /api/v1/academics/classes`: Classes
- `POST /api/v1/academics/classes`: Create class
- `GET /api/v1/academics/subjects`: Subjects

### Students & Bulk Upload
- `GET /api/v1/students`: List active students
- `POST /api/v1/students`: Create single student with auto-parent account
- `POST /api/v1/students/:id/mark-out`: Inactivate student (retain records)
- `GET /api/v1/bulk-upload/template`: Download clean Excel template
- `POST /api/v1/bulk-upload/students`: Excel batch import with sibling suffix handling

### Attendance
- `POST /api/v1/attendance/student/bulk`: Teacher marks class attendance (enforces lock window & teacher assignment)
- `GET /api/v1/attendance/class/:classId`: View class attendance for a given date
- `POST /api/v1/attendance/staff`: Admin marks staff attendance

### Fees & Receipts
- `GET /api/v1/fees/heads`: Fee heads (Tuition, Lab, Transport)
- `POST /api/v1/fees/heads`: Create fee head
- `GET /api/v1/fees/structures`: Class fee schedules
- `POST /api/v1/fees/structures`: Create fee structure
- `POST /api/v1/fees/discounts`: Grant sibling/merit discount
- `POST /api/v1/fees/record-offline`: Record Cash/Cheque/UPI payment with sequential receipt
- `POST /api/v1/fees/pay-online`: Initiate student fee online payment via school Razorpay
- `GET /api/v1/fees/reports`: Fee collection summary and pending dues report

### School Payment Settings
- `GET /api/v1/settings/razorpay`: View masked credentials
- `POST /api/v1/settings/razorpay`: Encrypt and store school Razorpay credentials
- `POST /api/v1/settings/razorpay/test`: Validate live API keys with Razorpay

### Notice board, Homework, Exams & Timetable
- `GET /api/v1/notices`: Role-filtered school announcements
- `POST /api/v1/notices`: Admin/Teacher post notice
- `GET /api/v1/homework`: Homework list
- `POST /api/v1/homework`: Teacher posts homework
- `POST /api/v1/exams`: Admin creates examination
- `POST /api/v1/exams/marks`: Teacher enters student marks
- `GET /api/v1/exams/report-card/:studentId/:examId`: Student report card
- `GET /api/v1/timetable/my-schedule`: Tailored daily period schedule
- `GET /api/v1/dashboard`: Role-specific aggregate dashboard
