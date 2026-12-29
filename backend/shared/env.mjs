import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const DATA_DIR = path.resolve(ROOT_DIR, 'backend', 'data');

export const PORTS = {
  gateway: Number(process.env.GATEWAY_PORT || 8080),
  auth: Number(process.env.AUTH_SERVICE_PORT || 8081),
  patient: Number(process.env.PATIENT_SERVICE_PORT || 8082),
  doctor: Number(process.env.DOCTOR_SERVICE_PORT || 8083),
  appointment: Number(process.env.APPOINTMENT_SERVICE_PORT || 8084),
  medicalRecord: Number(process.env.MEDICAL_RECORD_SERVICE_PORT || 8085),
  billing: Number(process.env.BILLING_SERVICE_PORT || 8086),
  notification: Number(process.env.NOTIFICATION_SERVICE_PORT || 8087),
};

export const SERVICE_URLS = {
  auth: process.env.AUTH_SERVICE_URL || `http://127.0.0.1:${PORTS.auth}`,
  patient: process.env.PATIENT_SERVICE_URL || `http://127.0.0.1:${PORTS.patient}`,
  doctor: process.env.DOCTOR_SERVICE_URL || `http://127.0.0.1:${PORTS.doctor}`,
  appointment: process.env.APPOINTMENT_SERVICE_URL || `http://127.0.0.1:${PORTS.appointment}`,
  medicalRecord: process.env.MEDICAL_RECORD_SERVICE_URL || `http://127.0.0.1:${PORTS.medicalRecord}`,
  billing: process.env.BILLING_SERVICE_URL || `http://127.0.0.1:${PORTS.billing}`,
  notification: process.env.NOTIFICATION_SERVICE_URL || `http://127.0.0.1:${PORTS.notification}`,
};

export const SECURITY = {
  jwtSecret: process.env.JWT_SECRET || 'medicare-hms-jwt-dev-secret-change-in-production-2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'medicare-hms-refresh-dev-secret-change-in-production-2026',
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN_SECONDS || 3600),
  jwtRefreshExpiresInSeconds: Number(process.env.JWT_REFRESH_EXPIRES_IN_SECONDS || 604800),
  internalServiceKey: process.env.INTERNAL_SERVICE_KEY || 'medicare-hms-internal-mesh-key-change-in-production',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};

export const ROLES = {
  ADMIN: 'ADMIN',
  DOCTOR: 'DOCTOR',
  PATIENT: 'PATIENT',
  RECEPTIONIST: 'RECEPTIONIST',
  BILLING_STAFF: 'BILLING_STAFF',
};
