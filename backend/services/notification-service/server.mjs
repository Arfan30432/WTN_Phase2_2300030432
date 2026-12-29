import { PORTS, ROLES } from '../../shared/env.mjs';
import { createRouter, HttpError, startServiceServer } from '../../shared/http.mjs';
import { hasRole, isInternalRequest, requireAuth, requireFields, requireRoles } from '../../shared/auth.mjs';
import { nowIso } from '../../shared/db.mjs';
import { formatNotification, getNotificationDb } from './db.mjs';

const db = getNotificationDb();
const router = createRouter();

// Create notification (Internal mesh or Admin/Staff)
router.post('/api/notifications', async ({ req, res, body }) => {
  if (!isInternalRequest(req)) {
    requireRoles(req, ROLES.ADMIN, ROLES.RECEPTIONIST, ROLES.DOCTOR, ROLES.BILLING_STAFF);
  }
  requireFields(body, ['title', 'message']);
  const channel = String(body.channel || 'IN_APP').toUpperCase();
  const hasSmtp = Boolean(process.env.SMTP_HOST);
  const deliveryStatus = channel === 'EMAIL' && !hasSmtp ? 'SIMULATED_SENT' : 'DELIVERED';

  const info = db
    .prepare(
      `INSERT INTO notifications (user_id, patient_id, doctor_id, recipient_email, type, title, message, channel, is_read, delivery_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      body.userId ?? null,
      body.patientId ?? null,
      body.doctorId ?? null,
      body.recipientEmail || null,
      String(body.type || 'GENERAL').toUpperCase(),
      String(body.title).trim(),
      String(body.message).trim(),
      channel,
      deliveryStatus,
      nowIso()
    );

  const created = formatNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(Number(info.lastInsertRowid)));
  res.statusCode = 201;
  return { data: created };
});

// Get notifications for authenticated user (or admin all)
router.get('/api/notifications', async ({ req }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.ADMIN)) {
    const rows = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 100').all();
    return { data: rows.map(formatNotification) };
  }
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? OR (patient_id IS NOT NULL AND patient_id = ?) OR (doctor_id IS NOT NULL AND doctor_id = ?) ORDER BY id DESC LIMIT 100')
    .all(user.userId, user.patientId || -1, user.doctorId || -1);
  return { data: rows.map(formatNotification) };
});

// Get notifications by userId (matches API spec: GET /api/notifications/{userId})
router.get('/api/notifications/:userId', async ({ req, params }) => {
  const user = requireAuth(req);
  const targetUserId = Number(params.userId);
  if (!user.isInternal && !hasRole(user, ROLES.ADMIN) && user.userId !== targetUserId) {
    throw new HttpError(403, 'Not authorized to view these notifications', 'FORBIDDEN');
  }
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? OR (patient_id IS NOT NULL AND patient_id = ?) OR (doctor_id IS NOT NULL AND doctor_id = ?) ORDER BY id DESC LIMIT 100')
    .all(targetUserId, user.patientId || -1, user.doctorId || -1);
  const unreadCount = rows.filter((r) => !r.is_read).length;
  return { data: rows.map(formatNotification), unreadCount };
});

// Mark notification read
router.put('/api/notifications/:id/read', async ({ req, params }) => {
  const user = requireAuth(req);
  const id = Number(params.id);
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'Notification not found', 'NOT_FOUND');

  if (
    !hasRole(user, ROLES.ADMIN) &&
    row.user_id !== user.userId &&
    row.patient_id !== user.patientId &&
    row.doctor_id !== user.doctorId
  ) {
    throw new HttpError(403, 'Not authorized', 'FORBIDDEN');
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  return { data: formatNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(id)) };
});

// Mark all notifications read for current user
router.post('/api/notifications/mark-all-read', async ({ req }) => {
  const user = requireAuth(req);
  if (hasRole(user, ROLES.ADMIN)) {
    db.prepare('UPDATE notifications SET is_read = 1').run();
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR patient_id = ? OR doctor_id = ?').run(
      user.userId,
      user.patientId || -1,
      user.doctorId || -1
    );
  }
  return { message: 'All notifications marked as read' };
});

startServiceServer({ name: 'notification-service', port: PORTS.notification, router });
