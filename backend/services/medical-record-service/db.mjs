import { openDatabase } from '../../shared/db.mjs';

export function getMedicalRecordDb() {
  const db = openDatabase('medical-records.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS medical_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_code TEXT NOT NULL UNIQUE,
      patient_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      doctor_id INTEGER NOT NULL,
      doctor_name TEXT NOT NULL,
      appointment_id INTEGER,
      consultation_date TEXT NOT NULL,
      symptoms TEXT,
      diagnosis TEXT NOT NULL,
      treatment TEXT,
      allergies TEXT,
      vitals_json TEXT,
      doctor_notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medical_record_id INTEGER,
      patient_id INTEGER NOT NULL,
      doctor_id INTEGER NOT NULL,
      appointment_id INTEGER,
      consultation_date TEXT NOT NULL,
      chief_complaint TEXT,
      clinical_summary TEXT,
      follow_up_date TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_code TEXT NOT NULL UNIQUE,
      medical_record_id INTEGER,
      patient_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      patient_code TEXT,
      patient_aadhaar_id TEXT,
      doctor_id INTEGER NOT NULL,
      doctor_name TEXT NOT NULL,
      doctor_nmc_reg_no TEXT,
      doctor_qualification TEXT,
      department_name TEXT,
      appointment_id INTEGER,
      consultation_date TEXT NOT NULL,
      diagnosis TEXT NOT NULL,
      instructions TEXT,
      precautions TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS prescription_medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL,
      medicine_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      frequency TEXT NOT NULL,
      duration TEXT NOT NULL,
      notes TEXT,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS record_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      changed_by_user_id INTEGER,
      changed_by_name TEXT,
      snapshot_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_emr_patient ON medical_records(patient_id);
    CREATE INDEX IF NOT EXISTS idx_emr_doctor ON medical_records(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_rx_patient ON prescriptions(patient_id);
    CREATE INDEX IF NOT EXISTS idx_rx_doctor ON prescriptions(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_rec_audit ON record_audit_logs(entity_type, entity_id);
  `);

  const rxCols = new Set(db.prepare('PRAGMA table_info(prescriptions)').all().map((c) => c.name));
  if (!rxCols.has('patient_aadhaar_id')) db.exec('ALTER TABLE prescriptions ADD COLUMN patient_aadhaar_id TEXT;');
  if (!rxCols.has('doctor_nmc_reg_no')) db.exec('ALTER TABLE prescriptions ADD COLUMN doctor_nmc_reg_no TEXT;');
  return db;
}

export function formatMedicalRecord(db, row) {
  if (!row) return null;
  const auditTrail = db
    .prepare("SELECT * FROM record_audit_logs WHERE entity_type = 'MEDICAL_RECORD' AND entity_id = ? ORDER BY id DESC")
    .all(row.id)
    .map((a) => ({
      id: a.id,
      action: a.action,
      changedByName: a.changed_by_name || 'Staff',
      snapshot: a.snapshot_json ? JSON.parse(a.snapshot_json) : null,
      createdAt: a.created_at,
    }));

  return {
    id: row.id,
    recordCode: row.record_code,
    patientId: row.patient_id,
    patientName: row.patient_name,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    appointmentId: row.appointment_id,
    consultationDate: row.consultation_date,
    symptoms: row.symptoms || '',
    diagnosis: row.diagnosis,
    treatment: row.treatment || '',
    allergies: row.allergies || '',
    vitals: row.vitals_json ? JSON.parse(row.vitals_json) : {},
    doctorNotes: row.doctor_notes || '',
    auditTrail,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatPrescription(db, row) {
  if (!row) return null;
  const medicines = db
    .prepare('SELECT * FROM prescription_medicines WHERE prescription_id = ? ORDER BY id ASC')
    .all(row.id)
    .map((m) => ({
      id: m.id,
      medicineName: m.medicine_name,
      dosage: m.dosage,
      frequency: m.frequency,
      duration: m.duration,
      notes: m.notes || '',
    }));

  const auditTrail = db
    .prepare("SELECT * FROM record_audit_logs WHERE entity_type = 'PRESCRIPTION' AND entity_id = ? ORDER BY id DESC")
    .all(row.id)
    .map((a) => ({
      id: a.id,
      action: a.action,
      changedByName: a.changed_by_name || 'Doctor',
      snapshot: a.snapshot_json ? JSON.parse(a.snapshot_json) : null,
      createdAt: a.created_at,
    }));

  return {
    id: row.id,
    prescriptionCode: row.prescription_code,
    medicalRecordId: row.medical_record_id,
    patientId: row.patient_id,
    patientName: row.patient_name,
    patientCode: row.patient_code || '',
    patientAadhaarId: row.patient_aadhaar_id || '',
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    doctorNmcRegNo: row.doctor_nmc_reg_no || '',
    doctorQualification: row.doctor_qualification || '',
    departmentName: row.department_name || '',
    appointmentId: row.appointment_id,
    consultationDate: row.consultation_date,
    diagnosis: row.diagnosis,
    instructions: row.instructions || '',
    precautions: row.precautions || '',
    medicines,
    auditTrail,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
