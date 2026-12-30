import { openDatabase } from '../../shared/db.mjs';

export function getDoctorDb() {
  const db = openDatabase('doctors.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      icon TEXT DEFAULT 'Stethoscope',
      location TEXT,
      phone TEXT,
      services_json TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_code TEXT NOT NULL UNIQUE,
      nmc_reg_no TEXT,
      user_id INTEGER UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      qualification TEXT NOT NULL,
      specialization TEXT NOT NULL,
      department_id INTEGER NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 1,
      consultation_fee REAL NOT NULL DEFAULT 500,
      bio TEXT,
      languages TEXT,
      room_number TEXT,
      avatar_url TEXT,
      availability_status TEXT NOT NULL DEFAULT 'AVAILABLE',
      is_active INTEGER NOT NULL DEFAULT 1,
      rating REAL NOT NULL DEFAULT 4.8,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (department_id) REFERENCES departments(id)
    );

    CREATE TABLE IF NOT EXISTS doctor_departments (
      doctor_id INTEGER NOT NULL,
      department_id INTEGER NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (doctor_id, department_id),
      FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS doctor_availability (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      day_of_week INTEGER NOT NULL,
      is_working INTEGER NOT NULL DEFAULT 1,
      start_time TEXT NOT NULL DEFAULT '09:00',
      end_time TEXT NOT NULL DEFAULT '17:00',
      break_start TEXT DEFAULT '13:00',
      break_end TEXT DEFAULT '14:00',
      slot_duration_minutes INTEGER NOT NULL DEFAULT 30,
      updated_at TEXT NOT NULL,
      UNIQUE(doctor_id, day_of_week),
      FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS doctor_blocked_dates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      blocked_date TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(doctor_id, blocked_date),
      FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_doctors_dept ON doctors(department_id);
    CREATE INDEX IF NOT EXISTS idx_doctors_spec ON doctors(specialization);
    CREATE INDEX IF NOT EXISTS idx_avail_doc ON doctor_availability(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_blocked_doc_date ON doctor_blocked_dates(doctor_id, blocked_date);
  `);

  const docCols = new Set(db.prepare('PRAGMA table_info(doctors)').all().map((c) => c.name));
  if (!docCols.has('nmc_reg_no')) {
    db.exec('ALTER TABLE doctors ADD COLUMN nmc_reg_no TEXT;');
  }
  return db;
}

export function formatDepartment(db, row) {
  if (!row) return null;
  const doctorCount = db
    .prepare('SELECT COUNT(*) as cnt FROM doctors WHERE department_id = ? AND is_active = 1')
    .get(row.id).cnt;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description || '',
    icon: row.icon || 'Stethoscope',
    location: row.location || '',
    phone: row.phone || '',
    services: row.services_json ? JSON.parse(row.services_json) : [],
    doctorCount,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatDoctor(db, row) {
  if (!row) return null;
  const dept = db.prepare('SELECT id, name, slug FROM departments WHERE id = ?').get(row.department_id);
  const avail = db
    .prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY day_of_week ASC')
    .all(row.id);
  return {
    id: row.id,
    doctorCode: row.doctor_code,
    nmcRegNo: row.nmc_reg_no || '',
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    qualification: row.qualification,
    specialization: row.specialization,
    departmentId: row.department_id,
    departmentName: dept?.name || '',
    departmentSlug: dept?.slug || '',
    experienceYears: row.experience_years,
    consultationFee: Number(row.consultation_fee),
    bio: row.bio || '',
    languages: row.languages || 'English',
    roomNumber: row.room_number || '',
    avatarUrl: row.avatar_url || '',
    availabilityStatus: row.availability_status || 'AVAILABLE',
    rating: Number(row.rating || 4.8),
    isActive: Boolean(row.is_active),
    workingDays: avail.filter((a) => a.is_working).map((a) => a.day_of_week),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(total) {
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function generateDailySlots(scheduleRow) {
  if (!scheduleRow || !scheduleRow.is_working) return [];
  const start = toMinutes(scheduleRow.start_time);
  const end = toMinutes(scheduleRow.end_time);
  const step = Math.max(15, Number(scheduleRow.slot_duration_minutes || 30));
  const hasBreak = scheduleRow.break_start && scheduleRow.break_end;
  const bStart = hasBreak ? toMinutes(scheduleRow.break_start) : -1;
  const bEnd = hasBreak ? toMinutes(scheduleRow.break_end) : -1;

  const slots = [];
  for (let t = start; t + step <= end; t += step) {
    if (hasBreak && t < bEnd && t + step > bStart) {
      continue;
    }
    slots.push(fromMinutes(t));
  }
  return slots;
}
