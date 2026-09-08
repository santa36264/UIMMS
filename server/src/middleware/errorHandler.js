import { isProduction } from '../config/env.js';
import logger from '../utils/logger.js';

/**
 * Centralized error handler.
 * Responds with a predictable error structure and never exposes
 * secrets, stack traces, DB credentials, or filesystem paths
 * in production responses.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;

  logger.error(`[${req.method}] ${req.originalUrl} -> ${status}`, {
    message: err.message,
    ...(isProduction ? {} : { stack: err.stack }),
  });

  return res.status(status).json({
    success: false,
    message: err.isOperational ? err.message : 'Internal server error',
    errors: err.errors || [],
  });
}
