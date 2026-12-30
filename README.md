# Capstone Project – Hospital Management System

**Developed By:** MOHAMMAD ARFAN
**Student ID:** 2300030432

A full-stack Hospital Management System (HMS) designed to streamline hospital operations through a centralized platform. The application provides dedicated modules for patient management, doctor management, appointment scheduling, medical records, billing, and notifications.

Built using a microservices architecture with a centralized API Gateway and a modern frontend.

> **Demonstration Notice:** All patient profiles, Aadhaar IDs, NMC registration numbers, medical records, prescriptions, invoices, payment histories, and testimonials in this repository are **fictional sample data** intended solely for software demonstration and academic evaluation.

---

## 1. Project Overview

**Project Name:** MediCare – Hospital Management System

**Architecture:** Microservices Architecture

**Frontend:** React.js, TypeScript, Vite, Tailwind CSS

**Backend:** Node.js

**Database:** SQLite (with MySQL 8.0 schema & Docker Compose support)

**API Communication:** REST APIs

**Development Environment:** Visual Studio Code

MediCare aims to simplify hospital administration, improve information management, and provide an integrated platform for managing day-to-day hospital activities, including Indian healthcare localization (`₹ INR`, IST timestamps, 12-digit Aadhaar IDs, NMC registration numbers, and GST-aware billing).

---

## 2. Key Features and Modules

The application consists of the following modules:

| S.No | Module                          | Description                                                                                              |
| ---- | ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1    | Authentication & RBAC           | User login, self-service registration, JWT tokens, and role-based access control                         |
| 2    | Dashboard                       | Overview of hospital activities, live API stats, and Recharts analytics                                  |
| 3    | Patient Management              | Add, view, update, search, export CSV, and manage patient details (`PAT-#####`, Aadhaar ID)            |
| 4    | Doctor Management               | Manage doctor profiles (NMC Reg. No.), 10 departments, and OPD availability                              |
| 5    | Appointment Management          | Schedule, reschedule, check-in, cancel, and prevent double-booking                                       |
| 6    | Medical Records & Prescriptions | Maintain EMR, vitals, allergies, audit trails, and download PDF prescriptions (`RX-#####.pdf`)         |
| 7    | Billing Management              | Generate INR/GST invoices, record payments (UPI, Cash, Card, Ayushman PM-JAY), and download PDF receipts |
| 8    | Notification Management         | Manage in-app and simulated email/SMS system notifications                                               |

### User Roles & Demo Accounts

| Role                    | Email                               | Password        |
| ----------------------- | ----------------------------------- | --------------- |
| **Admin**         | `admin@medicarehms.demo`          | `Admin@123`   |
| **Doctor**        | `dr.arjun.mehta@medicarehms.demo` | `Doctor@123`  |
| **Patient**       | `ananya.sharma@medicarehms.demo`  | `Patient@123` |
| **Receptionist**  | `reception@medicarehms.demo`      | `Staff@123`   |
| **Billing Staff** | `billing@medicarehms.demo`        | `Billing@123` |

---

## 3. System Architecture

The application follows a microservices architecture in which individual services handle specific business functionalities.

### Backend Services

| Service                | Port | Database               | Responsibility                                   |
| ---------------------- | ---- | ---------------------- | ------------------------------------------------ |
| Authentication Service | 8081 | `auth.db`            | Authentication, JWT, RBAC, and user management   |
| Patient Service        | 8082 | `patients.db`        | Patient operations and chronological history     |
| Doctor Service         | 8083 | `doctors.db`         | Doctor operations, departments, and OPD slots    |
| Appointment Service    | 8084 | `appointments.db`    | Appointment operations and atomic slot locking   |
| Medical Record Service | 8085 | `medical-records.db` | Medical record (EMR) and prescription operations |
| Billing Service        | 8086 | `billing.db`         | Billing, GST, and payment operations             |
| Notification Service   | 8087 | `notifications.db`   | Notification operations                          |
| API Gateway            | 8080 | —                     | Centralized API routing, CORS, and rate limiting |

### Architecture Flow

Frontend (React + Vite) → API Gateway → Individual Microservices → SQLite Databases

---

## 4. Technology Stack

### Frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- HTML5 & CSS3

### Backend

- Node.js (`node:http`, `node:crypto`, `node:sqlite`)
- REST APIs
- Microservices Architecture

### Database

- SQLite (local runtime)
- MySQL 8.0 (`database/mysql_schema.sql` & `docker-compose.yml` included)

### Tools

- Visual Studio Code
- Git & GitHub
- npm
- Google Chrome

---

## 5. Project and Module functionalitites

The following screenshots demonstrate the application's interface and functional testing results.

### 5.1 Dashboard Module

**Description:** Displays an overview of hospital operations, including relevant statistics and navigation to different modules.

**Testing Status:** PASS

### 5.2 Authentication Module

**Description:** Handles user login and registration.

**Testing Status:** PASS

### 5.3 Patient Management Module

**Functionalities:**

- Add new patients.
- View patient details.
- Update patient information.
- Delete patient records.

**Testing Status:** PASS

### 5.4 Doctor Management Module

**Functionalities:**

- Add doctor details.
- View doctor profiles.
- Update doctor information.
- Manage doctor records.

**Testing Status:** PASS

### 5.5 Appointment Management Module

**Functionalities:**

- Book appointments.
- View scheduled appointments.
- Update appointment details.
- Manage appointment status.

**Testing Status:** PASS

### 5.6 Medical Records Module

**Functionalities:**

- Create medical records.
- View patient medical history.
- Maintain medical information.

**Testing Status:** PASS

### 5.7 Billing Management Module

**Functionalities:**

- Generate patient bills.
- View billing details.
- Manage payment information.
- Track billing records.

**Testing Status:** PASS

### 5.8 Notification Module

**Functionalities:**

- Display notifications.
- Manage notification records.
- Verify notification functionality.

**Testing Status:** PASS

---

## 6. Backend and API Verification

The backend consists of seven independent microservices and one API Gateway.

### Backend Startup Evidence

**Verification:**

- All seven microservices started successfully.
- API Gateway started successfully.
- All services are listening on their configured ports.

### API Connectivity Verification

**Verification:**

- Frontend API requests reach the backend.
- API responses are received successfully.
- No unexpected API errors during the verified test scenarios.

---

## 7. Database Verification

The application uses SQLite databases for data persistence.

**Verification:**

- Database connectivity.
- Data insertion.
- Data retrieval.
- Data updates.
- Data deletion, where applicable.

---

## 8. Installation and Execution

### Prerequisites

- Node.js
- npm
- Visual Studio Code
- Google Chrome

### Step 1: Clone the Repository

```bash
git clone https://github.com/Arfan30432/WTN_Phase2_2300030432.git
```

### Step 2: Navigate to the Project

```bash
cd "Hospital Management System"
```

### Step 3: Install Dependencies

```bash
npm install
npm --prefix frontend install
```

### Step 4: Start Backend Services

Open Terminal 1:

```bash
npm run start:backend
```

### Step 5: Start Frontend

Open Terminal 2:

```bash
npm --prefix frontend run dev
```

### Step 6: Access the Application

Frontend:
http://localhost:5173/

API Gateway:
http://127.0.0.1:8080

---

## 9. Functional Testing Summary

| S.No | Module                 | Test Coverage                    | Result |
| ---- | ---------------------- | -------------------------------- | ------ |
| 1    | Authentication         | Login and registration           | PASS   |
| 2    | Dashboard              | Dashboard loading and statistics | PASS   |
| 3    | Patient Management     | CRUD operations                  | PASS   |
| 4    | Doctor Management      | CRUD operations                  | PASS   |
| 5    | Appointment Management | Appointment operations           | PASS   |
| 6    | Medical Records        | Record creation and retrieval    | PASS   |
| 7    | Billing                | Billing operations               | PASS   |
| 8    | Notifications          | Notification operations          | PASS   |
| 9    | Backend Services       | Service startup and connectivity | PASS   |
| 10   | Database               | Data persistence                 | PASS   |

---

## 10. Project Outcomes

- Successfully implemented a centralized Hospital Management System.
- Organized backend functionality using independent microservices.
- Integrated frontend components with backend REST APIs through an API Gateway.
- Implemented dedicated modules for essential hospital operations.
- Established database persistence for application data.
- Verified application functionality through module-wise testing.

---

## 11. Final Conclusion

**MediCare – Hospital Management System** provides an integrated solution for managing essential hospital operations through a modular and scalable microservices architecture.

All eight application modules have been implemented and subjected to functional verification. The backend microservices, API Gateway, frontend application, and database operations have also been verified through the documented test scenarios.

Based on the completed functional tests and attached screenshots, all implemented modules are working as expected.

The project successfully demonstrates the integration of frontend development, backend microservices, REST API communication, and database management in a full-stack application.

---

## 12. Author

**Developed By:** MOHAMMAD ARFAN
**Student ID:** 2300030432

**Project:** MediCare – Hospital Management System

**Repository: [github.com/Arfan30432/WTN_Phase2_2300030432](https://github.com/Arfan30432/WTN_Phase2_2300030432)**
