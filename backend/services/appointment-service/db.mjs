import { openDatabase } from '../../shared/db.mjs';

export function getAppointmentDb() {
  const db = openDatabase('appointments.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_code TEXT NOT NULL UNIQUE,
      patient_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      patient_code TEXT,
      patient_email TEXT,
      doctor_id INTEGER NOT NULL,
      doctor_name TEXT NOT NULL,
      department_id INTEGER,
      department_name TEXT,
      consultation_fee REAL DEFAULT 0,
      appointment_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'CONFIRMED',
      reason TEXT,
      notes TEXT,
      booked_by_user_id INTEGER,
      booked_by_role TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Active slot lock table enforcing NO double-booking at the database level!
    CREATE TABLE IF NOT EXISTS appointment_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      appointment_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      appointment_id INTEGER NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      UNIQUE(doctor_id, appointment_date, time_slot),
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_apt_patient ON appointments(patient_id);
    CREATE INDEX IF NOT EXISTS idx_apt_doctor_date ON appointments(doctor_id, appointment_date);
    CREATE INDEX IF NOT EXISTS idx_apt_date_status ON appointments(appointment_date, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_slot_unique ON appointment_slots(doctor_id, appointment_date, time_slot);
  `);
  return db;
}

export function formatAppointment(row) {
  if (!row) return null;
  return {
    id: row.id,
    appointmentCode: row.appointment_code,
    patientId: row.patient_id,
    patientName: row.patient_name,
    patientCode: row.patient_code || '',
    patientEmail: row.patient_email || '',
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    departmentId: row.department_id,
    departmentName: row.department_name || '',
    consultationFee: Number(row.consultation_fee || 0),
    appointmentDate: row.appointment_date,
    timeSlot: row.time_slot,
    status: row.status,
    reason: row.reason || '',
    notes: row.notes || '',
    bookedByUserId: row.booked_by_user_id,
    bookedByRole: row.booked_by_role || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
