import { openDatabase } from '../../shared/db.mjs';

export function getNotificationDb() {
  const db = openDatabase('notifications.db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      patient_id INTEGER,
      doctor_id INTEGER,
      recipient_email TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'IN_APP',
      is_read INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL DEFAULT 'DELIVERED',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notif_patient ON notifications(patient_id);
    CREATE INDEX IF NOT EXISTS idx_notif_doctor ON notifications(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications(is_read);
  `);
  return db;
}

export function formatNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    recipientEmail: row.recipient_email || '',
    type: row.type,
    title: row.title,
    message: row.message,
    channel: row.channel,
    isRead: Boolean(row.is_read),
    deliveryStatus: row.delivery_status,
    createdAt: row.created_at,
  };
}
