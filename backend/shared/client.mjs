import { SECURITY, SERVICE_URLS } from './env.mjs';

export async function callService(url, { method = 'GET', body = undefined, headers = {}, timeoutMs = 4500 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': SECURITY.internalServiceKey,
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = new Error(data?.error || `Service call failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function fireAuditLog({ actorUserId = null, actorRole = null, serviceName, action, entityType, entityId = null, details = {} }) {
  callService(`${SERVICE_URLS.auth}/api/auth/audit-logs`, {
    method: 'POST',
    body: { actorUserId, actorRole, serviceName, action, entityType, entityId, details },
  }).catch(() => {
    // Non-blocking audit dispatch
  });
}

export function fireNotification({ userId = null, patientId = null, doctorId = null, recipientEmail = null, type, title, message, channel = 'IN_APP' }) {
  callService(`${SERVICE_URLS.notification}/api/notifications`, {
    method: 'POST',
    body: { userId, patientId, doctorId, recipientEmail, type, title, message, channel },
  }).catch(() => {
    // Non-blocking notification dispatch
  });
}
