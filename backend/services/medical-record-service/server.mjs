import { PORTS, ROLES, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateCode } from '../../shared/crypto.mjs';
import { nowIso, runInTransaction, todayDateString } from '../../shared/db.mjs';
import { callService, fireAuditLog, fireNotification } from '../../shared/client.mjs';
import { formatMedicalRecord, formatPrescription, getMedicalRecordDb } from './db.mjs';

const db = getMedicalRecordDb();
const router = createRouter();

function nextCode(table, prefix) {
  const row = db.prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM ${table}`).get();
  return generateCode(prefix, row.nextId, 5);
}

// List all medical records (Admin or Doctor scoped)
router.get('/api/medical-records', async ({ req, query }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR)) {
    const rows = db.prepare('SELECT * FROM medical_records WHERE patient_id = ? ORDER BY consultation_date DESC, id DESC').all(user.patientId || -1);
    return { data: rows.map((r) => formatMedicalRecord(db, r)) };
  }
  requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR);
  const clauses = [];
  const args = [];
  if (hasRole(user, ROLES.DOCTOR) && !hasRole(user, ROLES.ADMIN) && !query.get('patientId')) {
    clauses.push('doctor_id = ?');
    args.push(user.doctorId || -1);
  }
  if (query.get('patientId')) {
    clauses.push('patient_id = ?');
    args.push(Number(query.get('patientId')));
  }
  const search = (query.get('search') || '').trim();
  if (search) {
    clauses.push('(record_code LIKE ? OR patient_name LIKE ? OR diagnosis LIKE ? OR doctor_name LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q, q);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM medical_records ${where} ORDER BY consultation_date DESC, id DESC`).all(...args);
  return { data: rows.map((r) => formatMedicalRecord(db, r)) };
});

// Get medical records for a specific patient (strict patient privacy!)
router.get('/api/medical-records/:patientId', async ({ req, params }) => {
  const user = requireAuth(req);
  const patientId = Number(params.patientId);
  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR)) {
    if (!(hasRole(user, ROLES.PATIENT) && user.patientId === patientId)) {
      throw new HttpError(403, 'You are not authorized to access these medical records', 'FORBIDDEN');
    }
  }
  const rows = db
    .prepare('SELECT * FROM medical_records WHERE patient_id = ? ORDER BY consultation_date DESC, id DESC')
    .all(patientId);
  return { data: rows.map((r) => formatMedicalRecord(db, r)) };
});

// Create medical record (Doctor or Admin only)
router.post('/api/medical-records', async ({ req, res, body }) => {
  const user = requireRoles(req, ROLES.DOCTOR, ROLES.ADMIN);
  requireFields(body, ['patientId', 'diagnosis']);

  const patientId = Number(body.patientId);
  const doctorId = hasRole(user, ROLES.DOCTOR) && !hasRole(user, ROLES.ADMIN)
    ? user.doctorId
    : Number(body.doctorId || user.doctorId || 1);

  const [patientRes, doctorRes] = await Promise.all([
    callService(`${SERVICE_URLS.patient}/api/patients/${patientId}`).catch(() => null),
    callService(`${SERVICE_URLS.doctor}/api/doctors/${doctorId}`).catch(() => null),
  ]);
  if (!patientRes?.data) throw new HttpError(404, 'Patient not found', 'PATIENT_NOT_FOUND');

  const ts = nowIso();
  const consultDate = body.consultationDate || todayDateString();
  const id = runInTransaction(db, () => {
    const code = nextCode('medical_records', 'EMR');
    const info = db
      .prepare(
        `INSERT INTO medical_records (
          record_code, patient_id, patient_name, doctor_id, doctor_name, appointment_id,
          consultation_date, symptoms, diagnosis, treatment, allergies, vitals_json, doctor_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        patientId,
        patientRes.data.fullName,
        doctorId,
        doctorRes?.data?.fullName || user.fullName || 'Doctor',
        body.appointmentId ?? null,
        consultDate,
        body.symptoms || '',
        String(body.diagnosis).trim(),
        body.treatment || '',
        body.allergies || '',
        JSON.stringify(body.vitals || {}),
        body.doctorNotes || '',
        ts,
        ts
      );
    const recId = Number(info.lastInsertRowid);
    db.prepare(
      `INSERT INTO consultations (medical_record_id, patient_id, doctor_id, appointment_id, consultation_date, chief_complaint, clinical_summary, follow_up_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(recId, patientId, doctorId, body.appointmentId ?? null, consultDate, body.symptoms || '', body.diagnosis, body.followUpDate || null, ts);

    db.prepare(
      `INSERT INTO record_audit_logs (entity_type, entity_id, action, changed_by_user_id, changed_by_name, snapshot_json, created_at)
       VALUES ('MEDICAL_RECORD', ?, 'CREATED', ?, ?, ?, ?)`
    ).run(recId, user.userId, user.fullName || 'Doctor', JSON.stringify({ diagnosis: body.diagnosis, treatment: body.treatment || '' }), ts);
    return recId;
  });

  const created = formatMedicalRecord(db, db.prepare('SELECT * FROM medical_records WHERE id = ?').get(id));

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'medical-record-service',
    action: 'CREATE_MEDICAL_RECORD',
    entityType: 'MEDICAL_RECORD',
    entityId: id,
    details: { recordCode: created.recordCode, patientId },
  });

  res.statusCode = 201;
  return { data: created, message: 'Medical record created' };
});

// Update medical record with audit trail
router.put('/api/medical-records/:id', async ({ req, params, body }) => {
  const user = requireRoles(req, ROLES.DOCTOR, ROLES.ADMIN);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM medical_records WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Medical record not found', 'NOT_FOUND');

  if (!hasRole(user, ROLES.ADMIN) && user.doctorId !== row.doctor_id) {
    throw new HttpError(403, 'Only the authoring doctor or an administrator can modify this medical record', 'FORBIDDEN');
  }

  const ts = nowIso();
  runInTransaction(db, () => {
    db.prepare(
      `UPDATE medical_records SET symptoms = ?, diagnosis = ?, treatment = ?, allergies = ?, vitals_json = ?, doctor_notes = ?, updated_at = ? WHERE id = ?`
    ).run(
      body.symptoms ?? row.symptoms,
      body.diagnosis ?? row.diagnosis,
      body.treatment ?? row.treatment,
      body.allergies ?? row.allergies,
      body.vitals !== undefined ? JSON.stringify(body.vitals) : row.vitals_json,
      body.doctorNotes ?? row.doctor_notes,
      ts,
      id
    );
    db.prepare(
      `INSERT INTO record_audit_logs (entity_type, entity_id, action, changed_by_user_id, changed_by_name, snapshot_json, created_at)
       VALUES ('MEDICAL_RECORD', ?, 'UPDATED', ?, ?, ?, ?)`
    ).run(
      id,
      user.userId,
      user.fullName || 'Doctor',
      JSON.stringify({ previousDiagnosis: row.diagnosis, newDiagnosis: body.diagnosis ?? row.diagnosis }),
      ts
    );
  });

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'medical-record-service',
    action: 'UPDATE_MEDICAL_RECORD',
    entityType: 'MEDICAL_RECORD',
    entityId: id,
  });

  return { data: formatMedicalRecord(db, db.prepare('SELECT * FROM medical_records WHERE id = ?').get(id)), message: 'Medical record updated (audit logged)' };
});

// List prescriptions (RBAC scoped)
router.get('/api/prescriptions', async ({ req, query }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR)) {
    const rows = db.prepare('SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY consultation_date DESC, id DESC').all(user.patientId || -1);
    return { data: rows.map((r) => formatPrescription(db, r)) };
  }
  requireRoles(req, ROLES.ADMIN, ROLES.DOCTOR);
  const clauses = [];
  const args = [];
  if (hasRole(user, ROLES.DOCTOR) && !hasRole(user, ROLES.ADMIN) && !query.get('patientId')) {
    clauses.push('doctor_id = ?');
    args.push(user.doctorId || -1);
  }
  if (query.get('patientId')) {
    clauses.push('patient_id = ?');
    args.push(Number(query.get('patientId')));
  }
  const search = (query.get('search') || '').trim();
  if (search) {
    clauses.push('(prescription_code LIKE ? OR patient_name LIKE ? OR diagnosis LIKE ? OR doctor_name LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q, q);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM prescriptions ${where} ORDER BY consultation_date DESC, id DESC`).all(...args);
  return { data: rows.map((r) => formatPrescription(db, r)) };
});

// Get prescriptions for a patient (strict patient privacy!)
router.get('/api/prescriptions/:patientId', async ({ req, params }) => {
  const user = requireAuth(req);
  const patientId = Number(params.patientId);
  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.DOCTOR)) {
    if (!(hasRole(user, ROLES.PATIENT) && user.patientId === patientId)) {
      throw new HttpError(403, 'You are not authorized to access these prescriptions', 'FORBIDDEN');
    }
  }
  const rows = db
    .prepare('SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY consultation_date DESC, id DESC')
    .all(patientId);
  return { data: rows.map((r) => formatPrescription(db, r)) };
});

// Create prescription
router.post('/api/prescriptions', async ({ req, res, body }) => {
  const user = requireRoles(req, ROLES.DOCTOR, ROLES.ADMIN);
  requireFields(body, ['patientId', 'diagnosis']);
  if (!Array.isArray(body.medicines) || body.medicines.length === 0) {
    throw new HttpError(400, 'At least one medicine must be included in the prescription', 'MEDICINES_REQUIRED');
  }

  const patientId = Number(body.patientId);
  const doctorId = hasRole(user, ROLES.DOCTOR) && !hasRole(user, ROLES.ADMIN)
    ? user.doctorId
    : Number(body.doctorId || user.doctorId || 1);

  const [patientRes, doctorRes] = await Promise.all([
    callService(`${SERVICE_URLS.patient}/api/patients/${patientId}`).catch(() => null),
    callService(`${SERVICE_URLS.doctor}/api/doctors/${doctorId}`).catch(() => null),
  ]);
  if (!patientRes?.data) throw new HttpError(404, 'Patient not found', 'PATIENT_NOT_FOUND');

  const ts = nowIso();
  const consultDate = body.consultationDate || todayDateString();
  const id = runInTransaction(db, () => {
    const code = nextCode('prescriptions', 'RX');
    const info = db
      .prepare(
        `INSERT INTO prescriptions (
          prescription_code, medical_record_id, patient_id, patient_name, patient_code, patient_aadhaar_id,
          doctor_id, doctor_name, doctor_nmc_reg_no, doctor_qualification, department_name, appointment_id,
          consultation_date, diagnosis, instructions, precautions, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        body.medicalRecordId ?? null,
        patientId,
        patientRes.data.fullName,
        patientRes.data.patientCode || '',
        patientRes.data.aadhaarId || '',
        doctorId,
        doctorRes?.data?.fullName || user.fullName || 'Doctor',
        doctorRes?.data?.nmcRegNo || '',
        doctorRes?.data?.qualification || '',
        doctorRes?.data?.departmentName || '',
        body.appointmentId ?? null,
        consultDate,
        String(body.diagnosis).trim(),
        body.instructions || '',
        body.precautions || '',
        ts,
        ts
      );
    const rxId = Number(info.lastInsertRowid);
    const insMed = db.prepare(
      `INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, duration, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const m of body.medicines) {
      if (!m.medicineName) continue;
      insMed.run(rxId, m.medicineName, m.dosage || '1 tablet', m.frequency || 'Once daily', m.duration || '5 days', m.notes || '');
    }
    db.prepare(
      `INSERT INTO record_audit_logs (entity_type, entity_id, action, changed_by_user_id, changed_by_name, snapshot_json, created_at)
       VALUES ('PRESCRIPTION', ?, 'CREATED', ?, ?, ?, ?)`
    ).run(rxId, user.userId, user.fullName || 'Doctor', JSON.stringify({ diagnosis: body.diagnosis, medicineCount: body.medicines.length }), ts);
    return rxId;
  });

  const created = formatPrescription(db, db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(id));

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'medical-record-service',
    action: 'CREATE_PRESCRIPTION',
    entityType: 'PRESCRIPTION',
    entityId: id,
    details: { prescriptionCode: created.prescriptionCode, patientId },
  });

  fireNotification({
    userId: patientRes.data.userId || null,
    patientId,
    doctorId,
    recipientEmail: patientRes.data.email || null,
    type: 'PRESCRIPTION_READY',
    title: `New Prescription Ready: ${created.prescriptionCode}`,
    message: `${created.doctorName} issued a digital prescription for "${created.diagnosis}". You can view or download it as PDF.`,
    channel: 'EMAIL',
  });

  res.statusCode = 201;
  return { data: created, message: 'Prescription generated successfully' };
});

// Update prescription with audit history
router.put('/api/prescriptions/:id', async ({ req, params, body }) => {
  const user = requireRoles(req, ROLES.DOCTOR, ROLES.ADMIN);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Prescription not found', 'NOT_FOUND');

  if (!hasRole(user, ROLES.ADMIN) && user.doctorId !== row.doctor_id) {
    throw new HttpError(403, 'Only the authoring doctor or an administrator can edit this prescription', 'FORBIDDEN');
  }

  const ts = nowIso();
  runInTransaction(db, () => {
    db.prepare('UPDATE prescriptions SET diagnosis = ?, instructions = ?, precautions = ?, updated_at = ? WHERE id = ?').run(
      body.diagnosis ?? row.diagnosis,
      body.instructions ?? row.instructions,
      body.precautions ?? row.precautions,
      ts,
      id
    );
    if (Array.isArray(body.medicines) && body.medicines.length > 0) {
      db.prepare('DELETE FROM prescription_medicines WHERE prescription_id = ?').run(id);
      const insMed = db.prepare(
        `INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, duration, notes)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const m of body.medicines) {
        if (!m.medicineName) continue;
        insMed.run(id, m.medicineName, m.dosage || '1 tablet', m.frequency || 'Once daily', m.duration || '5 days', m.notes || '');
      }
    }
    db.prepare(
      `INSERT INTO record_audit_logs (entity_type, entity_id, action, changed_by_user_id, changed_by_name, snapshot_json, created_at)
       VALUES ('PRESCRIPTION', ?, 'UPDATED', ?, ?, ?, ?)`
    ).run(id, user.userId, user.fullName || 'Doctor', JSON.stringify({ diagnosis: body.diagnosis ?? row.diagnosis }), ts);
  });

  return { data: formatPrescription(db, db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(id)), message: 'Prescription updated (audit logged)' };
});

startServiceServer({ name: 'medical-record-service', port: PORTS.medicalRecord, router });
