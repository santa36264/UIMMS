/**
 * 404 handler for unmatched routes.
 * Returns a consistent error structure.
 */
export function notFound(req, res) {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    errors: [],
  });
}
