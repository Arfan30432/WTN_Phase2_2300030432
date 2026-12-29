import http from 'node:http';
import { SECURITY } from './env.mjs';

export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && (SECURITY.corsOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Service-Key, X-Request-Id');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}

export function parseJsonBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new HttpError(413, 'Request payload too large', 'PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'Invalid JSON body', 'INVALID_JSON'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function compilePattern(pattern) {
  const keys = [];
  const regexStr = pattern
    .replace(/\/+/g, '/')
    .replace(/:([a-zA-Z0-9_]+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    });
  return { regex: new RegExp(`^${regexStr}$`), keys };
}

export function createRouter() {
  const routes = [];

  function add(method, pattern, handler) {
    const { regex, keys } = compilePattern(pattern);
    routes.push({ method: method.toUpperCase(), regex, keys, handler });
  }

  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    put: (p, h) => add('PUT', p, h),
    patch: (p, h) => add('PATCH', p, h),
    delete: (p, h) => add('DELETE', p, h),
    match(method, pathname) {
      for (const route of routes) {
        if (route.method !== method) continue;
        const m = pathname.match(route.regex);
        if (m) {
          const params = {};
          route.keys.forEach((k, idx) => {
            params[k] = decodeURIComponent(m[idx + 1]);
          });
          return { handler: route.handler, params };
        }
      }
      return null;
    },
  };
}

export function getPagination(query, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.get('limit') || String(defaultLimit), 10) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function startServiceServer({ name, port, router }) {
  const server = http.createServer(async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'GET' && (pathname === '/health' || pathname === '/api/health')) {
      sendJson(res, 200, { status: 'UP', service: name, timestamp: new Date().toISOString() });
      return;
    }

    const matched = router.match(req.method || 'GET', pathname);
    if (!matched) {
      sendJson(res, 404, { error: 'Route not found', code: 'NOT_FOUND', path: pathname });
      return;
    }

    try {
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method || '') ? await parseJsonBody(req) : {};
      const result = await matched.handler({ req, res, params: matched.params, query: url.searchParams, body, pathname });
      if (!res.writableEnded && result !== undefined) {
        sendJson(res, res.statusCode || 200, result);
      }
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, {
          error: err.message,
          code: err.code,
          ...(err.details ? { details: err.details } : {}),
        });
      } else {
        console.error(`[${name}] Unhandled error:`, err);
        sendJson(res, 500, { error: 'Internal server error', code: 'INTERNAL_ERROR' });
      }
    }
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`[${name}] listening on http://127.0.0.1:${port}`);
  });

  return server;
}
