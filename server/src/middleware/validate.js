import AppError from '../utils/AppError.js';

/**
 * Zod request validation middleware (authoritative backend validation).
 *
 * Validates body/query/params/headers against the paired Zod schema BEFORE the
 * controller runs. The parsed (coerced/trimmed) payload replaces the raw input.
 * Validation failures become 422 VALIDATION_ERROR with per-field messages.
 */
export function validate(schema, source = 'body') {
  if (!['body', 'query', 'params', 'headers'].includes(source)) {
    throw new Error(`Invalid validation source: ${source}`);
  }
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (result.success) {
      req[source] = result.data;
      return next();
    }

    const errors = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join('.') || 'payload';
      if (!errors[path]) errors[path] = [];
      const msg = issue.message;
      if (!errors[path].includes(msg)) errors[path].push(msg);
    }

    return next(
      new AppError('Validation failed', {
        status: 422,
        code: 'VALIDATION_ERROR',
        errors,
      })
    );
  };
}

export default validate;