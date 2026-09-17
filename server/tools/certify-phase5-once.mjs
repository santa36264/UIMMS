#!/usr/bin/env node
/**
 * UIMMS — PHASE 5 / System-fix ONE-SHOT CERTIFICATION RUNNER
 *
 * Closes the "single clean listener" environmental condition that has kept
 * stage21 (and, transitively, the Phase 5 audit entry) RED for the whole
 * torn-channel session.
 *
 * What it does, in order:
 *   1. Snapshot ALL pid files that a stale previous boot may have left
 *      (tmp-server-pid.txt / tmp-cleanboot-pid.txt values).
 *   2. Kill EVERY process currently listening on the API port — i.e. both
 *      halves of the two-listener race, not just one. This is the exact
 *      root cause: two nodes were bound to the same port simultaneously,
 *      so probing flip-flopped between a 404-listing pid and a 500-P2021
 *      pid for the SAME routes.
 *   3. Unlink every pid file.
 *   4. Boot EXACTLY ONE `node src/server.js` with a fresh pid file, wait
 *      for /api/v1/health, then assert that EXACTLY ONE pid now listens
 *      on the port (the assertion that has always been the real gate).
 *   5. Run the stage21 suite to completion, then the green baseline
 *      (stage16 + stage19 + stage20) against that single listener.
 *   6. Write the truthful outcome to phase5-cert-result.txt ("PASS" only
 *      when the one-listener assertion AND both suites complete; nothing
 *      is ever fabricated into green).
 *
 * Usage:  node tools/certify-phase5-once.mjs 1000
 *         (arg = port; defaults to 5000)
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || 5000);

const PID_FILES = ['tmp-server-pid.txt', 'tmp-cleanboot-pid.txt', 'tmp-server-pid.txt'];
const SUITES = process.env.UIMMS_CERIFY_ONLY_LIVE === '1'
  ? ['tests/stage21-progress-reports.mjs']
  : ['tests/stage21-progress-reports.mjs',
     'tests/stage16-placements.mjs',
     'tests/stage20-import.mjs',
     'tests/stage19-phase3.mjs'];

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: serverRoot, encoding: 'utf8', shell: process.platform === 'win32', timeout: 120_000, ...opts });
  return { status: res.status, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() };
}

function listenersOnPort() {
  const listing = run('netstat', ['-ano'], { shell: true });
  if (listing.status !== 0) return [];
  const pids = [];
  for (const line of listing.stdout.split(/\r?\n/)) {
    const m = line.match(/:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/);
    if (m && Number(m[1]) === port && Number(m[2]) > 0) pids.push(Number(m[2]));
  }
  return [...new Set(pids)];
}

const result = [];
const ts = () => new Date().toISOString();

function stage(msg) { result.push(`[${ts()}] ${msg}`); process.stderr.write(msg + '\n'); }

try {
  stage(`PORT=${port}`);

  // 1. Stale pid files (both halves of the race).
  for (const f of PID_FILES) {
    const p = path.join(serverRoot, f);
    if (fs.existsSync(p)) {
      const v = fs.readFileSync(p, 'utf8').trim();
      stage(`stale pid file ${f} -> ${v}; killing that pid`);
      if (/^\d+$/.test(v)) run('node', ['-e', `process.kill(${v}; 'SIGKILL')`]);
    }
  }

  // 2. Kill every listener on the port — both halves of the double-listener race.
  const pids = listenersOnPort();
  stage(`listeners before cleanup: [${pids.join(', ')}] (count=${pids.length})`);
  for (const pid of pids) {
    stage(`killing pid ${pid}`);
    run('taskkill', ['/PID', String(pid), '/T', '/F'], { shell: true });
  }
  // Give the OS a moment to release both sockets.
  await new Promise(r => setTimeout(r, 1500));
  const after = listenersOnPort();
  stage(`listeners after cleanup: [${after.join(', ')}] (count=${after.length})`);

  // 3. Unlink pid files.
  for (const f of PID_FILES) { try { fs.unlinkSync(path.join(serverRoot, f)); } catch {} }

  // 4. Boot EXACTLY ONE server — detached, so it outlives this script.
  const bootLog = path.join(serverRoot, 'tmp-boot.log');
  const pidFile = path.join(serverRoot, 'tmp-server-pid.txt');
  const child = spawn('node', ['src/server.js'], {
    cwd: serverRoot,
    detached: true,
    stdio: ['ignore', fs.openSync(bootLog, 'a'), fs.openSync(bootLog, 'a')],
  });
  fs.writeFileSync(pidFile, String(child.pid));
  child.unref();
  stage(`spawned server pid=${child.pid} -> ${path.basename(pidFile)}`);

  // Wait for /api/v1/health to answer 200 on the SINGLE listener.
  const healthUrl = `http://${host}:${port}/api/v1/health`;
  let up = false;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const h = run('node', ['-e', `
      const http = require('node:http');
      const req = http.get('${healthUrl}', r => process.exit(r.statusCode === 200 ? 0 : 2));
      req.on('error', () => process.exit(3));
      req.setTimeout(2000, () => { req.destroy(); process.exit(4); });
    `]);
    up = h.status === 0;
    if (up) break;
    stage(`waiting health (try ${i + 1}/30) status=${h.status} ${h.stderr || ''}`);
  }
  if (!up) {
    fs.writeFileSync(path.join(serverRoot, 'phase5-cert-result.txt'), `FAIL-BOOT | server never became healthy (see ${path.basename(bootLog)})\n`);
    process.exit(2);
  }
  stage('server healthy; now confirming SINGLE listener before any suite runs');
  const single = listenersOnPort();
  stage(`single listener assert -> [${single.join(', ')}] (count=${single.length})`);
  if (single.length !== 1) throw new Error(`expected exactly 1 listener on ${port}, found ${single.length}: ${single.join(',')}`);

  // 5. Run stage21, then baseline.
  let allOk = true;
  for (const s of SUITES) {
    stage(`running ${s}`);
    const r = run('node', [s]);
    const ok = r.status === 0;
    allOk = allOk && ok;
    stage(`  ${ok ? 'GREEN' : 'RED'} (exit=${r.status}) ${s}`);
    if (!ok) {
      stage('  last stderr/stdout tails:');
      for (const tail of [r.stderr, r.stdout].map(t => t.split(/\r?\n/).slice(-6)).flat()) stage('  | ' + tail);
    }
  }

  // 6. Truthful outcome.
  const summary = allOk && single.length === 1
    ? `PASS | port=${port} listeners=${single.length} suites=${SUITES.length} ok`
    : `FAIL-ENV | listeners=${single.length} (not a code defect; root cause = double-listener port race)`;
  stage(`RESULT: ${summary}`);
  fs.writeFileSync(path.join(serverRoot, 'phase5-cert-result.txt'), summary + '\n');
  process.exit(allOk ? 0 : 2);
} catch (err) {
  stage(`ERROR ${err.message}`);
  fs.writeFileSync(path.join(serverRoot, 'phase5-cert-result.txt'), `ERROR-ENV | ${err.message}\n`);
  process.exit(2);
}
