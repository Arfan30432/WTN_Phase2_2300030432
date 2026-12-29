import { PORTS, ROLES, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, getPagination, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, isInternalRequest, isValidEmail, isValidPhone, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateCode } from '../../shared/crypto.mjs';
import { nowIso, runInTransaction } from '../../shared/db.mjs';
import { callService, fireAuditLog, fireNotification } from '../../shared/client.mjs';
import { formatPatient, getPatientDb } from './db.mjs';

const db = getPatientDb();
const router = createRouter();

function nextPatientCode() {
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM patients').get();
  return generateCode('PAT', row.nextId, 5);
}

// Public aggregate count for landing page statistics
router.get('/api/patients/public-count', async () => {
  const totalPatients = db.prepare('SELECT COUNT(*) as cnt FROM patients WHERE is_active = 1').get().cnt;
  return { totalPatients };
});

// Patient analytics summary for dashboards
router.get('/api/patients/stats', async ({ req }) => {
  requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF);
  const total = db.prepare('SELECT COUNT(*) as cnt FROM patients WHERE is_active = 1').get().cnt;
  const recent = db.prepare("SELECT * FROM patients WHERE is_active = 1 ORDER BY created_at DESC LIMIT 6").all();
  const byMonth = db
    .prepare(
      `SELECT substr(created_at, 1, 7) as month, COUNT(*) as count
       FROM patients
       GROUP BY substr(created_at, 1, 7)
       ORDER BY month ASC`
    )
    .all();
  const byGender = db.prepare('SELECT gender, COUNT(*) as count FROM patients WHERE is_active = 1 GROUP BY gender').all();
  return {
    totalPatients: total,
    recentPatients: recent.map((r) => formatPatient(db, r)),
    registrationsByMonth: byMonth,
    genderDistribution: byGender,
  };
});

// Lookup patient by userId (internal / self)
router.get('/api/patients/by-user/:userId', async ({ req, params }) => {
  const user = requireAuth(req);
  const targetUserId = Number(params.userId);
  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF) && user.userId !== targetUserId) {
    throw new HttpError(403, 'Access denied', 'FORBIDDEN');
  }
  const row = db.prepare('SELECT * FROM patients WHERE user_id = ?').get(targetUserId);
  if (!row) throw new HttpError(404, 'Patient not found', 'NOT_FOUND');
  return { data: formatPatient(db, row) };
});

// List patients (Staff & Doctors)
router.get('/api/patients', async ({ req, query }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF)) {
    const own = db.prepare('SELECT * FROM patients WHERE user_id = ? OR id = ?').all(user.userId, user.patientId || -1);
    return { data: own.map((r) => formatPatient(db, r)), meta: { page: 1, limit: 20, total: own.length, totalPages: 1 } };
  }
  requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF);

  const search = (query.get('search') || '').trim();
  const gender = (query.get('gender') || '').trim().toUpperCase();
  const { page, limit, offset } = getPagination(query, 20, 100);

  const clauses = ['is_active = 1'];
  const args = [];
  if (search) {
    clauses.push('(full_name LIKE ? OR email LIKE ? OR patient_code LIKE ? OR phone LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q, q);
  }
  if (gender) {
    clauses.push('gender = ?');
    args.push(gender);
  }
  const where = clauses.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM patients WHERE ${where}`).get(...args).cnt;
  const rows = db.prepare(`SELECT * FROM patients WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
  return {
    data: rows.map((r) => formatPatient(db, r)),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
});

// Create patient (Internal from AuthService OR Admin/Receptionist)
router.post('/api/patients', async ({ req, res, body }) => {
  const isInternal = isInternalRequest(req);
  let actor = null;
  if (!isInternal) {
    actor = requireRoles(req, ROLES.ADMIN, ROLES.RECEPTIONIST);
  }

  requireFields(body, ['fullName', 'email', 'phone']);
  const email = String(body.email).trim().toLowerCase();
  if (!isValidEmail(email)) throw new HttpError(400, 'Invalid email address', 'INVALID_EMAIL');
  if (!isValidPhone(String(body.phone))) throw new HttpError(400, 'Invalid mobile number', 'INVALID_PHONE');

  const existing = db.prepare('SELECT id FROM patients WHERE email = ?').get(email);
  if (existing) throw new HttpError(409, 'A patient with this email already exists', 'EMAIL_EXISTS');

  const rawAadhaar = body.aadhaarId ? String(body.aadhaarId).trim() : '';
  if (rawAadhaar) {
    const digits = rawAadhaar.replace(/\D/g, '');
    if (digits.length !== 12) {
      throw new HttpError(400, 'Aadhaar ID must be exactly 12 digits', 'INVALID_AADHAAR');
    }
  }
  const normalizedAadhaar = rawAadhaar
    ? rawAadhaar.replace(/\D/g, '').replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3')
    : null;

  const ts = nowIso();
  const patientId = runInTransaction(db, () => {
    const code = nextPatientCode();
    const info = db
      .prepare(
        `INSERT INTO patients (patient_code, user_id, aadhaar_id, full_name, date_of_birth, gender, email, phone, address, city, state, pin_code, blood_group, insurance_scheme, allergies, medical_notes, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run(
      code,
      body.userId ?? null,
      normalizedAadhaar,
      String(body.fullName).trim(),
      body.dateOfBirth || '1990-01-01',
      String(body.gender || 'OTHER').toUpperCase(),
      email,
      String(body.phone).trim(),
      body.address || '',
      body.city || '',
      body.state || '',
      body.pinCode || '',
      body.bloodGroup || null,
      body.insuranceScheme || '',
      body.allergies || '',
      body.medicalNotes || '',
      ts,
      ts
    );
    const id = Number(info.lastInsertRowid);
    db.prepare(
      `INSERT INTO patient_emergency_contacts (patient_id, contact_name, contact_phone, relationship, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      id,
      body.emergencyContactName || '',
      body.emergencyContactPhone || '',
      body.emergencyContactRelation || '',
      ts
    );
    return id;
  });

  const row = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
  const formatted = formatPatient(db, row);

  if (!isInternal && actor) {
    fireAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.roles[0],
      serviceName: 'patient-service',
      action: 'CREATE_PATIENT',
      entityType: 'PATIENT',
      entityId: patientId,
      details: { patientCode: formatted.patientCode, email },
    });
    fireNotification({
      recipientEmail: email,
      patientId,
      type: 'PATIENT_REGISTERED',
      title: 'Patient Registration Complete',
      message: `Welcome ${formatted.fullName}. Your unique Patient ID is ${formatted.patientCode}.`,
    });
  }

  res.statusCode = 201;
  return { data: formatted, message: 'Patient registered successfully' };
});

// Get patient by ID
router.get('/api/patients/:id', async ({ req, params }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Patient not found', 'NOT_FOUND');

  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF)) {
    if (row.user_id !== user.userId && user.patientId !== id) {
      throw new HttpError(403, 'You can only view your own patient profile', 'FORBIDDEN');
    }
  }
  return { data: formatPatient(db, row) };
});

// Update patient
router.put('/api/patients/:id', async ({ req, params, body }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Patient not found', 'NOT_FOUND');

  const isStaff = hasRole(user, ROLES.ADMIN, ROLES.RECEPTIONIST, ROLES.DOCTOR);
  const isSelf = row.user_id === user.userId || user.patientId === id;
  if (!user.isInternal && !isStaff && !isSelf) {
    throw new HttpError(403, 'You do not have permission to update this patient', 'FORBIDDEN');
  }

  if (body.phone && !isValidPhone(String(body.phone))) {
    throw new HttpError(400, 'Invalid phone number', 'INVALID_PHONE');
  }

  let updatedAadhaar = row.aadhaar_id;
  if (body.aadhaarId !== undefined) {
    const raw = String(body.aadhaarId || '').trim();
    if (raw) {
      const digits = raw.replace(/\D/g, '');
      if (digits.length !== 12) {
        throw new HttpError(400, 'Aadhaar ID must be exactly 12 digits', 'INVALID_AADHAAR');
      }
      updatedAadhaar = digits.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
    } else {
      updatedAadhaar = null;
    }
  }

  const ts = nowIso();
  runInTransaction(db, () => {
    db.prepare(
      `UPDATE patients SET
        full_name = ?,
        aadhaar_id = ?,
        date_of_birth = ?,
        gender = ?,
        phone = ?,
        address = ?,
        city = ?,
        state = ?,
        pin_code = ?,
        blood_group = ?,
        insurance_scheme = ?,
        allergies = ?,
        medical_notes = ?,
        updated_at = ?
       WHERE id = ?`
    ).run(
      body.fullName ? String(body.fullName).trim() : row.full_name,
      updatedAadhaar,
      body.dateOfBirth || row.date_of_birth,
      body.gender ? String(body.gender).toUpperCase() : row.gender,
      body.phone ? String(body.phone).trim() : row.phone,
      body.address !== undefined ? String(body.address) : row.address,
      body.city !== undefined ? String(body.city) : row.city,
      body.state !== undefined ? String(body.state) : row.state,
      body.pinCode !== undefined ? String(body.pinCode) : row.pin_code,
      body.bloodGroup !== undefined ? body.bloodGroup : row.blood_group,
      body.insuranceScheme !== undefined ? String(body.insuranceScheme) : row.insurance_scheme,
      body.allergies !== undefined ? String(body.allergies) : row.allergies,
      isStaff && body.medicalNotes !== undefined ? String(body.medicalNotes) : row.medical_notes,
      ts,
      id
    );

    if (
      body.emergencyContactName !== undefined ||
      body.emergencyContactPhone !== undefined ||
      body.emergencyContactRelation !== undefined
    ) {
      const ec = db.prepare('SELECT * FROM patient_emergency_contacts WHERE patient_id = ?').get(id);
      if (ec) {
        db.prepare(
          'UPDATE patient_emergency_contacts SET contact_name = ?, contact_phone = ?, relationship = ?, updated_at = ? WHERE patient_id = ?'
        ).run(
          body.emergencyContactName ?? ec.contact_name,
          body.emergencyContactPhone ?? ec.contact_phone,
          body.emergencyContactRelation ?? ec.relationship,
          ts,
          id
        );
      } else {
        db.prepare(
          'INSERT INTO patient_emergency_contacts (patient_id, contact_name, contact_phone, relationship, updated_at) VALUES (?, ?, ?, ?, ?)'
        ).run(id, body.emergencyContactName || '', body.emergencyContactPhone || '', body.emergencyContactRelation || '', ts);
      }
    }
  });

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0] || 'INTERNAL',
    serviceName: 'patient-service',
    action: 'UPDATE_PATIENT',
    entityType: 'PATIENT',
    entityId: id,
    details: { updatedFields: Object.keys(body) },
  });

  return { data: formatPatient(db, db.prepare('SELECT * FROM patients WHERE id = ?').get(id)), message: 'Patient profile updated' };
});

// Unified chronological patient history across microservices!
router.get('/api/patients/:id/history', async ({ req, params }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Patient not found', 'NOT_FOUND');

  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR)) {
    if (row.user_id !== user.userId && user.patientId !== id) {
      throw new HttpError(403, 'You are not authorized to view this patient medical history', 'FORBIDDEN');
    }
  }

  async function safeFetch(url) {
    try {
      return await callService(url);
    } catch {
      return { data: [] };
    }
  }

  const [appointmentsRes, recordsRes, prescriptionsRes, invoicesRes, paymentsRes] = await Promise.all([
    safeFetch(`${SERVICE_URLS.appointment}/api/appointments?patientId=${id}&limit=100`),
    safeFetch(`${SERVICE_URLS.medicalRecord}/api/medical-records/${id}`),
    safeFetch(`${SERVICE_URLS.medicalRecord}/api/prescriptions/${id}`),
    safeFetch(`${SERVICE_URLS.billing}/api/invoices?patientId=${id}&limit=100`),
    safeFetch(`${SERVICE_URLS.billing}/api/payments/${id}`),
  ]);

  const appointments = appointmentsRes?.data || [];
  const medicalRecords = recordsRes?.data || [];
  const prescriptions = prescriptionsRes?.data || [];
  const invoices = invoicesRes?.data || [];
  const payments = paymentsRes?.data || [];

  // Build unified chronological timeline
  const timeline = [
    ...appointments.map((a) => ({
      id: `apt-${a.id}`,
      type: 'APPOINTMENT',
      date: a.appointmentDate,
      timestamp: a.createdAt,
      title: `Appointment with ${a.doctorName || 'Doctor'} (${a.departmentName || ''})`,
      subtitle: `${a.appointmentCode} · ${a.timeSlot} · Status: ${a.status}`,
      status: a.status,
      meta: a,
    })),
    ...medicalRecords.map((r) => ({
      id: `emr-${r.id}`,
      type: 'MEDICAL_RECORD',
      date: r.consultationDate,
      timestamp: r.createdAt,
      title: `Diagnosis: ${r.diagnosis}`,
      subtitle: `${r.recordCode} · Dr. ${r.doctorName || 'Doctor'}`,
      status: 'RECORDED',
      meta: r,
    })),
    ...prescriptions.map((p) => ({
      id: `rx-${p.id}`,
      type: 'PRESCRIPTION',
      date: p.consultationDate,
      timestamp: p.createdAt,
      title: `Prescription ${p.prescriptionCode}`,
      subtitle: `${(p.medicines || []).length} medicine(s) · ${p.diagnosis}`,
      status: 'ISSUED',
      meta: p,
    })),
    ...invoices.map((inv) => ({
      id: `inv-${inv.id}`,
      type: 'INVOICE',
      date: (inv.createdAt || '').slice(0, 10),
      timestamp: inv.createdAt,
      title: `Invoice ${inv.invoiceCode} — ₹${Number(inv.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      subtitle: `Balance: ₹${Number(inv.balanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })} · Status: ${inv.status}`,
      status: inv.status,
      meta: inv,
    })),
    ...payments.map((pay) => ({
      id: `pay-${pay.id}`,
      type: 'PAYMENT',
      date: (pay.paidAt || pay.createdAt || '').slice(0, 10),
      timestamp: pay.paidAt || pay.createdAt,
      title: `Payment ${pay.transactionId} — ₹${Number(pay.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      subtitle: `${pay.paymentMethod} · Status: ${pay.status}`,
      status: pay.status,
      meta: pay,
    })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.timestamp || '').localeCompare(a.timestamp || ''));

  return {
    data: {
      patient: formatPatient(db, row),
      appointments,
      medicalRecords,
      prescriptions,
      invoices,
      payments,
      timeline,
    },
  };
});

startServiceServer({ name: 'patient-service', port: PORTS.patient, router });
