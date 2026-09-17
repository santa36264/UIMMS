import app from '../src/app.js';
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'tmp-phase5-inproc.txt');

const results = [];
const log = (l) => results.push(String(l));

let base = '';
const server = createServer(app);
let port = 0 | 0;

function call(m, p, { t, b } = {}) {
  return new Promise((ok) => {
    const headers = { 'Content-Type': 'application/json' };
    if (t) headers.Authorization = 'Bearer ' + t;
    const req = createServer.fetcher ? null : null;
    const q = require('node:http').request(
      { hostname: '127.0.0.1', port, path: '/api/v1' + p, method: m, headers },
      (res) => {
        const c = [];
        res.on('data', (d) => c.push(d));
        res.on('end', () => {
          const buf = Buffer.concat(c);
          let j = null;
          try { j = JSON.parse(buf.toString()); } catch (e) {}
          ok({ s: res.statusCode, j });
        });
      }
    );
    q.on('error', (e) => ok({ s: 0, j: { err: String(e.message).slice(0, 60) } }));
    if (b) q.write(JSON.stringify(b));
    q.end();
  });
}

const afterLogin = (email, password = 'Password123!') =>
  call('POST', '/auth/login', { b: { email, password } });

let passed = 0, failed = 0;
const chk = (label, cond, detail = '') => {
  if (cond) passed++;
  else { failed++; log('  FAIL  ' + label + '  ' + detail); }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

assert: {
  server.listen(0, '127.0.0.1', () => {
    port = server.address().port;
    log('inproc-listening-on=' + port);
    runSuite();
  });
}

async function runSuite() {
  try {
    const coord = await afterLogin('coordinator@uimms.edu');
    const hod = await afterLogin('hod@uimms.edu');
    const as = await afterLogin('academic.supervisor@uimms.edu');
    const stu = await afterLogin('student@uimms.edu');
    const coordTok = coord.j?.data?.accessToken;
    const hodTok = hod.j?.data?.accessToken;
    const asTok = as.j?.data?.accessToken;
    const stuTok = stu.j?.data?.accessToken;
    chk('all four logins work', !!(coordTok && hodTok && asTok && stuTok), 'coord=' + coord.s);

    const anonCfg = await call('GET', '/internship-configurations');
    chk('config list unauth -> 401', anonCfg.s === 401, String(anonCfg.s));

    const create = await call('POST', '/internship-configurations', {
      t: coordTok,
      b: {
        academicYearId: null,
        departmentId: null,
        programType: 'BSCS',
        requiredReportTypes: 'MONTHLY,MILESTONE',
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
      },
    });
    chk('coordinator creates internship-config -> 201', create.s === 201, create.s + ' ' + JSON.stringify(create.j?.message));
    const cfgId = create.j?.data?.id;
    chk('config has id', !!cfgIdonge, String(cfgId));
    chk('config preserves requiredReportTypes', create.j?.data?.requiredReportTypes?.includes?.('MONTHLY'), JSON.stringify(create.j?.data?.requiredReportTypes));

    const list = await call('GET', '/internship-configurations', { t: coordTok });
    chk('coordinator lists configs -> 200', list.s === 200 && Array.isArray(list.j?.data?.items), list.s);

    const anonProgress = await call('GET', '/placements/__nope/progress-reports');
    chk('progress reports unauth -> 401', anonProgress.s === 401, String(anonProgress.s));
  } catch (e) {
    log('SUITE-CRASH ' + String(e.message || e));
  }
  server.close(() => {
    log('RESULT: ' + passed + ' passed, ' + failed + ' failed');
    writeFileSync(outPath, results.join('\n'), 'utf8');
    process.exit(failed ? 1 : 0);
  });
}
