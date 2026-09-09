/**
 * Centralized API response helper.
 * Every API response uses a consistent structure.
 */
export function success(res, { status = 200, message = 'OK', data = null, meta = null } = {}) {
  const body = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    body.data = data;
  }
  if (meta !== null && meta !== undefined) {
    body.meta = meta;
  }
  return res.status(status).json(body);
}
