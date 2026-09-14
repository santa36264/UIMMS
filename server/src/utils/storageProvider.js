import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import AppError from './AppError.js';
import env from '../config/env.js';

/**
 * File-upload storage foundation (ADR-SEC-09).
 *
 * Security controls implemented here:
 *  - MIME allowlist (declared MIME + whitelisted extension derived from MIME,
 *    never from the client-supplied original name).
 *  - Random UUID filenames (no original names on disk).
 *  - No executable extensions; PDF/PNG/JPEG only.
 *  - Size limit from env.MAX_FILE_SIZE_BYTES (default 10 MB).
 *  - Storage directory is outside public/web roots.
 *  - Path resolution is confined to the storage directory (no traversal).
 *  - Download/stream only through authorized endpoints (never static serving).
 */

const MIME_EXTENSIONS = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

const ALLOWED_MIME_TYPES = new Set(Object.keys(MIME_EXTENSIONS));

const DOCUMENTS_DIR = env.DOCUMENTS_DIR;

export function ensureStorageDir(dir = DOCUMENTS_DIR) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function isAllowedMimeType(mimetype) {
  return ALLOWED_MIME_TYPES.has(mimetype);
}

export function generateSafeFileName(mimetype) {
  const ext = MIME_EXTENSIONS[mimetype];
  if (!ext) {
    throw new AppError('Unsupported file type', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  }
  return `${randomUUID()}${ext}`;
}

export function getStoredFilePath(fileName) {
  const root = path.resolve(DOCUMENTS_DIR);
  const resolved = path.resolve(root, path.basename(fileName));
  if (!resolved.startsWith(root + path.sep)) {
    throw new AppError('Invalid file path', { status: 400, code: 'INVALID_FILE_PATH' });
  }
  return resolved;
}

/** Cheap magic-byte check for the allowed types. */
export function verifyFileSignature(filePath, mimetype) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, buf, 0, 8, 0);
    fs.closeSync(fd);
    const head = buf.subarray(0, bytesRead);
    if (mimetype === 'application/pdf') return head.subarray(0, 4).equals(Buffer.from('%PDF'));
    if (mimetype === 'image/png') return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    if (mimetype === 'image/jpeg') return head[0] === 0xff && head[1] === 0xd8;
    return false;
  } catch {
    return false;
  }
}

/** Remove a stored file; missing files are treated as success. */
export function removeStoredFile(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      cb(null, ensureStorageDir());
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    try {
      cb(null, generateSafeFileName(file.mimetype));
    } catch (err) {
      cb(err);
    }
  },
});

const fileFilter = (_req, file, cb) => {
  if (!isAllowedMimeType(file.mimetype)) {
    return cb(new AppError('Unsupported file type', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' }));
  }
  return cb(null, true);
};

/**
 * multer middleware applying the whole-file allowlist/size rules and
 * translating multer errors into the API error contract.
 */
export function uploadDocumentFile(fieldName = 'file') {
  const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: env.MAX_FILE_SIZE_BYTES, files: 1 },
  });
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err) => {
      if (!err) return next();
      if (err instanceof AppError) return next(err);
      if (err?.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('File too large', { status: 400, code: 'FILE_TOO_LARGE' }));
      }
      return next(new AppError(err?.message || 'Upload failed', { status: 400, code: 'UPLOAD_FAILED' }));
    });
  };
}

export default {
  ensureStorageDir,
  isAllowedMimeType,
  generateSafeFileName,
  getStoredFilePath,
  verifyFileSignature,
  removeStoredFile,
  uploadDocumentFile,
};