import { PORTS, ROLES, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, getPagination, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateCode } from '../../shared/crypto.mjs';
import { nowIso, runInTransaction, todayDateString } from '../../shared/db.mjs';
import { callService, fireAuditLog, fireNotification } from '../../shared/client.mjs';
import { formatAppointment, getAppointmentDb } from './db.mjs';

const db = getAppointmentDb();
const router = createRouter();

const VALID_STATUSES = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED'];

function nextAppointmentCode() {
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM appointments').get();
  return generateCode('APT', row.nextId, 5);
}

// Public aggregate stats for landing page
router.get('/api/appointments/public-stats', async () => {
  const totalAppointments = db.prepare('SELECT COUNT(*) as cnt FROM appointments').get().cnt;
  const completedAppointments = db.prepare("SELECT COUNT(*) as cnt FROM appointments WHERE status = 'COMPLETED'").get().cnt;
  return { totalAppointments, completedAppointments };
});

// Internal/Public: booked slots for a doctor on a given date
router.get('/api/appointments/booked-slots', async ({ query }) => {
  const doctorId = Number(query.get('doctorId'));
  const date = query.get('date');
  if (!doctorId || !date) {
    throw new HttpError(400, 'doctorId and date are required', 'VALIDATION_ERROR');
  }
  const rows = db
    .prepare('SELECT time_slot FROM appointment_slots WHERE doctor_id = ? AND appointment_date = ? ORDER BY time_slot ASC')
    .all(doctorId, date);
  return { bookedSlots: rows.map((r) => r.time_slot) };
});

// Dashboard analytics stats
router.get('/api/appointments/stats', async ({ req, query }) => {
  const user = requireAuth(req);
  const today = todayDateString();
  const doctorFilter = user.roles.includes(ROLES.DOCTOR) && !hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST)
    ? user.doctorId
    : query.get('doctorId') ? Number(query.get('doctorId')) : null;

  const whereDoc = doctorFilter ? 'AND doctor_id = ?' : '';
  const argsDoc = doctorFilter ? [doctorFilter] : [];

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE 1=1 ${whereDoc}`).get(...argsDoc).cnt;
  const todayCount = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE appointment_date = ? ${whereDoc}`).get(today, ...argsDoc).cnt;
  const pending = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status = 'PENDING' ${whereDoc}`).get(...argsDoc).cnt;
  const confirmed = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status = 'CONFIRMED' ${whereDoc}`).get(...argsDoc).cnt;
  const checkedIn = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status = 'CHECKED_IN' ${whereDoc}`).get(...argsDoc).cnt;
  const completed = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status = 'COMPLETED' ${whereDoc}`).get(...argsDoc).cnt;
  const cancelled = db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status = 'CANCELLED' ${whereDoc}`).get(...argsDoc).cnt;

  const byDepartment = db
    .prepare(
      `SELECT COALESCE(department_name, 'General') as department, COUNT(*) as count
       FROM appointments
       WHERE status != 'CANCELLED' ${whereDoc}
       GROUP BY department_name
       ORDER BY count DESC`
    )
    .all(...argsDoc);

  const byDate = db
    .prepare(
      `SELECT appointment_date as date, COUNT(*) as total,
         SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed,
         SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled
       FROM appointments
       WHERE 1=1 ${whereDoc}
       GROUP BY appointment_date
       ORDER BY appointment_date ASC
       LIMIT 14`
    )
    .all(...argsDoc);

  return {
    today,
    total,
    todayCount,
    pending,
    confirmed,
    checkedIn,
    completed,
    cancelled,
    byDepartment,
    byDate,
  };
});

// List appointments (RBAC scoped)
router.get('/api/appointments', async ({ req, query }) => {
  const user = requireAuth(req);
  const { page, limit, offset } = getPagination(query, 25, 200);
  const clauses = [];
  const args = [];

  if (user.isInternal || hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF)) {
    if (query.get('patientId')) {
      clauses.push('patient_id = ?');
      args.push(Number(query.get('patientId')));
    }
    if (query.get('doctorId')) {
      clauses.push('doctor_id = ?');
      args.push(Number(query.get('doctorId')));
    }
  } else if (hasRole(user, ROLES.DOCTOR)) {
    if (!user.doctorId) throw new HttpError(403, 'Doctor profile not linked', 'FORBIDDEN');
    clauses.push('doctor_id = ?');
    args.push(user.doctorId);
    if (query.get('patientId')) {
      clauses.push('patient_id = ?');
      args.push(Number(query.get('patientId')));
    }
  } else if (hasRole(user, ROLES.PATIENT)) {
    if (!user.patientId) return { data: [], meta: { page, limit, total: 0, totalPages: 1 } };
    clauses.push('patient_id = ?');
    args.push(user.patientId);
  }

  if (query.get('status')) {
    clauses.push('status = ?');
    args.push(String(query.get('status')).toUpperCase());
  }
  if (query.get('date')) {
    clauses.push('appointment_date = ?');
    args.push(query.get('date'));
  }
  const search = (query.get('search') || '').trim();
  if (search) {
    clauses.push('(appointment_code LIKE ? OR patient_name LIKE ? OR doctor_name LIKE ? OR department_name LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM appointments ${where}`).get(...args).cnt;
  const rows = db
    .prepare(`SELECT * FROM appointments ${where} ORDER BY appointment_date DESC, time_slot ASC LIMIT ? OFFSET ?`)
    .all(...args, limit, offset);

  return {
    data: rows.map(formatAppointment),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
});

// Get appointment by ID
router.get('/api/appointments/:id', async ({ req, params }) => {
  const user = requireAuth(req);
  const row = db.prepare('SELECT * FROM appointments WHERE id = ?').get(Number(params.id));
  if (!row) throw new HttpError(404, 'Appointment not found', 'NOT_FOUND');

  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF)) {
    const allowedDoc = hasRole(user, ROLES.DOCTOR) && user.doctorId === row.doctor_id;
    const allowedPat = hasRole(user, ROLES.PATIENT) && user.patientId === row.patient_id;
    if (!allowedDoc && !allowedPat) {
      throw new HttpError(403, 'Not authorized to view this appointment', 'FORBIDDEN');
    }
  }
  return { data: formatAppointment(row) };
});

// Book appointment (atomic transaction + UNIQUE slot index prevents concurrent double booking!)
router.post('/api/appointments', async ({ req, res, body }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.RECEPTIONIST, ROLES.PATIENT);
  requireFields(body, ['doctorId', 'appointmentDate', 'timeSlot']);

  const doctorId = Number(body.doctorId);
  const appointmentDate = String(body.appointmentDate).trim();
  const timeSlot = String(body.timeSlot).trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    throw new HttpError(400, 'appointmentDate must be YYYY-MM-DD', 'INVALID_DATE');
  }
  if (!/^\d{2}:\d{2}$/.test(timeSlot)) {
    throw new HttpError(400, 'timeSlot must be HH:MM', 'INVALID_TIME_SLOT');
  }

  let patientId = body.patientId ? Number(body.patientId) : user.patientId;
  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST)) {
    patientId = user.patientId;
  }
  if (!patientId) {
    throw new HttpError(400, 'patientId is required', 'PATIENT_REQUIRED');
  }

  // Validate patient & doctor across microservices
  const [patientRes, doctorRes] = await Promise.all([
    callService(`${SERVICE_URLS.patient}/api/patients/${patientId}`).catch(() => {
      throw new HttpError(404, 'Patient not found', 'PATIENT_NOT_FOUND');
    }),
    callService(`${SERVICE_URLS.doctor}/api/doctors/${doctorId}/availability?date=${appointmentDate}`).catch(() => {
      throw new HttpError(404, 'Doctor not found', 'DOCTOR_NOT_FOUND');
    }),
  ]);

  const doctorDetail = await callService(`${SERVICE_URLS.doctor}/api/doctors/${doctorId}`).catch(() => null);
  const patient = patientRes?.data;
  const avail = doctorRes?.data;
  const doctor = doctorDetail?.data;

  if (!doctor || !doctor.isActive) {
    throw new HttpError(400, 'Selected doctor is not active', 'DOCTOR_INACTIVE');
  }
  if (avail?.isBlocked) {
    throw new HttpError(409, avail.blockedReason || 'Doctor is unavailable on this date', 'DATE_BLOCKED');
  }
  const slotInfo = (avail?.slots || []).find((s) => s.timeSlot === timeSlot);
  if (avail?.slots && avail.slots.length > 0 && !slotInfo) {
    throw new HttpError(400, 'Selected time slot is outside the doctor schedule', 'INVALID_SLOT');
  }
  if (slotInfo && !slotInfo.available) {
    throw new HttpError(409, 'This time slot has already been booked. Please choose another slot.', 'SLOT_ALREADY_BOOKED');
  }

  const ts = nowIso();
  const initialStatus = hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST) && body.status && VALID_STATUSES.includes(body.status)
    ? body.status
    : 'CONFIRMED';

  let appointmentId;
  try {
    appointmentId = runInTransaction(db, () => {
      // Check unique slot immediately inside write lock
      const occupied = db
        .prepare('SELECT id FROM appointment_slots WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ?')
        .get(doctorId, appointmentDate, timeSlot);
      if (occupied) {
        throw new HttpError(409, 'This time slot has already been booked. Please choose another slot.', 'SLOT_ALREADY_BOOKED');
      }

      const code = nextAppointmentCode();
      const info = db
        .prepare(
          `INSERT INTO appointments (
            appointment_code, patient_id, patient_name, patient_code, patient_email,
            doctor_id, doctor_name, department_id, department_name, consultation_fee,
            appointment_date, time_slot, status, reason, notes,
            booked_by_user_id, booked_by_role, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          code,
          patientId,
          patient?.fullName || 'Patient',
          patient?.patientCode || '',
          patient?.email || '',
          doctorId,
          doctor.fullName,
          doctor.departmentId,
          doctor.departmentName || '',
          doctor.consultationFee || 0,
          appointmentDate,
          timeSlot,
          initialStatus,
          body.reason || 'General Consultation',
          body.notes || '',
          user.userId,
          user.roles[0] || '',
          ts,
          ts
        );
      const id = Number(info.lastInsertRowid);
      if (initialStatus !== 'CANCELLED') {
        db.prepare(
          'INSERT INTO appointment_slots (doctor_id, appointment_date, time_slot, appointment_id, created_at) VALUES (?, ?, ?, ?, ?)'
        ).run(doctorId, appointmentDate, timeSlot, id, ts);
      }
      return id;
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (String(err.message || '').includes('UNIQUE constraint')) {
      throw new HttpError(409, 'This time slot has already been booked (concurrent booking prevented).', 'SLOT_ALREADY_BOOKED');
    }
    throw err;
  }

  const created = formatAppointment(db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointmentId));

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'appointment-service',
    action: 'BOOK_APPOINTMENT',
    entityType: 'APPOINTMENT',
    entityId: appointmentId,
    details: { code: created.appointmentCode, doctorId, appointmentDate, timeSlot },
  });

  fireNotification({
    userId: patient?.userId || null,
    patientId,
    doctorId,
    recipientEmail: patient?.email || null,
    type: 'APPOINTMENT_CONFIRMED',
    title: `Appointment Confirmed: ${created.appointmentCode}`,
    message: `Your appointment with ${doctor.fullName} (${doctor.departmentName}) is confirmed for ${appointmentDate} at ${timeSlot}.`,
    channel: 'EMAIL',
  });

  res.statusCode = 201;
  return { data: created, message: 'Appointment booked successfully' };
});

// Update / Reschedule / Change Status
router.put('/api/appointments/:id', async ({ req, params, body }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Appointment not found', 'NOT_FOUND');

  const isAdminOrRec = hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST);
  const isAssignedDoc = hasRole(user, ROLES.DOCTOR) && user.doctorId === row.doctor_id;
  const isOwnPatient = hasRole(user, ROLES.PATIENT) && user.patientId === row.patient_id;

  if (!user.isInternal && !isAdminOrRec && !isAssignedDoc && !isOwnPatient) {
    throw new HttpError(403, 'Not authorized to modify this appointment', 'FORBIDDEN');
  }

  const newStatus = body.status ? String(body.status).toUpperCase() : row.status;
  if (!VALID_STATUSES.includes(newStatus)) {
    throw new HttpError(400, 'Invalid appointment status', 'INVALID_STATUS');
  }

  // Patients may only cancel or reschedule their own upcoming appointment
  if (isOwnPatient && !isAdminOrRec && !isAssignedDoc) {
    if (body.status && !['CANCELLED', row.status].includes(newStatus)) {
      throw new HttpError(403, 'Patients can only cancel or reschedule appointments', 'FORBIDDEN');
    }
  }

  const newDate = body.appointmentDate ? String(body.appointmentDate).trim() : row.appointment_date;
  const newSlot = body.timeSlot ? String(body.timeSlot).trim() : row.time_slot;
  const slotChanged = newDate !== row.appointment_date || newSlot !== row.time_slot;

  const ts = nowIso();
  try {
    runInTransaction(db, () => {
      if (newStatus === 'CANCELLED') {
        db.prepare('DELETE FROM appointment_slots WHERE appointment_id = ?').run(id);
      } else if (slotChanged) {
        const occupied = db
          .prepare('SELECT id FROM appointment_slots WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND appointment_id != ?')
          .get(row.doctor_id, newDate, newSlot, id);
        if (occupied) {
          throw new HttpError(409, 'Requested new slot is already booked', 'SLOT_ALREADY_BOOKED');
        }
        db.prepare('DELETE FROM appointment_slots WHERE appointment_id = ?').run(id);
        db.prepare(
          'INSERT INTO appointment_slots (doctor_id, appointment_date, time_slot, appointment_id, created_at) VALUES (?, ?, ?, ?, ?)'
        ).run(row.doctor_id, newDate, newSlot, id, ts);
      }

      db.prepare(
        `UPDATE appointments SET appointment_date = ?, time_slot = ?, status = ?, reason = ?, notes = ?, updated_at = ? WHERE id = ?`
      ).run(
        newDate,
        newSlot,
        newStatus,
        body.reason !== undefined ? body.reason : row.reason,
        body.notes !== undefined ? body.notes : row.notes,
        ts,
        id
      );
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (String(err.message || '').includes('UNIQUE constraint')) {
      throw new HttpError(409, 'Requested new slot is already booked', 'SLOT_ALREADY_BOOKED');
    }
    throw err;
  }

  const updated = formatAppointment(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'appointment-service',
    action: newStatus === 'CANCELLED' ? 'CANCEL_APPOINTMENT' : slotChanged ? 'RESCHEDULE_APPOINTMENT' : 'UPDATE_APPOINTMENT',
    entityType: 'APPOINTMENT',
    entityId: id,
    details: { status: newStatus, appointmentDate: newDate, timeSlot: newSlot },
  });

  if (newStatus === 'CANCELLED' || slotChanged || newStatus === 'CHECKED_IN' || newStatus === 'COMPLETED') {
    fireNotification({
      patientId: row.patient_id,
      doctorId: row.doctor_id,
      recipientEmail: row.patient_email || null,
      type: newStatus === 'CANCELLED' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_UPDATED',
      title: `Appointment ${newStatus}: ${row.appointment_code}`,
      message: `Appointment ${row.appointment_code} with ${row.doctor_name} is now ${newStatus} (${newDate} at ${newSlot}).`,
    });
  }

  return { data: updated, message: 'Appointment updated' };
});

// Delete / Cancel appointment (releases locked slot)
router.delete('/api/appointments/:id', async ({ req, params }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Appointment not found', 'NOT_FOUND');

  const isAdminOrRec = hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST);
  const isOwnPatient = hasRole(user, ROLES.PATIENT) && user.patientId === row.patient_id;
  if (!user.isInternal && !isAdminOrRec && !isOwnPatient) {
    throw new HttpError(403, 'Not authorized to cancel this appointment', 'FORBIDDEN');
  }

  runInTransaction(db, () => {
    db.prepare('DELETE FROM appointment_slots WHERE appointment_id = ?').run(id);
    db.prepare("UPDATE appointments SET status = 'CANCELLED', updated_at = ? WHERE id = ?").run(nowIso(), id);
  });

  fireNotification({
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    recipientEmail: row.patient_email || null,
    type: 'APPOINTMENT_CANCELLED',
    title: `Appointment Cancelled: ${row.appointment_code}`,
    message: `Your appointment with ${row.doctor_name} on ${row.appointment_date} at ${row.time_slot} has been cancelled.`,
  });

  return { message: 'Appointment cancelled and time slot released' };
});

startServiceServer({ name: 'appointment-service', port: PORTS.appointment, router });
