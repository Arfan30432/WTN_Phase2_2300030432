import { SECURITY } from './env.mjs';
import { verifyJwt } from './crypto.mjs';
import { HttpError } from './http.mjs';

export function isInternalRequest(req) {
  const key = req.headers['x-service-key'];
  return Boolean(key && key === SECURITY.internalServiceKey);
}

export function extractAuthUser(req) {
  if (isInternalRequest(req)) {
    return {
      userId: req.headers['x-user-id'] ? Number(req.headers['x-user-id']) : 0,
      email: 'internal-service@medicarehms.local',
      roles: ['INTERNAL'],
      isInternal: true,
    };
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload || payload.type !== 'access') return null;
  return {
    userId: payload.sub,
    email: payload.email,
    fullName: payload.fullName,
    roles: Array.isArray(payload.roles) ? payload.roles : [],
    patientId: payload.patientId ?? null,
    doctorId: payload.doctorId ?? null,
    isInternal: false,
  };
}

export function requireAuth(req) {
  const user = extractAuthUser(req);
  if (!user) {
    throw new HttpError(401, 'Authentication required', 'UNAUTHORIZED');
  }
  return user;
}

export function hasRole(user, ...allowedRoles) {
  if (!user) return false;
  if (user.isInternal) return true;
  return user.roles.some((r) => allowedRoles.includes(r));
}

export function requireRoles(req, ...allowedRoles) {
  const user = requireAuth(req);
  if (!hasRole(user, ...allowedRoles)) {
    throw new HttpError(403, 'You do not have permission to perform this action', 'FORBIDDEN');
  }
  return user;
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone) {
  if (typeof phone !== 'string') return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function requireFields(obj, fields) {
  const missing = fields.filter((f) => obj[f] === undefined || obj[f] === null || String(obj[f]).trim() === '');
  if (missing.length > 0) {
    throw new HttpError(400, `Missing required fields: ${missing.join(', ')}`, 'VALIDATION_ERROR', { missing });
  }
}
