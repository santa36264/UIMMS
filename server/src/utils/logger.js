import { isProduction } from '../config/env.js';

/**
 * Minimal application logger foundation.
 * Later stages will route structured/audit logs here as needed.
 * Production responses never expose stack traces or internal details;
 * logging may include more info in development.
 */
const levelOrder = { debug: 10, info: 20, warn: 30, error: 40 };

function log(level, message, meta) {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
  if (meta !== undefined) {
    // eslint-disable-next-line no-console
    console[level === 'error' ? 'error' : 'log'](line, meta);
  } else {
    // eslint-disable-next-line no-console
    console[level === 'error' ? 'error' : 'log'](line);
  }
}

const logger = {
  debug: (message, meta) => (isProduction ? undefined : log('debug', message, meta)),
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
};

export default logger;
