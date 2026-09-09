/**
 * Standard API error codes (Stage 05 error contract).
 */
export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  UNPROCESSABLE: 'UNPROCESSABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
};

const CODE_BY_STATUS = {
  400: ErrorCodes.BAD_REQUEST,
  401: ErrorCodes.UNAUTHORIZED,
  403: ErrorCodes.FORBIDDEN,
  404: ErrorCodes.NOT_FOUND,
  409: ErrorCodes.CONFLICT,
  413: ErrorCodes.UNPROCESSABLE,
  415: ErrorCodes.BAD_REQUEST,
  422: ErrorCodes.VALIDATION_ERROR,
  429: ErrorCodes.RATE_LIMITED,
};

/**
 * Application error with an HTTP status and stable API error code.
 * Only operational (expected) errors expose their message in production.
 */
export class AppError extends Error {
  constructor(message, { status = 500, code, errors = [] } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code || CODE_BY_STATUS[status] || ErrorCodes.INTERNAL_ERROR;
    this.errors = errors;
    this.isOperational = true;
  }
}

export default AppError;