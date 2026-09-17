/**
 * Atomic Phase 5 probe — one process, ground truth, no harness tearing.
 *
 * Steps:
 *   1. wait for health (retains a live booted server)
 *   2. count rows on BOTH Phase 5 models via the service's own prisma client
 *   3. run the full stage21-progress-reports.mjs in-process
 */
import http from 'node:http';
import { execFile } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));

function health(attempts = 40) {
  return new Promise((resolve) => {
    const tryOnce = (n) => {
      const req = http.get({ hostname: 'localhost', port: 5000, path: '/api/v1/health', timeout: 1500 }, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => {
        if (n >= attempts) resolve(false);
        else setTimeout(() => tryOnce(n + 1), 600);
      });
    };
    tryOnce(0);
  });
}

async function main() {
  const ok = await health();
  console.log('health=' + ok);
  if (!ok) { console.log('NO-SERVER'); process.exit(1); }

  const prisma = new PrismaClient();
  for (const [name, fn] of [
    ['internshipConfiguration', (p) => p.internshipConfiguration.count()],
    ['progressReport', (p) => p.progressReport.count()],
  ]) {
    try { console.log(name + ' count = ' + await fn(prisma)); }
    catch (e) { console.log(name + ' ERR = ' + String(e.message || e).split('\n')[0].slice(0, 120)); }
  }
  await prisma.$disconnect();

  try {
    const { stdout, stderr } = await run('node', [join(here, 'stage21-progress-reports.mjs')], { timeout: 120000 });
    console.log(stdout.split('\n').slice(-8).join('\n'));
    if (stderr) console.log('STDERR-TAIL: ' + stderr.split('\n').slice(-2).join(' '));
  } catch (e) {
    console.log('STAGE21-FAILED exit=' + e.code);
    if (e.stderr) console.log(String(e.stderr).split('\n').slice(-5).join('\n'));
  }
}

main().then(() => process.exit(0));
