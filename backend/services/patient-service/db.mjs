import { openDatabase } from '../../shared/db.mjs';

export function getPatientDb() {
  const db = openDatabase('patients.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_code TEXT NOT NULL UNIQUE,
      user_id INTEGER UNIQUE,
      aadhaar_id TEXT,
      full_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      gender TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      address TEXT,
      city TEXT,
      state TEXT,
      pin_code TEXT,
      blood_group TEXT,
      insurance_scheme TEXT,
      allergies TEXT,
      medical_notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS patient_emergency_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL UNIQUE,
      contact_name TEXT,
      contact_phone TEXT,
      relationship TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_patients_code ON patients(patient_code);
    CREATE INDEX IF NOT EXISTS idx_patients_email ON patients(email);
    CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(full_name);
    CREATE INDEX IF NOT EXISTS idx_patients_user ON patients(user_id);
  `);

  // Safe schema migrations for existing SQLite databases
  const existingCols = new Set(db.prepare('PRAGMA table_info(patients)').all().map((c) => c.name));
  const additions = [
    ['aadhaar_id', 'TEXT'],
    ['city', 'TEXT'],
    ['state', 'TEXT'],
    ['pin_code', 'TEXT'],
    ['insurance_scheme', 'TEXT'],
  ];
  for (const [col, type] of additions) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE patients ADD COLUMN ${col} ${type};`);
    }
  }

  return db;
}

export function formatPatient(db, row) {
  if (!row) return null;
  const ec = db.prepare('SELECT * FROM patient_emergency_contacts WHERE patient_id = ?').get(row.id);
  return {
    id: row.id,
    patientCode: row.patient_code,
    userId: row.user_id,
    aadhaarId: row.aadhaar_id || '',
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    email: row.email,
    phone: row.phone,
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    pinCode: row.pin_code || '',
    bloodGroup: row.blood_group || '',
    insuranceScheme: row.insurance_scheme || '',
    allergies: row.allergies || '',
    medicalNotes: row.medical_notes || '',
    isActive: Boolean(row.is_active),
    emergencyContactName: ec?.contact_name || '',
    emergencyContactPhone: ec?.contact_phone || '',
    emergencyContactRelation: ec?.relationship || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
