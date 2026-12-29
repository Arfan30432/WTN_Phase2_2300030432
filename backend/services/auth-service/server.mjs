import { PORTS, ROLES, SECURITY, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, getPagination, HttpError, startServiceServer } from '../../shared/http.mjs';
import { isInternalRequest, isValidEmail, isValidPhone, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateRandomToken, hashPassword, sha256Hex, signJwt, verifyJwt, verifyPassword } from '../../shared/crypto.mjs';
import { nowIso, runInTransaction } from '../../shared/db.mjs';
import { callService, fireNotification } from '../../shared/client.mjs';
import { assignRole, getAuthDb, getUserRoles, toPublicUser, writeAudit } from './db.mjs';

const db = getAuthDb();
const router = createRouter();

function issueTokenPair(userRow) {
  const roles = getUserRoles(db, userRow.id);
  const accessToken = signJwt(
    {
      sub: userRow.id,
      email: userRow.email,
      fullName: userRow.full_name,
      roles,
      patientId: userRow.patient_id,
      doctorId: userRow.doctor_id,
      type: 'access',
    },
    SECURITY.jwtSecret,
    SECURITY.jwtExpiresInSeconds
  );
  const refreshToken = signJwt(
    {
      sub: userRow.id,
      jti: generateRandomToken(12),
      type: 'refresh',
    },
    SECURITY.jwtRefreshSecret,
    SECURITY.jwtRefreshExpiresInSeconds
  );
  const expiresAt = new Date(Date.now() + SECURITY.jwtRefreshExpiresInSeconds * 1000).toISOString();
  db.prepare('INSERT INTO refresh_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    userRow.id,
    sha256Hex(refreshToken),
    expiresAt,
    nowIso()
  );
  return { accessToken, refreshToken, expiresIn: SECURITY.jwtExpiresInSeconds };
}

// Public patient self-registration (ALWAYS assigns PATIENT role only!)
router.post('/api/auth/register', async ({ body }) => {
  requireFields(body, ['fullName', 'email', 'password', 'phone']);
  const email = String(body.email).trim().toLowerCase();
  if (!isValidEmail(email)) {
    throw new HttpError(400, 'Please provide a valid email address', 'INVALID_EMAIL');
  }
  if (!isValidPhone(String(body.phone))) {
    throw new HttpError(400, 'Please provide a valid mobile number (10-15 digits)', 'INVALID_PHONE');
  }
  if (String(body.password).length < 6) {
    throw new HttpError(400, 'Password must be at least 6 characters', 'WEAK_PASSWORD');
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const ts = nowIso();
  const pwHash = hashPassword(body.password);
  const userId = runInTransaction(db, () => {
    const info = db
      .prepare(
        `INSERT INTO users (email, password_hash, full_name, phone, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      )
      .run(email, pwHash, String(body.fullName).trim(), String(body.phone).trim(), ts, ts);
    const id = Number(info.lastInsertRowid);
    assignRole(db, id, ROLES.PATIENT);
    return id;
  });

  // Create corresponding patient profile in PatientService via internal REST
  let patientRecord = null;
  try {
    const patientRes = await callService(`${SERVICE_URLS.patient}/api/patients`, {
      method: 'POST',
      body: {
        userId,
        fullName: String(body.fullName).trim(),
        email,
        phone: String(body.phone).trim(),
        dateOfBirth: body.dateOfBirth || '1995-01-01',
        gender: body.gender || 'OTHER',
        address: body.address || '',
        bloodGroup: body.bloodGroup || null,
        emergencyContactName: body.emergencyContactName || body.emergencyContact || '',
        emergencyContactPhone: body.emergencyContactPhone || body.emergencyContact || String(body.phone).trim(),
        emergencyContactRelation: body.emergencyContactRelation || 'Family',
      },
    });
    patientRecord = patientRes?.data || patientRes;
    if (patientRecord?.id) {
      db.prepare('UPDATE users SET patient_id = ?, updated_at = ? WHERE id = ?').run(patientRecord.id, nowIso(), userId);
    }
  } catch (err) {
    console.error('[auth-service] Patient profile sync failed:', err.message);
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const tokens = issueTokenPair(userRow);

  writeAudit(db, {
    actorUserId: userId,
    actorRole: ROLES.PATIENT,
    serviceName: 'auth-service',
    action: 'REGISTER_PATIENT',
    entityType: 'USER',
    entityId: userId,
    details: { email, patientCode: patientRecord?.patientCode },
  });

  fireNotification({
    userId,
    patientId: patientRecord?.id || null,
    recipientEmail: email,
    type: 'WELCOME',
    title: 'Welcome to MediCare HMS',
    message: `Your patient account (${patientRecord?.patientCode || 'registered'}) is ready. You can now search doctors and book appointments online.`,
  });

  return {
    message: 'Registration successful',
    ...tokens,
    user: toPublicUser(db, userRow),
    patient: patientRecord,
  };
});

// Login
router.post('/api/auth/login', async ({ body }) => {
  requireFields(body, ['email', 'password']);
  const email = String(body.email).trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow || !verifyPassword(body.password, userRow.password_hash)) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (!userRow.is_active) {
    throw new HttpError(403, 'This account has been deactivated. Contact the administrator.', 'ACCOUNT_DISABLED');
  }

  db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(nowIso(), nowIso(), userRow.id);
  const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id);
  const tokens = issueTokenPair(refreshed);
  const roles = getUserRoles(db, refreshed.id);

  writeAudit(db, {
    actorUserId: refreshed.id,
    actorRole: roles[0] || null,
    serviceName: 'auth-service',
    action: 'LOGIN',
    entityType: 'USER',
    entityId: refreshed.id,
    details: { email },
  });

  return {
    ...tokens,
    user: toPublicUser(db, refreshed),
  };
});

// Logout (revokes refresh token)
router.post('/api/auth/logout', async ({ body }) => {
  if (body?.refreshToken) {
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?').run(sha256Hex(body.refreshToken));
  }
  return { message: 'Logged out successfully' };
});

// Refresh JWT
router.post('/api/auth/refresh', async ({ body }) => {
  requireFields(body, ['refreshToken']);
  const payload = verifyJwt(body.refreshToken, SECURITY.jwtRefreshSecret);
  if (!payload || payload.type !== 'refresh') {
    throw new HttpError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }
  const tokenHash = sha256Hex(body.refreshToken);
  const stored = db.prepare('SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked = 0').get(tokenHash);
  if (!stored || stored.expires_at < nowIso()) {
    throw new HttpError(401, 'Refresh token is expired or revoked', 'INVALID_REFRESH_TOKEN');
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!userRow || !userRow.is_active) {
    throw new HttpError(401, 'User account not active', 'ACCOUNT_DISABLED');
  }
  db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?').run(stored.id);
  const tokens = issueTokenPair(userRow);
  return {
    ...tokens,
    user: toPublicUser(db, userRow),
  };
});

// Get authenticated profile
router.get('/api/auth/profile', async ({ req }) => {
  const auth = requireAuth(req);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(auth.userId);
  if (!userRow) throw new HttpError(404, 'User not found', 'NOT_FOUND');
  return { data: toPublicUser(db, userRow) };
});

// Update authenticated user profile basics (name, phone)
router.put('/api/auth/profile', async ({ req, body }) => {
  const auth = requireAuth(req);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(auth.userId);
  if (!userRow) throw new HttpError(404, 'User not found', 'NOT_FOUND');
  const fullName = body.fullName ? String(body.fullName).trim() : userRow.full_name;
  const phone = body.phone !== undefined ? String(body.phone).trim() : userRow.phone;
  if (phone && !isValidPhone(phone)) {
    throw new HttpError(400, 'Please provide a valid phone number', 'INVALID_PHONE');
  }
  db.prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?').run(fullName, phone, nowIso(), auth.userId);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(auth.userId);
  return { data: toPublicUser(db, updated), message: 'Profile updated' };
});

// Change password
router.post('/api/auth/change-password', async ({ req, body }) => {
  const auth = requireAuth(req);
  requireFields(body, ['currentPassword', 'newPassword']);
  if (String(body.newPassword).length < 6) {
    throw new HttpError(400, 'New password must be at least 6 characters', 'WEAK_PASSWORD');
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(auth.userId);
  if (!userRow || !verifyPassword(body.currentPassword, userRow.password_hash)) {
    throw new HttpError(400, 'Current password is incorrect', 'INVALID_PASSWORD');
  }
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(body.newPassword), nowIso(), auth.userId);
  writeAudit(db, {
    actorUserId: auth.userId,
    actorRole: auth.roles[0] || null,
    serviceName: 'auth-service',
    action: 'CHANGE_PASSWORD',
    entityType: 'USER',
    entityId: auth.userId,
  });
  return { message: 'Password updated successfully' };
});

// Forgot password (demo-friendly: creates reset token & returns simulated token hint)
router.post('/api/auth/forgot-password', async ({ body }) => {
  requireFields(body, ['email']);
  const email = String(body.email).trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow) {
    return { message: 'If an account matches that email, a password reset link has been sent.' };
  }
  const rawToken = generateRandomToken(16);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    userRow.id,
    sha256Hex(rawToken),
    expiresAt,
    nowIso()
  );
  fireNotification({
    userId: userRow.id,
    recipientEmail: email,
    type: 'PASSWORD_RESET',
    title: 'Password Reset Requested',
    message: 'A password reset request was created for your MediCare HMS account. It expires in 30 minutes.',
    channel: 'EMAIL',
  });
  return {
    message: 'Password reset instructions generated (demo mode).',
    demoResetToken: rawToken,
    expiresAt,
  };
});

// Complete password reset
router.post('/api/auth/reset-password', async ({ body }) => {
  requireFields(body, ['token', 'newPassword']);
  if (String(body.newPassword).length < 6) {
    throw new HttpError(400, 'Password must be at least 6 characters', 'WEAK_PASSWORD');
  }
  const tokenHash = sha256Hex(body.token);
  const reset = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0').get(tokenHash);
  if (!reset || reset.expires_at < nowIso()) {
    throw new HttpError(400, 'Reset token is invalid or expired', 'INVALID_RESET_TOKEN');
  }
  runInTransaction(db, () => {
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(body.newPassword), nowIso(), reset.user_id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(reset.id);
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?').run(reset.user_id);
  });
  return { message: 'Password reset successfully. Please log in.' };
});

// Admin: list users
router.get('/api/auth/users', async ({ req, query }) => {
  requireRoles(req, ROLES.ADMIN);
  const search = (query.get('search') || '').trim().toLowerCase();
  const roleFilter = (query.get('role') || '').trim().toUpperCase();
  const { page, limit, offset } = getPagination(query, 20, 100);

  let rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
  let users = rows.map((r) => toPublicUser(db, r));
  if (search) {
    users = users.filter((u) => u.fullName.toLowerCase().includes(search) || u.email.toLowerCase().includes(search));
  }
  if (roleFilter) {
    users = users.filter((u) => u.roles.includes(roleFilter));
  }
  const total = users.length;
  return {
    data: users.slice(offset, offset + limit),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
});

// Admin or Internal: create user with explicit role
router.post('/api/auth/users', async ({ req, body }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  requireFields(body, ['fullName', 'email', 'password', 'role']);
  const email = String(body.email).trim().toLowerCase();
  const roleName = String(body.role).toUpperCase();
  if (!Object.values(ROLES).includes(roleName)) {
    throw new HttpError(400, 'Invalid role specified', 'INVALID_ROLE');
  }
  if (!isValidEmail(email)) throw new HttpError(400, 'Invalid email', 'INVALID_EMAIL');
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) throw new HttpError(409, 'Email already in use', 'EMAIL_EXISTS');

  const ts = nowIso();
  const userId = runInTransaction(db, () => {
    const info = db
      .prepare(
        `INSERT INTO users (email, password_hash, full_name, phone, is_active, patient_id, doctor_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
      )
      .run(
        email,
        hashPassword(body.password),
        String(body.fullName).trim(),
        body.phone ? String(body.phone).trim() : null,
        body.patientId ?? null,
        body.doctorId ?? null,
        ts,
        ts
      );
    const id = Number(info.lastInsertRowid);
    assignRole(db, id, roleName);
    return id;
  });

  writeAudit(db, {
    actorUserId: actor.userId,
    actorRole: actor.roles[0] || 'INTERNAL',
    serviceName: 'auth-service',
    action: 'CREATE_USER',
    entityType: 'USER',
    entityId: userId,
    details: { email, role: roleName },
  });

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return { data: toPublicUser(db, userRow), message: 'User created' };
});

// Admin: toggle user active status / link patientId or doctorId
router.put('/api/auth/users/:id', async ({ req, params, body }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  const id = Number(params.id);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!userRow) throw new HttpError(404, 'User not found', 'NOT_FOUND');

  const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : userRow.is_active;
  const fullName = body.fullName ? String(body.fullName).trim() : userRow.full_name;
  const phone = body.phone !== undefined ? String(body.phone).trim() : userRow.phone;
  const patientId = body.patientId !== undefined ? body.patientId : userRow.patient_id;
  const doctorId = body.doctorId !== undefined ? body.doctorId : userRow.doctor_id;

  runInTransaction(db, () => {
    db.prepare(
      'UPDATE users SET full_name = ?, phone = ?, is_active = ?, patient_id = ?, doctor_id = ?, updated_at = ? WHERE id = ?'
    ).run(fullName, phone, isActive, patientId, doctorId, nowIso(), id);

    if (body.role && Object.values(ROLES).includes(String(body.role).toUpperCase())) {
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(id);
      assignRole(db, id, String(body.role).toUpperCase());
    }
  });

  writeAudit(db, {
    actorUserId: actor.userId,
    actorRole: actor.roles[0] || 'INTERNAL',
    serviceName: 'auth-service',
    action: 'UPDATE_USER',
    entityType: 'USER',
    entityId: id,
    details: { isActive: Boolean(isActive), role: body.role || null },
  });

  return { data: toPublicUser(db, db.prepare('SELECT * FROM users WHERE id = ?').get(id)) };
});

// Internal: link patient_id / doctor_id to existing user
router.post('/api/auth/internal/link-profile', async ({ req, body }) => {
  if (!isInternalRequest(req)) {
    throw new HttpError(403, 'Internal endpoint only', 'FORBIDDEN');
  }
  const { userId, patientId, doctorId } = body;
  if (!userId) throw new HttpError(400, 'userId required', 'VALIDATION_ERROR');
  if (patientId !== undefined) {
    db.prepare('UPDATE users SET patient_id = ?, updated_at = ? WHERE id = ?').run(patientId, nowIso(), userId);
  }
  if (doctorId !== undefined) {
    db.prepare('UPDATE users SET doctor_id = ?, updated_at = ? WHERE id = ?').run(doctorId, nowIso(), userId);
  }
  return { ok: true };
});

// Internal or Admin: create audit log
router.post('/api/auth/audit-logs', async ({ req, body }) => {
  if (!isInternalRequest(req)) {
    requireRoles(req, ROLES.ADMIN);
  }
  writeAudit(db, body);
  return { ok: true };
});

// Admin: read audit logs
router.get('/api/auth/audit-logs', async ({ req, query }) => {
  requireRoles(req, ROLES.ADMIN);
  const { page, limit, offset } = getPagination(query, 30, 100);
  const serviceFilter = (query.get('service') || '').trim();
  let rows;
  let total;
  if (serviceFilter) {
    total = db.prepare('SELECT COUNT(*) as cnt FROM audit_logs WHERE service_name = ?').get(serviceFilter).cnt;
    rows = db.prepare('SELECT * FROM audit_logs WHERE service_name = ? ORDER BY id DESC LIMIT ? OFFSET ?').all(serviceFilter, limit, offset);
  } else {
    total = db.prepare('SELECT COUNT(*) as cnt FROM audit_logs').get().cnt;
    rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ? OFFSET ?').all(limit, offset);
  }
  return {
    data: rows.map((r) => ({
      id: r.id,
      actorUserId: r.actor_user_id,
      actorRole: r.actor_role,
      serviceName: r.service_name,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      details: r.details_json ? JSON.parse(r.details_json) : {},
      createdAt: r.created_at,
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
});

startServiceServer({ name: 'auth-service', port: PORTS.auth, router });
