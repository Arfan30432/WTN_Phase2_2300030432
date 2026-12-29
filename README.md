# Capstone_Project — MediCare Indian Hospital Management System (HMS)

A full-stack, responsive **Hospital Management System** designed for Indian outpatient clinics and multi-specialty hospitals. Built with a **7-microservice backend + API Gateway** and a **React + TypeScript + Tailwind CSS** frontend featuring editorial healthcare design, role-based access control, 12-digit Aadhaar ID support, NMC registration numbers, and INR/GST billing.

> **Demonstration Notice:** All patient profiles, Aadhaar IDs, NMC registration numbers, medical records, prescriptions, invoices, payment histories, and testimonials in this repository are **fictional sample data** intended solely for software demonstration and academic evaluation.

---

## Table of Contents

- [Key Features](#-key-features)
- [Architecture Overview](#-architecture-overview)
- [Microservices Reference](#-microservices-reference)
- [User Roles &amp; Demo Accounts](#-user-roles--demo-accounts)
- [Project Structure](#-project-structure)
- [Quick Start (Local)](#-quick-start-local)
- [Docker &amp; MySQL Deployment](#-docker--mysql-deployment)
- [REST API Reference](#-rest-api-reference)
- [Security &amp; Data Integrity](#-security--data-integrity)
- [Testing &amp; Verification](#-testing--verification)

---

## Key Features

### Indian Healthcare Localization

- **Currency & Timezone:** Indian Rupee (`₹ INR`) with `en-IN` lakh/crore grouping, `DD Mon YYYY` dates, and **IST** timestamps (PDF receipts use `Rs.` for reliable Helvetica font rendering).
- **Patient Identifiers:** Optional **12-digit Aadhaar ID** (`XXXX XXXX XXXX`), City, State, 6-digit PIN Code, and Insurance / **Ayushman Bharat PM-JAY** / CGHS / TPA scheme.
- **Doctor Identifiers (NMC):** **NMC / State Medical Council Registration Number** (e.g., `KMC-48219`, `TNMC-72310`, `DMC-50321`), Indian qualifications (`MBBS, MD, DM`, `MBBS, MS, DNB`, `BDS, MDS`), and spoken languages.
- **GST-Aware Billing:** Hospital GSTIN (`29AABCM1234F1Z5` placeholder), clinical healthcare services marked GST-exempt under **Notification No. 12/2017-Central Tax (Rate)**, and optional taxable **CGST + SGST** 50/50 split (`5%`, `12%`, `18%`).
- **Indian Payment Methods (Test Mode):** `UPI` (BHIM / PhonePe / GPay), `CASH`, `DEBIT_CARD` (RuPay / Visa), `CREDIT_CARD`, `NET_BANKING`, `AYUSHMAN_PMJAY`, and `INSURANCE_TPA`.
- **Emergency & Compliance:** **`108` / `112`** emergency helplines, Indiranagar Bengaluru campus map, and **DPDP Act, 2023** aligned privacy & terms pages.

### Functional Modules

1. **Public Hospital Website** — Editorial homepage with quick specialist finder, live API stats, campus photography, 10 speciality pages, consultant directory with studio portraits, facilities, contact & map.
2. **Authentication & RBAC** — Self-service patient registration, JWT access/refresh tokens, logout revocation, password reset flow, and profile management.
3. **Patient Management** — CRUD, unique `PAT-#####` codes, 12-digit Aadhaar IDs, emergency contacts, pagination, search, and CSV export.
4. **Doctor & Department Management** — Manage 10 departments, doctor profiles, NMC Reg. Nos., fees, and validated profile photo uploads.
5. **Availability Scheduling** — Weekly OPD hours, break windows, slot duration intervals, and blocked dates/holidays.
6. **Appointment Booking** — List + monthly calendar views, live slot picker, check-in, reschedule, cancel, and **atomic double-booking prevention**.
7. **Electronic Medical Records (EMR)** — Symptoms, diagnosis, treatment, allergies, vitals, doctor notes, and immutable modification audit trail.
8. **Digital Prescriptions** — Multi-medicine prescriptions embedding Patient Aadhaar ID & Doctor NMC Reg. No., print view, and **PDF download** (`RX-#####.pdf`).
9. **Billing, Payments & History** — Server-calculated invoices, **PDF receipts** (`INV-#####.pdf`), CSV export, Recharts revenue analytics, and unified chronological patient history.

---

## Architecture Overview

```mermaid
flowchart LR
  FE["React + TypeScript Frontend<br/>(:5173)"] --> GW["API Gateway<br/>(:8080)"]
  GW --> AUTH["AuthService<br/>(:8081 · auth.db)"]
  GW --> PAT["PatientService<br/>(:8082 · patients.db)"]
  GW --> DOC["DoctorService<br/>(:8083 · doctors.db)"]
  GW --> APT["AppointmentService<br/>(:8084 · appointments.db)"]
  GW --> EMR["MedicalRecordService<br/>(:8085 · medical-records.db)"]
  GW --> BILL["BillingService<br/>(:8086 · billing.db)"]
  GW --> NOTIF["NotificationService<br/>(:8087 · notifications.db)"]
```

> **Runtime Note:** No local MySQL server or Spring Cloud Gateway was present in the development environment, so the runnable backend uses **Node.js v23 built-in `node:http`, `node:crypto`, and `node:sqlite`** (zero external native dependencies, persistent per-service databases). A normalized **MySQL 8.0 schema** ([database/mysql_schema.sql](database/mysql_schema.sql)) and **Docker Compose** setup ([docker-compose.yml](docker-compose.yml)) are included for containerized or MySQL deployments.

---

## Microservices Reference

| Service                          | Port     | Database               | Core Responsibilities                                                                                             |
| -------------------------------- | -------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **api-gateway**            | `8080` | —                     | Reverse proxy, CORS, sliding-window rate limiting, `/api/public/stats`, `/api/gateway/health`                 |
| **auth-service**           | `8081` | `auth.db`            | Registration, login, JWT HS256, refresh/logout, scrypt hashing, password resets, RBAC, audit logs                 |
| **patient-service**        | `8082` | `patients.db`        | Patient profiles (`PAT-#####`), 12-digit Aadhaar IDs, emergency contacts, cross-service `/history` aggregator |
| **doctor-service**         | `8083` | `doctors.db`         | Doctors (NMC Reg. No.), 10 departments, photo upload, weekly schedules, blocked dates, slot generator             |
| **appointment-service**    | `8084` | `appointments.db`    | Booking, rescheduling, cancellation, check-in, atomic `appointment_slots` lock preventing double booking        |
| **medical-record-service** | `8085` | `medical-records.db` | EMR, consultations, multi-medicine prescriptions, modification audit trail                                        |
| **billing-service**        | `8086` | `billing.db`         | Itemized INR invoices, CGST/SGST split, simulated payments, revenue reports                                       |
| **notification-service**   | `8087` | `notifications.db`   | In-app and simulated email/SMS notifications, unread tracking, mark-read endpoints                                |

---

## User Roles & Demo Accounts

| Role                    | Email                               | Password        | Permissions                                                                           |
| ----------------------- | ----------------------------------- | --------------- | ------------------------------------------------------------------------------------- |
| **Admin**         | `admin@medicarehms.demo`          | `Admin@123`   | Full access: analytics, users, audit logs, departments, doctors, microservices health |
| **Doctor**        | `dr.arjun.mehta@medicarehms.demo` | `Doctor@123`  | Assigned appointments, OPD availability, EMR, prescriptions                           |
| **Patient**       | `ananya.sharma@medicarehms.demo`  | `Patient@123` | Book/cancel own visits, view own EMR & Rx PDFs, view/pay own invoices                 |
| **Receptionist**  | `reception@medicarehms.demo`      | `Staff@123`   | Register patients, book appointments, manage front-desk check-ins                     |
| **Billing Staff** | `billing@medicarehms.demo`        | `Billing@123` | Generate INR/GST invoices, record payments, revenue analytics                         |

Preloaded fictional dataset: **10 departments**, **10 doctors**, **20 patients**, **15 appointments**, **10 EMR records**, **10 prescriptions**, **10 invoices**, **10 payments**, and **6 notifications**.

---

## Project Structure

```text
Capstone_Project/
├── backend/
│   ├── Dockerfile
│   ├── api-gateway/server.mjs          # Port 8080 API Gateway & health aggregator
│   ├── shared/                         # env, db, crypto, http, auth, internal client
│   ├── services/                       # 7 independent microservices
│   │   ├── auth-service/
│   │   ├── patient-service/
│   │   ├── doctor-service/
│   │   ├── appointment-service/
│   │   ├── medical-record-service/
│   │   ├── billing-service/
│   │   └── notification-service/
│   └── data/                           # Per-service SQLite databases (auto-created)
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── public/images/                  # Hospital campus & doctor studio photography
│   └── src/
│       ├── components/                 # layout/, shared/, ui/ primitives
│       ├── context/                    # AuthContext, ThemeContext, ToastContext
│       ├── lib/                        # api.ts, pdf.ts, utils.ts
│       ├── pages/                      # public/, dashboard/ (5 roles), modules/ (12 views)
│       └── types/hms.ts
├── database/mysql_schema.sql           # Normalized MySQL 8.0 relational schema
├── scripts/
│   ├── seed-all.mjs                    # Idempotent Indian demo dataset seeder
│   ├── start-all.mjs                   # Starts all 7 services + API Gateway
│   └── test-integration.mjs            # End-to-end API, RBAC & concurrency test suite
├── docker-compose.yml                  # Optional MySQL 8.0 profile included
├── .env.example                        # Centralized environment configuration template
└── package.json
```

---

## Quick Start (Local)

### Prerequisites

- **Node.js 22.5+** (verified on Node.js `v23.5.0`)
- **npm 10+**

### 1. Install Frontend Dependencies

```bash
npm --prefix frontend install
```

### 2. Seed Demo Databases

```bash
npm run seed
# Reset and reseed fresh fictional Indian demo data:
node scripts/seed-all.mjs --force
```

### 3. Start Backend Microservices + API Gateway (`:8080`)

```bash
npm run start:backend
```

### 4. Start Frontend Development Server (`:5173`)

In a separate terminal:

```bash
npm run dev:frontend
```

Open **http://localhost:5173**. Vite proxies `/api/*` requests to `http://127.0.0.1:8080`.

### Available Root Scripts

| Command                    | Description                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `npm run start:backend`  | Seeds idempotently and launches all 7 microservices + API Gateway                     |
| `npm run dev:frontend`   | Starts the Vite React development server on port `5173`                             |
| `npm run build:frontend` | Runs strict TypeScript compilation and Vite production build                          |
| `npm run seed`           | Seeds databases (pass `--force` via `node scripts/seed-all.mjs --force` to reset) |
| `npm run test:api`       | Runs integration, RBAC, Indian metadata, and concurrency tests                        |

---

## Docker & MySQL Deployment

```bash
# Build and start all services + frontend + API Gateway
docker compose up --build

# Include an optional MySQL 8.0 container initialized with database/mysql_schema.sql
docker compose --profile mysql up --build
```

---

## REST API Reference

All routes are served through the API Gateway (`http://127.0.0.1:8080`):

| Service                   | Key Endpoints                                                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gateway**         | `GET /api/gateway/health` · `GET /api/public/stats`                                                                                                                                                                                             |
| **Auth**            | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET/PUT /api/auth/profile` · `POST /api/auth/forgot-password` · `GET /api/auth/users` · `GET /api/auth/audit-logs` |
| **Patients**        | `GET/POST /api/patients` · `GET/PUT /api/patients/:id` · `GET /api/patients/:id/history` · `GET /api/patients/stats`                                                                                                                      |
| **Doctors & Depts** | `GET/POST /api/doctors` · `GET/PUT/DELETE /api/doctors/:id` · `POST /api/doctors/:id/photo` · `GET/PUT /api/doctors/:id/availability` · `POST/DELETE /api/doctors/:id/blocked-dates` · `GET/POST /api/departments`                  |
| **Appointments**    | `GET/POST /api/appointments` · `GET/PUT/DELETE /api/appointments/:id` · `GET /api/appointments/booked-slots` · `GET /api/appointments/stats`                                                                                              |
| **EMR & Rx**        | `GET/POST /api/medical-records` · `GET /api/medical-records/:patientId` · `PUT /api/medical-records/:id` · `GET/POST /api/prescriptions` · `GET /api/prescriptions/:patientId` · `PUT /api/prescriptions/:id`                       |
| **Billing**         | `GET/POST /api/invoices` · `GET /api/invoices/:id` · `GET/POST /api/payments` · `GET /api/payments/:patientId` · `GET /api/billing/stats`                                                                                              |
| **Notifications**   | `GET/POST /api/notifications` · `GET /api/notifications/:userId` · `PUT /api/notifications/:id/read` · `POST /api/notifications/mark-all-read`                                                                                            |

---

## Security & Data Integrity

- **Authentication & Hashing:** HS256 JWT access/refresh tokens with per-user salted `crypto.scryptSync` password hashing and `crypto.timingSafeEqual` verification.
- **Role-Based Authorization:** Enforced on every backend microservice; public registration always assigns `PATIENT`. Patients cannot read other patients' medical records, prescriptions, invoices, or payments.
- **Concurrent Double-Booking Prevention:** Enforced at the database layer via `UNIQUE(doctor_id, appointment_date, time_slot)` on `appointment_slots` inside `BEGIN IMMEDIATE` write transactions.
- **Server-Side Billing Integrity:** Invoice subtotals, discounts, CGST/SGST splits, and payment balances are always calculated server-side. Raw payment card numbers and CVVs are never accepted or stored.
- **Audit Logging:** Critical auth, patient, doctor, appointment, EMR, prescription, and billing actions write audit entries.

---

## Testing & Verification

With the backend running:

```bash
npm run test:api
```

Verified test coverage (`12/12` passing):

- API Gateway health aggregation (`7/7` services `UP`)
- Public live statistics, department listings, and doctor search
- Login for all 5 roles & strict RBAC isolation (`403` enforcement)
- Concurrent booking attempt on the same slot returning `[201, 409]`
- Appointment reschedule and cancellation releasing locked slots
- EMR & multi-medicine prescription creation
- INR invoice generation with `12%` GST split (`CGST` + `SGST`) and `UPI` payment settlement
- Presence of Indian identifiers (`aadhaarId` — 12 digits, `state`, `nmcRegNo`)
- Unified cross-service chronological patient history aggregation

Production frontend build:

```bash
npm run build:frontend
```
