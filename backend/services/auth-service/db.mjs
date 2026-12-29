import { openDatabase, nowIso } from '../../shared/db.mjs';

export function getAuthDb() {
  const db = openDatabase('auth.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      patient_id INTEGER,
      doctor_id INTEGER,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      user_id INTEGER NOT NULL,
      role_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, role_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_role TEXT,
      service_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
  `);

  const roles = [
    ['ADMIN', 'Hospital Administrator with full system access'],
    ['DOCTOR', 'Medical Practitioner managing schedules, EMR, and prescriptions'],
    ['PATIENT', 'Registered Patient accessing bookings, records, and bills'],
    ['RECEPTIONIST', 'Front desk staff handling registration, bookings, and check-ins'],
    ['BILLING_STAFF', 'Finance staff managing invoices, payments, and billing reports'],
  ];
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name, description, created_at) VALUES (?, ?, ?)');
  const ts = nowIso();
  for (const [name, desc] of roles) {
    insertRole.run(name, desc, ts);
  }

  return db;
}

export function getUserRoles(db, userId) {
  return db
    .prepare(
      `SELECT r.name FROM roles r
       JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ?
       ORDER BY r.name`
    )
    .all(userId)
    .map((r) => r.name);
}

export function toPublicUser(db, row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    isActive: Boolean(row.is_active),
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    roles: getUserRoles(db, row.id),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function assignRole(db, userId, roleName) {
  const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName);
  if (!role) return false;
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, role.id);
  return true;
}

export function writeAudit(db, { actorUserId = null, actorRole = null, serviceName, action, entityType, entityId = null, details = {} }) {
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, actor_role, service_name, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(actorUserId, actorRole, serviceName, action, entityType, entityId !== null ? String(entityId) : null, JSON.stringify(details), nowIso());
}
