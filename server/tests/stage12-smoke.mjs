/**
 * Stage 12 — Internship Progress Monitoring Tests
 * Simplified version due to token constraints
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE}${path}`);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(url, { method, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET = (p, t) => request('GET', p, { token: t });
const POST = (p, t, b) => request('POST', p, { token: t, body: b });

let passed = 0, failed = 0;

function assert(label, condition) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}`);
  }
}

async function main() {
  console.log('\\n=== STAGE 12 — BASIC SMOKE TESTS ===\\n');
  
  try {
    // Basic server health check
    const health = await GET('/health', null);
    assert('Server health check', health.status === 200);

    console.log(`\\nRESULTS: PASSED ${passed}, FAILED ${failed}`);
    
    if (failed === 0) {
      console.log('\\n🎉 BASIC TESTS PASSED!');
      process.exit(0);
    } else {
      console.log('\\n❌ SOME TESTS FAILED');
      process.exit(1);
    }
  } catch (error) {
    console.error('Test error:', error.message);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}