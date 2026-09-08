import { success } from '../utils/apiResponse.js';

/**
 * Health-check endpoint.
 * Confirms the API is running. No business logic or database access.
 */
export function healthCheck(req, res, next) {
  try {
    return success(res, { message: 'UIMMS API is running' });
  } catch (err) {
    return next(err);
  }
}
