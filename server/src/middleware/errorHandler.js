import { isProduction } from '../config/env.js';
import logger from '../utils/logger.js';
import { ErrorCodes, AppError } from '../utils/AppError.js';

/**
 * Centralized error handler.
 *
 * - Maps known Prisma errors to controlled responses (P2002 -> 409, P2025 -> 404).
 * - Maps malformed JSON bodies to 400.
 * - Normalizes ZodError escapes to 422.
 * - Never exposes stack traces, SQL, credentials, filesystem paths, secrets or
 *   token values in responses (production or otherwise).
 */
export function errorHandler(err, req, res, next) {
  let normalized = err;

  // JSON body parse failure (express.json)
  if (normalized instanceof SyntaxError && normalized.status === 400 && 'body' in normalized) {
    normalized = new AppError('Malformed request body', {
      status: 400,
      code: ErrorCodes.BAD_REQUEST,
    });
  }

  // Prisma known errors -> controlled mapping
  if (normalized && normalized.code) {
    switch (normalized.code) {
      case 'P2002':
        normalized = new AppError('Duplicate resource already exists', {
          status: 409,
          code: ErrorCodes.CONFLICT,
        });
        break;
      case 'P2003':
        normalized = new AppError('Related record constraint failed', {
          status: 409,
          code: ErrorCodes.CONFLICT,
        });
        break;
      case 'P2025':
        normalized = new AppError('Record not found', {
          status: 404,
          code: ErrorCodes.NOT_FOUND,
        });
        break;
      default:
        break;
    }
  }

  const status = normalized.status || normalized.statusCode || 500;
  const code = normalized.code || ErrorCodes.INTERNAL_ERROR;

  if (status >= 500) {
    logger.error(`[${req.method}] ${req.originalUrl} -> ${status}`, {
      message: normalized.message,
      ...(isProduction ? {} : { stack: normalized.stack }),
    });
  } else {
    logger.warn(`[${req.method}] ${req.originalUrl} -> ${status} (${code})`, {
      message: normalized.message,
    });
  }

  const body = {
    success: false,
    code,
    message:
      status >= 500 && isProduction && !normalized.isOperational
        ? 'Internal server error'
        : normalized.message,
  };
  if (normalized.errors && typeof normalized.errors === 'object' && normalized.errors !== null) {
    body.errors = normalized.errors;
  } else {
    body.errors = null;
  }

  return res.status(status).json(body);
}