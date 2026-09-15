import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import AppError from '../utils/AppError.js';
import env from '../config/env.js';

/**
 * Bulk-import upload middleware (Phase 4).
 *
 * - Files land in env.IMPORT_DIR with random UUID names (never the client
 *   filename) and are never served back.
 * - Single file, size capped at env.IMPORT_MAX_BYTES; the route validator
 *   additionally allowlists the .csv extension.
 * - Multer size errors map to the API error contract (422).
 */

const IMPORT_DIR = env.IMPORT_DIR;
fs.mkdirSync(IMPORT_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, IMPORT_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.IMPORT_MAX_BYTES, files: 1 },
});

export function uploadImportFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const mb = (env.IMPORT_MAX_BYTES / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
        return next(new AppError(`File must be under ${mb} MB`, { status: 422, code: 'VALIDATION_ERROR' }));
      }
      return next(new AppError('File upload failed', { status: 422, code: 'VALIDATION_ERROR' }));
    }
    return next(err);
  });
}

export default { uploadImportFile };