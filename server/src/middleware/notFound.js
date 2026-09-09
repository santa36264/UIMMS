import { ErrorCodes } from '../utils/AppError.js';

/**
 * 404 handler for unmatched routes.
 * Returns a consistent error envelope; the 404 is generic and reveals nothing.
 */
export function notFound(req, res) {
  return res.status(404).json({
    success: false,
    code: ErrorCodes.NOT_FOUND,
    message: 'Route not found',
    errors: null,
  });
}