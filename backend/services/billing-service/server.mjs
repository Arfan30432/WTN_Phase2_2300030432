import { PORTS, ROLES, SERVICE_URLS } from '../../shared/env.mjs';
import { createRouter, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { generateCode, generateTransactionId } from '../../shared/crypto.mjs';
import { addDaysDateString, nowIso, runInTransaction, todayDateString } from '../../shared/db.mjs';
import { callService, fireAuditLog, fireNotification } from '../../shared/client.mjs';
import { formatInvoice, formatPayment, getBillingDb, recalculateInvoice } from './db.mjs';

const db = getBillingDb();
const router = createRouter();

const ALLOWED_METHODS = ['UPI', 'CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING', 'AYUSHMAN_PMJAY', 'INSURANCE_TPA'];

function nextInvoiceCode() {
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM invoices').get();
  return generateCode('INV', row.nextId, 5);
}

// Billing & revenue analytics
router.get('/api/billing/stats', async ({ req }) => {
  requireRoles(req, ROLES.ADMIN, ROLES.BILLING_STAFF);
  const today = todayDateString();
  const totalInvoices = db.prepare('SELECT COUNT(*) as cnt FROM invoices').get().cnt;
  const totalBilled = Number(db.prepare('SELECT COALESCE(SUM(total_amount), 0) as s FROM invoices').get().s);
  const totalCollected = Number(db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE status = 'PAID'").get().s);
  const outstandingBalance = Number(db.prepare('SELECT COALESCE(SUM(balance_due), 0) as s FROM invoices').get().s);
  const todayCollections = Number(
    db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE status = 'PAID' AND substr(paid_at, 1, 10) = ?").get(today).s
  );
  const pendingCount = db.prepare("SELECT COUNT(*) as cnt FROM invoices WHERE status IN ('PENDING','PARTIALLY_PAID','FAILED')").get().cnt;
  const paidCount = db.prepare("SELECT COUNT(*) as cnt FROM invoices WHERE status = 'PAID'").get().cnt;

  const monthlyRevenue = db
    .prepare(
      `SELECT substr(paid_at, 1, 7) as month, ROUND(SUM(amount), 2) as revenue, COUNT(*) as transactions
       FROM payments
       WHERE status = 'PAID'
       GROUP BY substr(paid_at, 1, 7)
       ORDER BY month ASC`
    )
    .all();

  const byMethod = db
    .prepare(
      `SELECT payment_method as method, ROUND(SUM(amount), 2) as total, COUNT(*) as count
       FROM payments
       WHERE status = 'PAID'
       GROUP BY payment_method`
    )
    .all();

  const recentPayments = db.prepare('SELECT * FROM payments ORDER BY id DESC LIMIT 6').all().map(formatPayment);

  return {
    totalInvoices,
    totalBilled: Math.round(totalBilled * 100) / 100,
    totalCollected: Math.round(totalCollected * 100) / 100,
    outstandingBalance: Math.round(outstandingBalance * 100) / 100,
    todayCollections: Math.round(todayCollections * 100) / 100,
    pendingCount,
    paidCount,
    monthlyRevenue,
    byMethod,
    recentPayments,
  };
});

// List invoices (RBAC scoped)
router.get('/api/invoices', async ({ req, query }) => {
  const user = requireAuth(req);
  const clauses = [];
  const args = [];

  if (user.isInternal || hasRole(user, ROLES.ADMIN, ROLES.BILLING_STAFF, ROLES.RECEPTIONIST)) {
    if (query.get('patientId')) {
      clauses.push('patient_id = ?');
      args.push(Number(query.get('patientId')));
    }
  } else if (hasRole(user, ROLES.PATIENT)) {
    clauses.push('patient_id = ?');
    args.push(user.patientId || -1);
  } else {
    throw new HttpError(403, 'Not authorized to list invoices', 'FORBIDDEN');
  }

  if (query.get('status')) {
    clauses.push('status = ?');
    args.push(String(query.get('status')).toUpperCase());
  }
  const search = (query.get('search') || '').trim();
  if (search) {
    clauses.push('(invoice_code LIKE ? OR patient_name LIKE ? OR patient_code LIKE ?)');
    const q = `%${search}%`;
    args.push(q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM invoices ${where} ORDER BY id DESC`).all(...args);
  return { data: rows.map((r) => formatInvoice(db, r)) };
});

// Get invoice by ID
router.get('/api/invoices/:id', async ({ req, params }) => {
  const user = requireAuth(req);
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(Number(params.id));
  if (!row) throw new HttpError(404, 'Invoice not found', 'NOT_FOUND');

  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.BILLING_STAFF, ROLES.RECEPTIONIST)) {
    if (!(hasRole(user, ROLES.PATIENT) && user.patientId === row.patient_id)) {
      throw new HttpError(403, 'You can only view your own invoices', 'FORBIDDEN');
    }
  }
  return { data: formatInvoice(db, row) };
});

// Generate invoice (server-side calculation only!)
router.post('/api/invoices', async ({ req, res, body }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.BILLING_STAFF);
  requireFields(body, ['patientId']);
  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new HttpError(400, 'At least one invoice item is required', 'ITEMS_REQUIRED');
  }

  const patientId = Number(body.patientId);
  const patientRes = await callService(`${SERVICE_URLS.patient}/api/patients/${patientId}`).catch(() => null);
  if (!patientRes?.data) throw new HttpError(404, 'Patient not found', 'PATIENT_NOT_FOUND');
  const patient = patientRes.data;

  // Strictly compute totals server-side
  const cleanItems = body.items
    .filter((i) => i && i.description && Number(i.unitPrice) >= 0)
    .map((i) => {
      const qty = Math.max(1, Number.parseInt(String(i.quantity || 1), 10) || 1);
      const unitPrice = Math.round(Number(i.unitPrice) * 100) / 100;
      return {
        category: String(i.category || 'SERVICE').toUpperCase(),
        description: String(i.description).trim(),
        quantity: qty,
        unitPrice,
        lineTotal: Math.round(qty * unitPrice * 100) / 100,
      };
    });

  if (cleanItems.length === 0) {
    throw new HttpError(400, 'Invoice must contain valid line items', 'ITEMS_REQUIRED');
  }

  const subtotal = Math.round(cleanItems.reduce((acc, i) => acc + i.lineTotal, 0) * 100) / 100;
  const discount = Math.min(subtotal, Math.max(0, Math.round(Number(body.discount || 0) * 100) / 100));
  const taxable = Math.max(0, subtotal - discount);
  const taxRate = Math.min(0.28, Math.max(0, Number(body.taxRate ?? 0)));
  const tax = Math.round(taxable * taxRate * 100) / 100;
  const cgst = Math.round((tax / 2) * 100) / 100;
  const sgst = Math.round((tax - cgst) * 100) / 100;
  const totalAmount = Math.round((taxable + tax) * 100) / 100;

  const ts = nowIso();
  const invoiceId = runInTransaction(db, () => {
    const code = nextInvoiceCode();
    const info = db
      .prepare(
        `INSERT INTO invoices (
          invoice_code, patient_id, patient_name, patient_code, patient_email, appointment_id,
          doctor_id, doctor_name, subtotal, discount, cgst, sgst, tax, total_amount, amount_paid, balance_due,
          status, due_date, notes, created_by_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'PENDING', ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        patientId,
        patient.fullName,
        patient.patientCode || '',
        patient.email || '',
        body.appointmentId ?? null,
        body.doctorId ?? null,
        body.doctorName || '',
        subtotal,
        discount,
        cgst,
        sgst,
        tax,
        totalAmount,
        totalAmount,
        body.dueDate || addDaysDateString(7),
        body.notes || 'Healthcare services exempt from GST under Notification No. 12/2017-Central Tax (Rate) unless GST rate applied on consumables/pharmacy.',
        user.userId,
        ts,
        ts
      );
    const id = Number(info.lastInsertRowid);
    const insItem = db.prepare(
      'INSERT INTO invoice_items (invoice_id, category, description, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const item of cleanItems) {
      insItem.run(id, item.category, item.description, item.quantity, item.unitPrice, item.lineTotal);
    }
    return id;
  });

  const created = formatInvoice(db, db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId));

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'billing-service',
    action: 'CREATE_INVOICE',
    entityType: 'INVOICE',
    entityId: invoiceId,
    details: { invoiceCode: created.invoiceCode, totalAmount },
  });

  fireNotification({
    userId: patient.userId || null,
    patientId,
    recipientEmail: patient.email || null,
    type: 'INVOICE_GENERATED',
    title: `Invoice Generated: ${created.invoiceCode}`,
    message: `A new invoice of ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} has been generated for your hospital services. Due date: ${created.dueDate}.`,
    channel: 'EMAIL',
  });

  res.statusCode = 201;
  return { data: created, message: 'Invoice generated successfully' };
});

// List all payments (Admin / Billing Staff)
router.get('/api/payments', async ({ req }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.BILLING_STAFF)) {
    const rows = db.prepare('SELECT * FROM payments WHERE patient_id = ? ORDER BY id DESC').all(user.patientId || -1);
    return { data: rows.map(formatPayment) };
  }
  requireRoles(req, ROLES.ADMIN, ROLES.BILLING_STAFF, ROLES.RECEPTIONIST);
  const rows = db.prepare('SELECT * FROM payments ORDER BY id DESC').all();
  return { data: rows.map(formatPayment) };
});

// Get payments by patientId
router.get('/api/payments/:patientId', async ({ req, params }) => {
  const user = requireAuth(req);
  const patientId = Number(params.patientId);
  if (!user.isInternal && !hasRole(user, ROLES.ADMIN, ROLES.BILLING_STAFF, ROLES.DOCTOR)) {
    if (!(hasRole(user, ROLES.PATIENT) && user.patientId === patientId)) {
      throw new HttpError(403, 'Not authorized to view these payments', 'FORBIDDEN');
    }
  }
  const rows = db.prepare('SELECT * FROM payments WHERE patient_id = ? ORDER BY id DESC').all(patientId);
  return { data: rows.map(formatPayment) };
});

// Record payment (simulated test-mode gateway; NEVER accepts or stores raw card numbers/CVV!)
router.post('/api/payments', async ({ req, res, body }) => {
  const user = requireRoles(req, ROLES.ADMIN, ROLES.BILLING_STAFF, ROLES.PATIENT);
  requireFields(body, ['invoiceId', 'amount', 'paymentMethod']);

  const invoiceId = Number(body.invoiceId);
  const method = String(body.paymentMethod).toUpperCase();
  if (!ALLOWED_METHODS.includes(method)) {
    throw new HttpError(400, `paymentMethod must be one of ${ALLOWED_METHODS.join(', ')}`, 'INVALID_METHOD');
  }

  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!inv) throw new HttpError(404, 'Invoice not found', 'NOT_FOUND');

  if (hasRole(user, ROLES.PATIENT) && !hasRole(user, ROLES.ADMIN, ROLES.BILLING_STAFF)) {
    if (inv.patient_id !== user.patientId) {
      throw new HttpError(403, 'You can only pay your own invoices', 'FORBIDDEN');
    }
  }

  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!(amount > 0)) {
    throw new HttpError(400, 'Payment amount must be greater than 0', 'INVALID_AMOUNT');
  }
  if (amount > Number(inv.balance_due) + 0.01) {
    throw new HttpError(400, `Amount exceeds remaining balance due (₹${Number(inv.balance_due).toLocaleString('en-IN', { minimumFractionDigits: 2 })})`, 'OVERPAYMENT');
  }

  // Test-mode gateway simulation: never persist raw card number; only optional last 4 digits
  const rawRef = String(body.referenceLast4 || '').replace(/\D/g, '').slice(-4);
  const simulatedStatus = body.simulateFailure === true ? 'FAILED' : 'PAID';
  const txnId = generateTransactionId('PAY');
  const ts = nowIso();

  const { paymentRow, updatedInv } = runInTransaction(db, () => {
    const info = db
      .prepare(
        `INSERT INTO payments (
          transaction_id, invoice_id, invoice_code, patient_id, patient_name,
          amount, payment_method, status, reference_last4, gateway_note, recorded_by_user_id, paid_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        txnId,
        invoiceId,
        inv.invoice_code,
        inv.patient_id,
        inv.patient_name,
        amount,
        method,
        simulatedStatus,
        rawRef || null,
        simulatedStatus === 'PAID' ? 'Test-mode payment processed successfully' : 'Simulated payment failure (test mode)',
        user.userId,
        ts,
        ts
      );
    const updated = recalculateInvoice(db, invoiceId, ts);
    return {
      paymentRow: db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(info.lastInsertRowid)),
      updatedInv: updated,
    };
  });

  fireAuditLog({
    actorUserId: user.userId,
    actorRole: user.roles[0],
    serviceName: 'billing-service',
    action: simulatedStatus === 'PAID' ? 'RECORD_PAYMENT' : 'PAYMENT_FAILED',
    entityType: 'PAYMENT',
    entityId: paymentRow.id,
    details: { transactionId: txnId, invoiceCode: inv.invoice_code, amount, method },
  });

  if (simulatedStatus === 'PAID') {
    fireNotification({
      patientId: inv.patient_id,
      recipientEmail: inv.patient_email || null,
      type: 'PAYMENT_RECEIVED',
      title: `Payment Received: ${txnId}`,
      message: `Thank you! Payment of ₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} via ${method} for invoice ${inv.invoiceCode || inv.invoice_code} has been recorded. Remaining balance: ₹${Number(updatedInv.balance_due).toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`,
      channel: 'EMAIL',
    });
  }

  res.statusCode = 201;
  return {
    data: formatPayment(paymentRow),
    invoice: formatInvoice(db, updatedInv),
    message: simulatedStatus === 'PAID' ? 'Payment recorded successfully' : 'Payment failed (test mode)',
  };
});

startServiceServer({ name: 'billing-service', port: PORTS.billing, router });
