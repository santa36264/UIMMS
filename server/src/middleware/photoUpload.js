import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import AppError from '../utils/AppError.js';
import env from '../config/env.js';

/**
 * Profile photo upload middleware (Phase 3).
 *
 * - Stores under env.PHOTO_DIR (outside any web root) with random UUID
 *   filenames — uploads can never collide and are unguessable.
 * - Only JPEG / PNG / WebP, single file, size capped at env.PHOTO_MAX_BYTES.
 * - Multer errors are translated into the API error contract (422 on
 *   size/type violation).
 */

const PHOTO_DIR = env.PHOTO_DIR;
fs.mkdirSync(PHOTO_DIR, { recursive: true });

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PHOTO_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.PHOTO_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new AppError('Only JPEG, PNG or WebP images are allowed', {
        status: 422,
        code: 'VALIDATION_ERROR',
      }));
    }
    return cb(null, true);
  },
});

/** Express middleware: multer.single with contract-compliant error mapping. */
export function uploadSinglePhoto(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(`Photo must be under ${Math.round(env.PHOTO_MAX_BYTES / 1024)} KB`, {
          status: 422,
          code: 'VALIDATION_ERROR',
        }));
      }
      return next(new AppError('Photo upload failed', { status: 422, code: 'VALIDATION_ERROR' }));
    }
    return next(err);
  });
}

export default { uploadSinglePhoto };