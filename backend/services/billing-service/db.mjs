import { openDatabase } from '../../shared/db.mjs';

export function getBillingDb() {
  const db = openDatabase('billing.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_code TEXT NOT NULL UNIQUE,
      patient_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      patient_code TEXT,
      patient_email TEXT,
      appointment_id INTEGER,
      doctor_id INTEGER,
      doctor_name TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      cgst REAL NOT NULL DEFAULT 0,
      sgst REAL NOT NULL DEFAULT 0,
      tax REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      due_date TEXT,
      notes TEXT,
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'SERVICE',
      description TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );

    -- NEVER store raw card numbers or CVV! Only payment method, masked last4 & simulated txn ref.
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT NOT NULL UNIQUE,
      invoice_id INTEGER NOT NULL,
      invoice_code TEXT NOT NULL,
      patient_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PAID',
      reference_last4 TEXT,
      gateway_note TEXT,
      recorded_by_user_id INTEGER,
      paid_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_inv_patient ON invoices(patient_id);
    CREATE INDEX IF NOT EXISTS idx_inv_status ON invoices(status);
    CREATE INDEX IF NOT EXISTS idx_pay_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_pay_patient ON payments(patient_id);
  `);

  const invCols = new Set(db.prepare('PRAGMA table_info(invoices)').all().map((c) => c.name));
  if (!invCols.has('cgst')) db.exec('ALTER TABLE invoices ADD COLUMN cgst REAL NOT NULL DEFAULT 0;');
  if (!invCols.has('sgst')) db.exec('ALTER TABLE invoices ADD COLUMN sgst REAL NOT NULL DEFAULT 0;');
  if (!invCols.has('gstin')) db.exec("ALTER TABLE invoices ADD COLUMN gstin TEXT DEFAULT '29AABCM1234F1Z5';");
  return db;
}

export function formatInvoice(db, row) {
  if (!row) return null;
  const items = db
    .prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC')
    .all(row.id)
    .map((i) => ({
      id: i.id,
      category: i.category,
      description: i.description,
      quantity: i.quantity,
      unitPrice: Number(i.unit_price),
      lineTotal: Number(i.line_total),
    }));
  const payments = db
    .prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id DESC')
    .all(row.id)
    .map(formatPayment);

  return {
    id: row.id,
    invoiceCode: row.invoice_code,
    patientId: row.patient_id,
    patientName: row.patient_name,
    patientCode: row.patient_code || '',
    patientEmail: row.patient_email || '',
    appointmentId: row.appointment_id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name || '',
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    cgst: Number(row.cgst || 0),
    sgst: Number(row.sgst || 0),
    tax: Number(row.tax),
    gstin: row.gstin || '29AABCM1234F1Z5',
    totalAmount: Number(row.total_amount),
    amountPaid: Number(row.amount_paid),
    balanceDue: Number(row.balance_due),
    status: row.status,
    dueDate: row.due_date || '',
    notes: row.notes || '',
    items,
    payments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatPayment(row) {
  if (!row) return null;
  return {
    id: row.id,
    transactionId: row.transaction_id,
    invoiceId: row.invoice_id,
    invoiceCode: row.invoice_code,
    patientId: row.patient_id,
    patientName: row.patient_name,
    amount: Number(row.amount),
    paymentMethod: row.payment_method,
    status: row.status,
    referenceLast4: row.reference_last4 || '',
    gatewayNote: row.gateway_note || '',
    paidAt: row.paid_at,
    createdAt: row.created_at,
  };
}

export function recalculateInvoice(db, invoiceId, ts) {
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!inv) return null;
  const paidRow = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS totalPaid FROM payments WHERE invoice_id = ? AND status = 'PAID'")
    .get(invoiceId);
  const amountPaid = Math.round(Number(paidRow.totalPaid) * 100) / 100;
  const totalAmount = Number(inv.total_amount);
  const balanceDue = Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100);

  let status = 'PENDING';
  if (amountPaid >= totalAmount && totalAmount > 0) {
    status = 'PAID';
  } else if (amountPaid > 0 && amountPaid < totalAmount) {
    status = 'PARTIALLY_PAID';
  } else {
    const failedCount = db.prepare("SELECT COUNT(*) AS cnt FROM payments WHERE invoice_id = ? AND status = 'FAILED'").get(invoiceId).cnt;
    status = failedCount > 0 ? 'FAILED' : 'PENDING';
  }

  db.prepare('UPDATE invoices SET amount_paid = ?, balance_due = ?, status = ?, updated_at = ? WHERE id = ?').run(
    amountPaid,
    balanceDue,
    status,
    ts,
    invoiceId
  );
  return db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
}
