import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Auto-seed idempotently before booting services
const seedProc = spawn(process.execPath, [path.join(ROOT, 'scripts', 'seed-all.mjs')], {
  stdio: 'inherit',
  cwd: ROOT,
});

await new Promise((resolve, reject) => {
  seedProc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Seed exited with ${code}`))));
});

const services = [
  { name: 'auth-service', script: 'backend/services/auth-service/server.mjs' },
  { name: 'patient-service', script: 'backend/services/patient-service/server.mjs' },
  { name: 'doctor-service', script: 'backend/services/doctor-service/server.mjs' },
  { name: 'appointment-service', script: 'backend/services/appointment-service/server.mjs' },
  { name: 'medical-record-service', script: 'backend/services/medical-record-service/server.mjs' },
  { name: 'billing-service', script: 'backend/services/billing-service/server.mjs' },
  { name: 'notification-service', script: 'backend/services/notification-service/server.mjs' },
  { name: 'api-gateway', script: 'backend/api-gateway/server.mjs' },
];

const children = [];
for (const svc of services) {
  const child = spawn(process.execPath, [path.join(ROOT, svc.script)], {
    stdio: ['ignore', 'inherit', 'inherit'],
    cwd: ROOT,
    env: process.env,
  });
  children.push(child);
}

console.log('\n[MediCare HMS] Starting 7 microservices + API Gateway (http://127.0.0.1:8080)...\n');

function shutdown() {
  console.log('\n[MediCare HMS] Shutting down microservices...');
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
