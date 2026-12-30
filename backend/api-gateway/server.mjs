import http from 'node:http';
import { PORTS, SERVICE_URLS } from '../shared/env.mjs';
import { setCorsHeaders, sendJson } from '../shared/http.mjs';

const ROUTE_TABLE = [
  { prefix: '/api/auth', target: SERVICE_URLS.auth, name: 'auth-service' },
  { prefix: '/api/patients', target: SERVICE_URLS.patient, name: 'patient-service' },
  { prefix: '/api/doctors', target: SERVICE_URLS.doctor, name: 'doctor-service' },
  { prefix: '/api/departments', target: SERVICE_URLS.doctor, name: 'doctor-service' },
  { prefix: '/api/appointments', target: SERVICE_URLS.appointment, name: 'appointment-service' },
  { prefix: '/api/medical-records', target: SERVICE_URLS.medicalRecord, name: 'medical-record-service' },
  { prefix: '/api/prescriptions', target: SERVICE_URLS.medicalRecord, name: 'medical-record-service' },
  { prefix: '/api/consultations', target: SERVICE_URLS.medicalRecord, name: 'medical-record-service' },
  { prefix: '/api/invoices', target: SERVICE_URLS.billing, name: 'billing-service' },
  { prefix: '/api/payments', target: SERVICE_URLS.billing, name: 'billing-service' },
  { prefix: '/api/billing', target: SERVICE_URLS.billing, name: 'billing-service' },
  { prefix: '/api/notifications', target: SERVICE_URLS.notification, name: 'notification-service' },
];

const SERVICES = [
  { name: 'auth-service', url: SERVICE_URLS.auth, port: PORTS.auth, responsibilities: 'Auth, JWT, RBAC, Users, Audit Logs' },
  { name: 'patient-service', url: SERVICE_URLS.patient, port: PORTS.patient, responsibilities: 'Patient Profiles, Emergency Contacts, Unified History' },
  { name: 'doctor-service', url: SERVICE_URLS.doctor, port: PORTS.doctor, responsibilities: 'Doctors, Departments, Schedules, Blocked Dates, Slot Generation' },
  { name: 'appointment-service', url: SERVICE_URLS.appointment, port: PORTS.appointment, responsibilities: 'Appointments, Atomic Slot Locking, Double-Booking Prevention' },
  { name: 'medical-record-service', url: SERVICE_URLS.medicalRecord, port: PORTS.medicalRecord, responsibilities: 'EMR, Consultations, Prescriptions, Audit Trail' },
  { name: 'billing-service', url: SERVICE_URLS.billing, port: PORTS.billing, responsibilities: 'Invoices, Line Items, Simulated Payments, Revenue Analytics' },
  { name: 'notification-service', url: SERVICE_URLS.notification, port: PORTS.notification, responsibilities: 'In-App, Email/SMS Notification Delivery Logs' },
];

// Simple in-memory sliding window rate limit per IP for API gateway hygiene
const rateBuckets = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 600;
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }
  entry.count += 1;
  return { allowed: entry.count <= maxRequests, remaining: Math.max(0, maxRequests - entry.count) };
}

function findTarget(pathname) {
  return ROUTE_TABLE.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
}

async function aggregateHealth() {
  const checks = await Promise.all(
    SERVICES.map(async (svc) => {
      const start = Date.now();
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${svc.url}/health`, { signal: controller.signal });
        clearTimeout(t);
        const latencyMs = Date.now() - start;
        return {
          name: svc.name,
          port: svc.port,
          url: svc.url,
          responsibilities: svc.responsibilities,
          status: res.ok ? 'UP' : 'DEGRADED',
          latencyMs,
        };
      } catch {
        return {
          name: svc.name,
          port: svc.port,
          url: svc.url,
          responsibilities: svc.responsibilities,
          status: 'DOWN',
          latencyMs: null,
        };
      }
    })
  );
  const allUp = checks.every((c) => c.status === 'UP');
  return {
    status: allUp ? 'UP' : 'DEGRADED',
    gateway: 'api-gateway',
    port: PORTS.gateway,
    timestamp: new Date().toISOString(),
    services: checks,
  };
}

async function aggregatePublicStats() {
  async function safeGet(url) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }
  const [doctorsRes, departmentsRes, patientStats, appointmentStats] = await Promise.all([
    safeGet(`${SERVICE_URLS.doctor}/api/doctors?limit=100`),
    safeGet(`${SERVICE_URLS.doctor}/api/departments`),
    safeGet(`${SERVICE_URLS.patient}/api/patients/public-count`),
    safeGet(`${SERVICE_URLS.appointment}/api/appointments/public-stats`),
  ]);

  return {
    totalDoctors: doctorsRes?.meta?.total ?? doctorsRes?.data?.length ?? 0,
    totalDepartments: departmentsRes?.data?.length ?? 0,
    totalPatients: patientStats?.totalPatients ?? 0,
    successfulConsultations: appointmentStats?.completedAppointments ?? 0,
    totalAppointments: appointmentStats?.totalAppointments ?? 0,
  };
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const clientIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').toString().split(',')[0].trim();
  const rl = checkRateLimit(clientIp);
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
  if (!rl.allowed) {
    sendJson(res, 429, { error: 'Too many requests, please retry shortly.', code: 'RATE_LIMITED' });
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORTS.gateway}`);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'GET' && (pathname === '/health' || pathname === '/api/health' || pathname === '/api/gateway/health')) {
    const health = await aggregateHealth();
    sendJson(res, health.status === 'UP' ? 200 : 503, health);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/public/stats') {
    const stats = await aggregatePublicStats();
    sendJson(res, 200, stats);
    return;
  }

  const target = findTarget(pathname);
  if (!target) {
    sendJson(res, 404, { error: 'Gateway route not found', code: 'ROUTE_NOT_FOUND', path: pathname });
    return;
  }

  const targetUrl = new URL(req.url || '/', target.target);
  const proxyReq = http.request(
    {
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port,
      method: req.method,
      path: targetUrl.pathname + targetUrl.search,
      headers: {
        ...req.headers,
        host: targetUrl.host,
        'x-gateway-service': target.name,
        'x-forwarded-for': clientIp,
      },
      timeout: 10000,
    },
    (proxyRes) => {
      res.statusCode = proxyRes.statusCode || 502;
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (value !== undefined && key.toLowerCase() !== 'access-control-allow-origin') {
          res.setHeader(key, value);
        }
      }
      setCorsHeaders(req, res);
      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('error', (err) => {
    console.error(`[api-gateway] Upstream error for ${target.name}:`, err.message);
    if (!res.headersSent) {
      sendJson(res, 502, { error: `${target.name} is temporarily unavailable`, code: 'BAD_GATEWAY' });
    }
  });

  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    if (!res.headersSent) {
      sendJson(res, 504, { error: `${target.name} timed out`, code: 'GATEWAY_TIMEOUT' });
    }
  });

  req.pipe(proxyReq, { end: true });
});

server.listen(PORTS.gateway, '0.0.0.0', () => {
  console.log(`[api-gateway] listening on http://127.0.0.1:${PORTS.gateway}`);
});
