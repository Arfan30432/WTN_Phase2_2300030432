import { PORTS, ROLES, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, getPagination, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, isValidEmail, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateCode } from '../../shared/crypto.mjs';
import { nowIso, runInTransaction } from '../../shared/db.mjs';
import { callService, fireAuditLog } from '../../shared/client.mjs';
import { formatDepartment, formatDoctor, generateDailySlots, getDoctorDb } from './db.mjs';

const db = getDoctorDb();
const router = createRouter();

function slugify(name) {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Public: list departments
router.get('/api/departments', async ({ query }) => {
  const search = (query.get('search') || '').trim().toLowerCase();
  let rows = db.prepare('SELECT * FROM departments WHERE is_active = 1 ORDER BY name ASC').all();
  let items = rows.map((r) => formatDepartment(db, r));
  if (search) {
    items = items.filter((d) => d.name.toLowerCase().includes(search) || d.description.toLowerCase().includes(search));
  }
  return { data: items };
});

// Public: department details with assigned doctors
router.get('/api/departments/:idOrSlug', async ({ params }) => {
  const key = params.idOrSlug;
  const row = /^\d+$/.test(key)
    ? db.prepare('SELECT * FROM departments WHERE id = ?').get(Number(key))
    : db.prepare('SELECT * FROM departments WHERE slug = ?').get(key);
  if (!row) throw new HttpError(404, 'Department not found', 'NOT_FOUND');

  const docs = db
    .prepare('SELECT * FROM doctors WHERE department_id = ? AND is_active = 1 ORDER BY full_name ASC')
    .all(row.id)
    .map((d) => formatDoctor(db, d));

  return {
    data: {
      ...formatDepartment(db, row),
      doctors: docs,
    },
  };
});

// Admin: create department
router.post('/api/departments', async ({ req, res, body }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  requireFields(body, ['name']);
  const name = String(body.name).trim();
  const slug = body.slug ? slugify(body.slug) : slugify(name);
  const exists = db.prepare('SELECT id FROM departments WHERE LOWER(name) = LOWER(?) OR slug = ?').get(name, slug);
  if (exists) throw new HttpError(409, 'Department already exists', 'DEPARTMENT_EXISTS');

  const ts = nowIso();
  const info = db
    .prepare(
      `INSERT INTO departments (name, slug, description, icon, location, phone, services_json, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run(
      name,
      slug,
      body.description || '',
      body.icon || 'Stethoscope',
      body.location || 'Main Building',
      body.phone || '',
      JSON.stringify(Array.isArray(body.services) ? body.services : []),
      ts,
      ts
    );

  const row = db.prepare('SELECT * FROM departments WHERE id = ?').get(Number(info.lastInsertRowid));
  fireAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.roles[0],
    serviceName: 'doctor-service',
    action: 'CREATE_DEPARTMENT',
    entityType: 'DEPARTMENT',
    entityId: row.id,
    details: { name },
  });

  res.statusCode = 201;
  return { data: formatDepartment(db, row), message: 'Department created successfully' };
});

// Admin: update department
router.put('/api/departments/:id', async ({ req, params, body }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM departments WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Department not found', 'NOT_FOUND');

  const name = body.name ? String(body.name).trim() : row.name;
  const slug = body.slug ? slugify(body.slug) : slugify(name);
  db.prepare(
    `UPDATE departments SET name = ?, slug = ?, description = ?, icon = ?, location = ?, phone = ?, services_json = ?, updated_at = ? WHERE id = ?`
  ).run(
    name,
    slug,
    body.description !== undefined ? body.description : row.description,
    body.icon || row.icon,
    body.location !== undefined ? body.location : row.location,
    body.phone !== undefined ? body.phone : row.phone,
    body.services !== undefined ? JSON.stringify(body.services) : row.services_json,
    nowIso(),
    id
  );

  fireAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.roles[0],
    serviceName: 'doctor-service',
    action: 'UPDATE_DEPARTMENT',
    entityType: 'DEPARTMENT',
    entityId: id,
    details: { name },
  });

  return { data: formatDepartment(db, db.prepare('SELECT * FROM departments WHERE id = ?').get(id)) };
});

// Admin: soft-delete department
router.delete('/api/departments/:id', async ({ req, params }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM departments WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Department not found', 'NOT_FOUND');
  const docCount = db.prepare('SELECT COUNT(*) as cnt FROM doctors WHERE department_id = ? AND is_active = 1').get(id).cnt;
  if (docCount > 0) {
    throw new HttpError(400, 'Reassign active doctors before deleting this department', 'DEPARTMENT_HAS_DOCTORS');
  }
  db.prepare('UPDATE departments SET is_active = 0, updated_at = ? WHERE id = ?').run(nowIso(), id);
  fireAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.roles[0],
    serviceName: 'doctor-service',
    action: 'DELETE_DEPARTMENT',
    entityType: 'DEPARTMENT',
    entityId: id,
  });
  return { message: 'Department deactivated' };
});

// Public: list/search/filter doctors
router.get('/api/doctors', async ({ query }) => {
  const search = (query.get('search') || '').trim();
  const departmentId = query.get('departmentId');
  const specialization = (query.get('specialization') || '').trim();
  const includeInactive = query.get('includeInactive') === 'true';
  const { page, limit, offset } = getPagination(query, 20, 100);

  const clauses = [];
  const args = [];
  if (!includeInactive) clauses.push('d.is_active = 1');
  if (search) {
    clauses.push('(d.full_name LIKE ? OR d.specialization LIKE ? OR d.qualification LIKE ? OR dep.name LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q, q);
  }
  if (departmentId) {
    clauses.push('d.department_id = ?');
    args.push(Number(departmentId));
  }
  if (specialization) {
    clauses.push('LOWER(d.specialization) LIKE LOWER(?)');
    args.push(`%${specialization}%`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const total = db
    .prepare(`SELECT COUNT(*) as cnt FROM doctors d JOIN departments dep ON dep.id = d.department_id ${where}`)
    .get(...args).cnt;
  const rows = db
    .prepare(`SELECT d.* FROM doctors d JOIN departments dep ON dep.id = d.department_id ${where} ORDER BY d.id ASC LIMIT ? OFFSET ?`)
    .all(...args, limit, offset);

  return {
    data: rows.map((r) => formatDoctor(db, r)),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
});

// Public: get doctor by ID
router.get('/api/doctors/:id', async ({ params }) => {
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');
  const schedule = db.prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY day_of_week ASC').all(id);
  const blockedDates = db.prepare('SELECT * FROM doctor_blocked_dates WHERE doctor_id = ? ORDER BY blocked_date ASC').all(id);
  return {
    data: {
      ...formatDoctor(db, row),
      availability: schedule.map((s) => ({
        id: s.id,
        dayOfWeek: s.day_of_week,
        isWorking: Boolean(s.is_working),
        startTime: s.start_time,
        endTime: s.end_time,
        breakStart: s.break_start,
        breakEnd: s.break_end,
        slotDurationMinutes: s.slot_duration_minutes,
      })),
      blockedDates: blockedDates.map((b) => ({
        id: b.id,
        blockedDate: b.blocked_date,
        reason: b.reason || '',
      })),
    },
  };
});

// Admin: add doctor
router.post('/api/doctors', async ({ req, res, body }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  requireFields(body, ['fullName', 'email', 'qualification', 'specialization', 'departmentId', 'consultationFee']);
  const email = String(body.email).trim().toLowerCase();
  if (!isValidEmail(email)) throw new HttpError(400, 'Invalid email address', 'INVALID_EMAIL');

  const dept = db.prepare('SELECT id FROM departments WHERE id = ? AND is_active = 1').get(Number(body.departmentId));
  if (!dept) throw new HttpError(400, 'Selected department does not exist', 'INVALID_DEPARTMENT');

  const exists = db.prepare('SELECT id FROM doctors WHERE email = ?').get(email);
  if (exists) throw new HttpError(409, 'Doctor with this email already exists', 'EMAIL_EXISTS');

  const ts = nowIso();
  const doctorId = runInTransaction(db, () => {
    const nextNum = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM doctors').get().nextId;
    const code = generateCode('DOC', nextNum, 4);
    const info = db
      .prepare(
        `INSERT INTO doctors (doctor_code, nmc_reg_no, user_id, full_name, email, phone, qualification, specialization, department_id, experience_years, consultation_fee, bio, languages, room_number, avatar_url, availability_status, is_active, rating, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    )
    .run(
      code,
      body.nmcRegNo || `NMC-${String(nextNum).padStart(5, '0')}`,
      body.userId ?? null,
      String(body.fullName).trim(),
      email,
      body.phone || '',
      String(body.qualification).trim(),
      String(body.specialization).trim(),
      Number(body.departmentId),
      Number(body.experienceYears || 1),
      Number(body.consultationFee),
      body.bio || '',
      body.languages || 'English, Hindi',
      body.roomNumber || '',
      body.avatarUrl || '',
      body.availabilityStatus || 'AVAILABLE',
      Number(body.rating || 4.8),
      ts,
      ts
    );
    const id = Number(info.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO doctor_departments (doctor_id, department_id, is_primary) VALUES (?, ?, 1)').run(
      id,
      Number(body.departmentId)
    );
    // Default Mon-Sat schedule
    const insAvail = db.prepare(
      `INSERT INTO doctor_availability (doctor_id, day_of_week, is_working, start_time, end_time, break_start, break_end, slot_duration_minutes, updated_at)
       VALUES (?, ?, ?, '09:00', '17:00', '13:00', '14:00', 30, ?)`
    );
    for (let day = 0; day <= 6; day++) {
      insAvail.run(id, day, day === 0 ? 0 : 1, ts);
    }
    return id;
  });

  // Optional: also create login account if password supplied
  if (body.password && String(body.password).length >= 6) {
    try {
      const authRes = await callService(`${SERVICE_URLS.auth}/api/auth/users`, {
        method: 'POST',
        body: {
          fullName: String(body.fullName).trim(),
          email,
          phone: body.phone || '',
          password: body.password,
          role: ROLES.DOCTOR,
          doctorId,
        },
      });
      if (authRes?.data?.id) {
        db.prepare('UPDATE doctors SET user_id = ? WHERE id = ?').run(authRes.data.id, doctorId);
      }
    } catch (err) {
      console.error('[doctor-service] Could not create auth account for doctor:', err.message);
    }
  }

  const row = db.prepare('SELECT * FROM doctors WHERE id = ?').get(doctorId);
  fireAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.roles[0],
    serviceName: 'doctor-service',
    action: 'CREATE_DOCTOR',
    entityType: 'DOCTOR',
    entityId: doctorId,
    details: { fullName: row.full_name, departmentId: row.department_id },
  });

  res.statusCode = 201;
  return { data: formatDoctor(db, row), message: 'Doctor added successfully' };
});

// Admin (or Doctor self-update for bio/status): update doctor
router.put('/api/doctors/:id', async ({ req, params, body }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');

  const isAdmin = hasRole(user, ROLES.ADMIN);
  const isSelfDoctor = hasRole(user, ROLES.DOCTOR) && (row.user_id === user.userId || user.doctorId === id);
  if (!user.isInternal && !isAdmin && !isSelfDoctor) {
    throw new HttpError(403, 'Not authorized to update this doctor profile', 'FORBIDDEN');
  }

  const deptId = isAdmin && body.departmentId ? Number(body.departmentId) : row.department_id;
  if (isAdmin && body.avatarUrl && typeof body.avatarUrl === 'string' && body.avatarUrl.length > 2_500_000) {
    throw new HttpError(400, 'Image payload too large (max ~1.8 MB)', 'IMAGE_TOO_LARGE');
  }

  db.prepare(
    `UPDATE doctors SET
      full_name = ?, nmc_reg_no = ?, phone = ?, qualification = ?, specialization = ?, department_id = ?,
      experience_years = ?, consultation_fee = ?, bio = ?, languages = ?, room_number = ?,
      avatar_url = ?, availability_status = ?, is_active = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    isAdmin && body.fullName ? String(body.fullName).trim() : row.full_name,
    isAdmin && body.nmcRegNo !== undefined ? body.nmcRegNo : row.nmc_reg_no,
    body.phone !== undefined ? body.phone : row.phone,
    isAdmin && body.qualification ? body.qualification : row.qualification,
    isAdmin && body.specialization ? body.specialization : row.specialization,
    deptId,
    isAdmin && body.experienceYears !== undefined ? Number(body.experienceYears) : row.experience_years,
    isAdmin && body.consultationFee !== undefined ? Number(body.consultationFee) : row.consultation_fee,
    body.bio !== undefined ? body.bio : row.bio,
    body.languages !== undefined ? body.languages : row.languages,
    isAdmin && body.roomNumber !== undefined ? body.roomNumber : row.room_number,
    body.avatarUrl !== undefined ? body.avatarUrl : row.avatar_url,
    body.availabilityStatus || row.availability_status,
    isAdmin && body.isActive !== undefined ? (body.isActive ? 1 : 0) : row.is_active,
    nowIso(),
    id
  );

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'doctor-service',
    action: 'UPDATE_DOCTOR',
    entityType: 'DOCTOR',
    entityId: id,
  });

  return { data: formatDoctor(db, db.prepare('SELECT * FROM doctors WHERE id = ?').get(id)), message: 'Doctor profile updated' };
});

// Admin: upload doctor photo (validated data URL)
router.post('/api/doctors/:id/photo', async ({ req, params, body }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');

  if (!hasRole(user, ROLES.ADMIN) && !(hasRole(user, ROLES.DOCTOR) && (row.user_id === user.userId || user.doctorId === id))) {
    throw new HttpError(403, 'Not authorized', 'FORBIDDEN');
  }
  const dataUrl = String(body.dataUrl || '');
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,/.test(dataUrl)) {
    throw new HttpError(400, 'Only PNG, JPEG, or WebP images are supported', 'INVALID_IMAGE');
  }
  if (dataUrl.length > 2_500_000) {
    throw new HttpError(400, 'Image exceeds 1.8 MB limit', 'IMAGE_TOO_LARGE');
  }
  db.prepare('UPDATE doctors SET avatar_url = ?, updated_at = ? WHERE id = ?').run(dataUrl, nowIso(), id);
  return { data: formatDoctor(db, db.prepare('SELECT * FROM doctors WHERE id = ?').get(id)), message: 'Photo updated' };
});

// Admin: deactivate doctor
router.delete('/api/doctors/:id', async ({ req, params }) => {
  const actor = requireRoles(req, ROLES.ADMIN);
  const id = Number(params.id);
  db.prepare('UPDATE doctors SET is_active = 0, availability_status = ?, updated_at = ? WHERE id = ?').run('OFFLINE', nowIso(), id);
  fireAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.roles[0],
    serviceName: 'doctor-service',
    action: 'DEACTIVATE_DOCTOR',
    entityType: 'DOCTOR',
    entityId: id,
  });
  return { message: 'Doctor deactivated' };
});

// Public: get doctor availability & optional computed slots for ?date=YYYY-MM-DD
router.get('/api/doctors/:id/availability', async ({ params, query }) => {
  const id = Number(params.id);
  const doc = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!doc) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');

  const weekly = db.prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY day_of_week ASC').all(id);
  const blocked = db.prepare('SELECT * FROM doctor_blocked_dates WHERE doctor_id = ? ORDER BY blocked_date ASC').all(id);
  const dateStr = query.get('date');

  let availableSlots = [];
  let isBlocked = false;
  let blockedReason = null;

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const blockedRow = blocked.find((b) => b.blocked_date === dateStr);
    if (blockedRow) {
      isBlocked = true;
      blockedReason = blockedRow.reason || 'Doctor unavailable on this date';
    } else {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const daySchedule = weekly.find((w) => w.day_of_week === dayOfWeek);
      const rawSlots = generateDailySlots(daySchedule);

      // Query AppointmentService to exclude already-booked slots
      let booked = [];
      try {
        const res = await callService(`${SERVICE_URLS.appointment}/api/appointments/booked-slots?doctorId=${id}&date=${dateStr}`);
        booked = res?.bookedSlots || [];
      } catch {
        booked = [];
      }
      const bookedSet = new Set(booked);
      availableSlots = rawSlots.map((slot) => ({
        timeSlot: slot,
        available: !bookedSet.has(slot),
      }));
    }
  }

  return {
    data: {
      doctorId: id,
      doctorName: doc.full_name,
      availabilityStatus: doc.availability_status,
      weeklySchedule: weekly.map((s) => ({
        id: s.id,
        dayOfWeek: s.day_of_week,
        isWorking: Boolean(s.is_working),
        startTime: s.start_time,
        endTime: s.end_time,
        breakStart: s.break_start,
        breakEnd: s.break_end,
        slotDurationMinutes: s.slot_duration_minutes,
      })),
      blockedDates: blocked.map((b) => ({
        id: b.id,
        blockedDate: b.blocked_date,
        reason: b.reason || '',
      })),
      ...(dateStr ? { date: dateStr, isBlocked, blockedReason, slots: availableSlots } : {}),
    },
  };
});

// Doctor or Admin: update weekly schedule
router.put('/api/doctors/:id/availability', async ({ req, params, body }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR);
  const id = Number(params.id);
  const doc = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!doc) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');

  if (!hasRole(user, ROLES.ADMIN) && doc.user_id !== user.userId && user.doctorId !== id) {
    throw new HttpError(403, 'You can only edit your own schedule', 'FORBIDDEN');
  }

  const schedule = Array.isArray(body.weeklySchedule) ? body.weeklySchedule : [];
  if (schedule.length === 0) {
    throw new HttpError(400, 'weeklySchedule array is required', 'VALIDATION_ERROR');
  }

  const ts = nowIso();
  runInTransaction(db, () => {
    const upsert = db.prepare(
      `INSERT INTO doctor_availability (doctor_id, day_of_week, is_working, start_time, end_time, break_start, break_end, slot_duration_minutes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(doctor_id, day_of_week) DO UPDATE SET
         is_working = excluded.is_working,
         start_time = excluded.start_time,
         end_time = excluded.end_time,
         break_start = excluded.break_start,
         break_end = excluded.break_end,
         slot_duration_minutes = excluded.slot_duration_minutes,
         updated_at = excluded.updated_at`
    );
    for (const s of schedule) {
      upsert.run(
        id,
        Number(s.dayOfWeek),
        s.isWorking ? 1 : 0,
        s.startTime || '09:00',
        s.endTime || '17:00',
        s.breakStart || null,
        s.breakEnd || null,
        Math.max(15, Number(s.slotDurationMinutes || 30)),
        ts
      );
    }
    if (body.availabilityStatus) {
      db.prepare('UPDATE doctors SET availability_status = ?, updated_at = ? WHERE id = ?').run(body.availabilityStatus, ts, id);
    }
  });

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'doctor-service',
    action: 'UPDATE_AVAILABILITY',
    entityType: 'DOCTOR',
    entityId: id,
  });

  return { message: 'Doctor schedule updated successfully' };
});

// Doctor or Admin: block a holiday/leave date
router.post('/api/doctors/:id/blocked-dates', async ({ req, params, body }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR);
  const id = Number(params.id);
  const doc = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!doc) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');
  if (!hasRole(user, ROLES.ADMIN) && doc.user_id !== user.userId && user.doctorId !== id) {
    throw new HttpError(403, 'Not authorized', 'FORBIDDEN');
  }
  requireFields(body, ['blockedDate']);
  db.prepare(
    'INSERT OR REPLACE INTO doctor_blocked_dates (doctor_id, blocked_date, reason, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, String(body.blockedDate), body.reason || 'Unavailable / Holiday', nowIso());
  return { message: 'Date blocked successfully' };
});

// Doctor or Admin: remove blocked date
router.delete('/api/doctors/:id/blocked-dates/:dateId', async ({ req, params }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR);
  const id = Number(params.id);
  const doc = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
  if (!doc) throw new HttpError(404, 'Doctor not found', 'NOT_FOUND');
  if (!hasRole(user, ROLES.ADMIN) && doc.user_id !== user.userId && user.doctorId !== id) {
    throw new HttpError(403, 'Not authorized', 'FORBIDDEN');
  }
  db.prepare('DELETE FROM doctor_blocked_dates WHERE id = ? AND doctor_id = ?').run(Number(params.dateId), id);
  return { message: 'Blocked date removed' };
});

startServiceServer({ name: 'doctor-service', port: PORTS.doctor, router });
