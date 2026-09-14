import http from 'node:http';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();
const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(new URL(`${BASE}${path}`), { method, headers }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(d) }));
      res.on('error', (e) => resolve({ status: 0, body: `RESET ${e.message}` }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const ts = Date.now();
const hash = await argon2.hash('TestPass123!');
const user = await prisma.user.create({
  data: {
    firstName: 'Probe', lastName: 'P', email: `probe-${ts}@t.local`, passwordHash: hash,
    roleAssignments: { create: { role: { connect: { role: 'COORDINATOR' } } } },
  },
});
try {
  const login = await request('POST', '/auth/login', { body: { email: user.email, password: 'TestPass123!' } });
  const token = login.body?.data?.accessToken;
  console.log('login', login.status, token ? 'ok' : login.body);
  const cfg = await request('GET', '/final-results/config', { token });
  console.log('config', cfg.status, JSON.stringify(cfg.body));
  const fr = await request('GET', '/final-results?limit=5', { token });
  console.log('final-results list', fr.status, JSON.stringify(fr.body).slice(0, 300));
} finally {
  await prisma.auditLog.deleteMany({ where: { userId: user.id } });
  await prisma.userRoleAssignment.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
}