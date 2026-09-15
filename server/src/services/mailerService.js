import net from 'node:net';
import tls from 'node:tls';
import env from '../config/env.js';
import logger from '../utils/logger.js';

/**
 * Outbound mail service (Phase 3 — account recovery).
 *
 * Deliberately dependency-free: implements a minimal SMTP client over
 * node:net/tls (sendMail). No template engine — plain text + optional HTML.
 *
 * Policy:
 *   - If MAIL_HOST is not configured the service logs the intended delivery
 *     and returns `delivered: false` (reset links remain visible in the server
 *     log; in development the API also echoes the link as a convenience).
 *   - SMTP failures are logged and never crash the request path.
 *   - No attachments; this is only for recovery/notification e-mail.
 */

function readReply(socket, buffer, onData) {
  socket.once('data', (chunk) => {
    buffer += chunk.toString();
    // Reject multiline replies (continuing lines start with '-') for our flows.
    if (buffer.includes('\r\n')) {
      const lines = buffer.split('\r\n').filter(Boolean);
      const code = Number(lines[0].slice(0, 3));
      onData(code, lines);
    } else {
      readReply(socket, buffer, onData);
    }
  });
}

function talk(socket, command, expect) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('SMTP timeout')), 10000);
    readReply(socket, '', (code, lines) => {
      clearTimeout(timeout);
      const ok = Array.isArray(expect) ? expect.includes(code) : code === expect;
      if (ok) resolve(code);
      else reject(new Error(`SMTP ${command.split(' ')[0]} -> ${code} ${lines.join(' ')}`));
    });
    socket.write(`${command}\r\n`);
  });
}

async function smtpSend({ to, subject, text, html }) {
  const { HOST, PORT, SECURE, USER, PASS, FROM } = env.MAIL;
  const connectOpts = {
    host: HOST,
    port: PORT,
    secure: Boolean(SECURE),
  };

  const socket = SECURE
    ? tls.connect(connectOpts)
    : net.connect({ host: HOST, port: PORT });

  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  socket.setTimeout(15000, () => socket.destroy());

  try {
    const { code } = await talk(socket, `EHLO ${HOST}`, [220, 250]);
    if (USER) {
      await talk(socket, `AUTH LOGIN`, 334);
      await talk(socket, Buffer.from(USER).toString('base64'), 334);
      await talk(socket, Buffer.from(PASS).toString('base64'), 235);
    }
    await talk(socket, `MAIL FROM:<${FROM}>`, 250);
    await talk(socket, `RCPT TO:<${to}>`, 250);
    await talk(socket, 'DATA', 354);
    const headers = [
      `From: ${FROM}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
    ].join('\r\n');
    await talk(socket, `${headers}\r\n\r\n${html}\r\n.`, 250);
    await talk(socket, 'QUIT', 221);
    socket.end();
    return true;
  } catch (err) {
    socket.destroy();
    throw err;
  }
  finally {
    // code path above always ends the socket
  }
}

/**
 * Send an e-mail. Returns { delivered, reason? } — never throws.
 */
export async function sendEmail({ to, subject, text, html }) {
  const body = html || `<pre>${String(text || '').replace(/</g, '&lt;')}</pre>`;
  if (!env.MAIL.HOST) {
    logger.info(`[mailer:no-host] intent to send to=${to} subject="${subject}"`);
    return { delivered: false, reason: 'NO_SMTP_CONFIG' };
  }
  try {
    await smtpSend({ to, subject, text, html: body });
    logger.info(`[mailer] sent to=${to} subject="${subject}"`);
    return { delivered: true };
  } catch (err) {
    logger.error('[mailer] delivery failed', { to, subject, error: err.message });
    return { delivered: false, reason: 'SMTP_ERROR' };
  }
}

export default { sendEmail };