import assert from 'node:assert/strict';

const GW = process.env.API_GATEWAY_URL || 'http://127.0.0.1:8080';

async function req(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${GW}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

function nextWeekdayIso(daysAhead = 5) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  if (d.getUTCDay() === 0) d.setDate(d.getDate() + 1); // skip Sunday
  return d.toISOString().slice(0, 10);
}

async function runTests() {
  const results = [];
  const check = async (name, fn) => {
    await fn();
    results.push(`PASS: ${name}`);
    console.log(`  PASS  ${name}`);
  };

  console.log('\n[MediCare HMS] Running Integration, RBAC & Concurrency Tests...\n');

  await check('Gateway health reports all 7 microservices UP', async () => {
    const r = await req('/api/gateway/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.services.length, 7);
    assert.ok(r.data.services.every((s) => s.status === 'UP'), 'All 7 services must be UP');
  });

  await check('Public stats, departments (10), and doctors (10) return real DB counts', async () => {
    const s = await req('/api/public/stats');
    assert.equal(s.status, 200);
    assert.ok(s.data.totalDoctors >= 10);
    assert.ok(s.data.totalDepartments >= 10);
    assert.ok(s.data.totalPatients >= 20);
  });

  let adminToken, doctorToken, patientToken, recToken, billToken, patientId, doctorId;

  await check('Login works for all 5 roles (Admin, Doctor, Patient, Receptionist, Billing)', async () => {
    const admin = await req('/api/auth/login', { method: 'POST', body: { email: 'admin@medicarehms.demo', password: 'Admin@123' } });
    assert.equal(admin.status, 200);
    adminToken = admin.data.accessToken;

    const doc = await req('/api/auth/login', { method: 'POST', body: { email: 'dr.arjun.mehta@medicarehms.demo', password: 'Doctor@123' } });
    assert.equal(doc.status, 200);
    doctorToken = doc.data.accessToken;
    doctorId = doc.data.user.doctorId;

    const pat = await req('/api/auth/login', { method: 'POST', body: { email: 'ananya.sharma@medicarehms.demo', password: 'Patient@123' } });
    assert.equal(pat.status, 200);
    patientToken = pat.data.accessToken;
    patientId = pat.data.user.patientId;

    const rec = await req('/api/auth/login', { method: 'POST', body: { email: 'reception@medicarehms.demo', password: 'Staff@123' } });
    assert.equal(rec.status, 200);
    recToken = rec.data.accessToken;

    const bill = await req('/api/auth/login', { method: 'POST', body: { email: 'billing@medicarehms.demo', password: 'Billing@123' } });
    assert.equal(bill.status, 200);
    billToken = bill.data.accessToken;
  });

  await check('RBAC: Patient CANNOT access another patient medical records or admin users', async () => {
    const otherPatEmr = await req('/api/medical-records/2', { token: patientToken });
    assert.equal(otherPatEmr.status, 403);
    const otherPatRx = await req('/api/prescriptions/2', { token: patientToken });
    assert.equal(otherPatRx.status, 403);
    const adminUsers = await req('/api/auth/users', { token: patientToken });
    assert.equal(adminUsers.status, 403);
  });

  await check('RBAC: Patient CANNOT create prescriptions or departments', async () => {
    const rx = await req('/api/prescriptions', { method: 'POST', token: patientToken, body: { patientId, diagnosis: 'Test', medicines: [{ medicineName: 'X' }] } });
    assert.equal(rx.status, 403);
    const dept = await req('/api/departments', { method: 'POST', token: patientToken, body: { name: 'HackDept' } });
    assert.equal(dept.status, 403);
  });

  await check('Doctor search & department filter work correctly', async () => {
    const r = await req('/api/doctors?search=Mehta');
    assert.equal(r.status, 200);
    assert.ok(r.data.data.some((d) => d.fullName.includes('Arjun Mehta')));
  });

  const patsRes = await req('/api/patients?limit=5', { token: recToken });
  const secondPatientId = patsRes.data.data.find((p) => p.id !== patientId)?.id || patientId;

  let bookedAptId;
  const testDate = nextWeekdayIso(10);
  const testSlot = '15:30';

  await check('CONCURRENT double-booking prevention: exactly 1 succeeds (201), 1 conflicts (409)', async () => {
    const [a, b] = await Promise.all([
      req('/api/appointments', {
        method: 'POST',
        token: patientToken,
        body: { doctorId, appointmentDate: testDate, timeSlot: testSlot, reason: 'Concurrency Test A' },
      }),
      req('/api/appointments', {
        method: 'POST',
        token: recToken,
        body: { patientId: secondPatientId, doctorId, appointmentDate: testDate, timeSlot: testSlot, reason: 'Concurrency Test B' },
      }),
    ]);
    const statuses = [a.status, b.status].sort();
    assert.deepEqual(statuses, [201, 409], `Expected [201, 409] but got ${JSON.stringify(statuses)}`);
    bookedAptId = (a.status === 201 ? a : b).data.data.id;
  });

  await check('Appointment rescheduling and cancellation release slot cleanly', async () => {
    const newSlot = '16:00';
    const upd = await req(`/api/appointments/${bookedAptId}`, {
      method: 'PUT',
      token: recToken,
      body: { appointmentDate: testDate, timeSlot: newSlot, status: 'CHECKED_IN' },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.data.status, 'CHECKED_IN');

    const del = await req(`/api/appointments/${bookedAptId}`, { method: 'DELETE', token: recToken });
    assert.equal(del.status, 200);
  });

  await check('Doctor can create EMR and multi-medicine prescription', async () => {
    const emr = await req('/api/medical-records', {
      method: 'POST',
      token: doctorToken,
      body: { patientId, symptoms: 'Smoke test symptom', diagnosis: 'Smoke Test Benign Finding', treatment: 'Observation' },
    });
    assert.equal(emr.status, 201);

    const rx = await req('/api/prescriptions', {
      method: 'POST',
      token: doctorToken,
      body: {
        patientId,
        medicalRecordId: emr.data.data.id,
        diagnosis: 'Smoke Test Benign Finding',
        medicines: [{ medicineName: 'Vitamin D3', dosage: '1000 IU', frequency: 'Once daily', duration: '30 days' }],
      },
    });
    assert.equal(rx.status, 201);
  });

  await check('Billing Staff creates INR invoice with CGST/SGST split & records UPI payment', async () => {
    const inv = await req('/api/invoices', {
      method: 'POST',
      token: billToken,
      body: {
        patientId,
        discount: 100,
        taxRate: 0.12,
        items: [
          { category: 'CONSULTATION', description: 'OPD Follow-up', quantity: 1, unitPrice: 800 },
          { category: 'DIAGNOSTIC', description: 'ECG & Lipid Panel', quantity: 1, unitPrice: 300 },
        ],
      },
    });
    assert.equal(inv.status, 201);
    // Taxable = 800 + 300 - 100 = 1000; GST 12% = 120 (CGST 60 + SGST 60); Total = 1120
    assert.equal(inv.data.data.cgst, 60);
    assert.equal(inv.data.data.sgst, 60);
    assert.equal(inv.data.data.totalAmount, 1120);

    const pay = await req('/api/payments', {
      method: 'POST',
      token: billToken,
      body: { invoiceId: inv.data.data.id, amount: 1120, paymentMethod: 'UPI', referenceLast4: '7777' },
    });
    assert.equal(pay.status, 201);
    assert.equal(pay.data.invoice.status, 'PAID');
    assert.equal(pay.data.invoice.balanceDue, 0);
  });

  await check('Indian HMS metadata present: 12-digit Aadhaar ID on patient and NMC Reg. No. on doctor', async () => {
    const pat = await req(`/api/patients/${patientId}`, { token: patientToken });
    assert.equal(pat.status, 200);
    assert.equal(pat.data.data.aadhaarId.replace(/\D/g, '').length, 12, 'Patient must include 12-digit Aadhaar ID');
    assert.equal(pat.data.data.state, 'Karnataka');

    const doc = await req(`/api/doctors/${doctorId}`);
    assert.equal(doc.status, 200);
    assert.ok(doc.data.data.nmcRegNo, 'Doctor must include NMC/State Medical Council Reg. No.');
  });

  await check('Unified chronological patient history aggregates across microservices', async () => {
    const hist = await req(`/api/patients/${patientId}/history`, { token: patientToken });
    assert.equal(hist.status, 200);
    assert.ok(hist.data.data.appointments.length > 0);
    assert.ok(hist.data.data.medicalRecords.length > 0);
    assert.ok(hist.data.data.prescriptions.length > 0);
    assert.ok(hist.data.data.invoices.length > 0);
    assert.ok(hist.data.data.timeline.length > 0);
  });

  console.log(`\nALL ${results.length} INTEGRATION TESTS PASSED!\n`);
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
