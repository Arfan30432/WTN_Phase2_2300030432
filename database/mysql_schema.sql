-- ============================================================================
-- MediCare HMS — Normalized MySQL 8.0 Relational Schema
-- Matches the 7-microservice database ownership boundaries
-- ============================================================================

CREATE DATABASE IF NOT EXISTS medicare_hms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE medicare_hms;

-- ----------------------------------------------------------------------------
-- 1. AuthService Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  description VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  patient_id BIGINT NULL,
  doctor_id BIGINT NULL,
  last_login_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  PRIMARY KEY (user_id, role_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 2. PatientService Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_code VARCHAR(32) NOT NULL UNIQUE,
  user_id BIGINT UNIQUE NULL,
  aadhaar_id VARCHAR(14) NULL,
  full_name VARCHAR(150) NOT NULL,
  date_of_birth DATE NOT NULL,
  gender ENUM('MALE','FEMALE','OTHER') NOT NULL DEFAULT 'OTHER',
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  address TEXT,
  city VARCHAR(80),
  state VARCHAR(80),
  pin_code VARCHAR(10),
  blood_group VARCHAR(10),
  insurance_scheme VARCHAR(120),
  allergies TEXT,
  medical_notes TEXT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_patients_name (full_name),
  INDEX idx_patients_code (patient_code)
);

CREATE TABLE IF NOT EXISTS patient_emergency_contacts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT NOT NULL UNIQUE,
  contact_name VARCHAR(150),
  contact_phone VARCHAR(30),
  relationship VARCHAR(60),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 3. DoctorService Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  icon VARCHAR(60) DEFAULT 'Stethoscope',
  location VARCHAR(120),
  phone VARCHAR(30),
  services_json JSON,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS doctors (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_code VARCHAR(32) NOT NULL UNIQUE,
  nmc_reg_no VARCHAR(40) NULL,
  user_id BIGINT UNIQUE NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(30),
  qualification VARCHAR(150) NOT NULL,
  specialization VARCHAR(150) NOT NULL,
  department_id BIGINT NOT NULL,
  experience_years INT NOT NULL DEFAULT 1,
  consultation_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  bio TEXT,
  languages VARCHAR(150),
  room_number VARCHAR(30),
  avatar_url LONGTEXT,
  availability_status ENUM('AVAILABLE','BUSY','ON_LEAVE','OFFLINE') NOT NULL DEFAULT 'AVAILABLE',
  rating DECIMAL(2,1) NOT NULL DEFAULT 4.8,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id),
  INDEX idx_doctors_dept (department_id),
  INDEX idx_doctors_spec (specialization)
);

CREATE TABLE IF NOT EXISTS doctor_departments (
  doctor_id BIGINT NOT NULL,
  department_id BIGINT NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (doctor_id, department_id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS doctor_availability (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT NOT NULL,
  day_of_week TINYINT NOT NULL,
  is_working TINYINT(1) NOT NULL DEFAULT 1,
  start_time TIME NOT NULL DEFAULT '09:00:00',
  end_time TIME NOT NULL DEFAULT '17:00:00',
  break_start TIME NULL,
  break_end TIME NULL,
  slot_duration_minutes INT NOT NULL DEFAULT 30,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doctor_day (doctor_id, day_of_week),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 4. AppointmentService Tables (enforces NO double booking!)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  appointment_code VARCHAR(32) NOT NULL UNIQUE,
  patient_id BIGINT NOT NULL,
  doctor_id BIGINT NOT NULL,
  department_id BIGINT NULL,
  consultation_fee DECIMAL(10,2) DEFAULT 0.00,
  appointment_date DATE NOT NULL,
  time_slot VARCHAR(10) NOT NULL,
  status ENUM('PENDING','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED') NOT NULL DEFAULT 'CONFIRMED',
  reason VARCHAR(255),
  notes TEXT,
  booked_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_apt_patient (patient_id),
  INDEX idx_apt_doctor_date (doctor_id, appointment_date),
  INDEX idx_apt_status (status)
);

CREATE TABLE IF NOT EXISTS appointment_slots (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT NOT NULL,
  appointment_date DATE NOT NULL,
  time_slot VARCHAR(10) NOT NULL,
  appointment_id BIGINT NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doctor_date_slot (doctor_id, appointment_date, time_slot),
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 5. MedicalRecordService Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  record_code VARCHAR(32) NOT NULL UNIQUE,
  patient_id BIGINT NOT NULL,
  doctor_id BIGINT NOT NULL,
  appointment_id BIGINT NULL,
  consultation_date DATE NOT NULL,
  symptoms TEXT,
  diagnosis VARCHAR(255) NOT NULL,
  treatment TEXT,
  allergies TEXT,
  vitals_json JSON,
  doctor_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_emr_patient (patient_id),
  INDEX idx_emr_doctor (doctor_id)
);

CREATE TABLE IF NOT EXISTS consultations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  medical_record_id BIGINT NULL,
  patient_id BIGINT NOT NULL,
  doctor_id BIGINT NOT NULL,
  appointment_id BIGINT NULL,
  consultation_date DATE NOT NULL,
  chief_complaint TEXT,
  clinical_summary TEXT,
  follow_up_date DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  prescription_code VARCHAR(32) NOT NULL UNIQUE,
  medical_record_id BIGINT NULL,
  patient_id BIGINT NOT NULL,
  patient_code VARCHAR(32),
  patient_aadhaar_id VARCHAR(14),
  doctor_id BIGINT NOT NULL,
  doctor_nmc_reg_no VARCHAR(40),
  appointment_id BIGINT NULL,
  consultation_date DATE NOT NULL,
  diagnosis VARCHAR(255) NOT NULL,
  instructions TEXT,
  precautions TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE SET NULL,
  INDEX idx_rx_patient (patient_id)
);

CREATE TABLE IF NOT EXISTS prescription_medicines (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  prescription_id BIGINT NOT NULL,
  medicine_name VARCHAR(150) NOT NULL,
  dosage VARCHAR(80) NOT NULL,
  frequency VARCHAR(120) NOT NULL,
  duration VARCHAR(80) NOT NULL,
  notes VARCHAR(255),
  FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 6. BillingService Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  invoice_code VARCHAR(32) NOT NULL UNIQUE,
  patient_id BIGINT NOT NULL,
  appointment_id BIGINT NULL,
  doctor_id BIGINT NULL,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  cgst DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  sgst DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  tax DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  gstin VARCHAR(20) DEFAULT '29AABCM1234F1Z5',
  total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  balance_due DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status ENUM('PENDING','PARTIALLY_PAID','PAID','FAILED') NOT NULL DEFAULT 'PENDING',
  due_date DATE NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inv_patient (patient_id),
  INDEX idx_inv_status (status)
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'SERVICE',
  description VARCHAR(255) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  transaction_id VARCHAR(64) NOT NULL UNIQUE,
  invoice_id BIGINT NOT NULL,
  patient_id BIGINT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method ENUM('UPI','CASH','DEBIT_CARD','CREDIT_CARD','NET_BANKING','AYUSHMAN_PMJAY','INSURANCE_TPA') NOT NULL,
  status ENUM('PAID','PENDING','FAILED','PARTIALLY_PAID') NOT NULL DEFAULT 'PAID',
  reference_last4 VARCHAR(4) NULL,
  gateway_note VARCHAR(255),
  paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  INDEX idx_pay_invoice (invoice_id),
  INDEX idx_pay_patient (patient_id)
);

-- ----------------------------------------------------------------------------
-- 7. NotificationService & Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  patient_id BIGINT NULL,
  doctor_id BIGINT NULL,
  recipient_email VARCHAR(190),
  type VARCHAR(60) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  channel ENUM('IN_APP','EMAIL','SMS') NOT NULL DEFAULT 'IN_APP',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  delivery_status VARCHAR(40) DEFAULT 'DELIVERED',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT NULL,
  actor_role VARCHAR(50),
  service_name VARCHAR(80) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(64),
  details_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at)
);
