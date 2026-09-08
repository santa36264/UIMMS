/**
 * Centralized API response helper.
 * Every API response uses a consistent structure.
 */
export function success(res, { status = 200, message = 'OK', data = null } = {}) {
  const body = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    body.data = data;
  }
  return res.status(status).json(body);
}
