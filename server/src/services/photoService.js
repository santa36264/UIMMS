import fs from 'node:fs/promises';
import path from 'node:path';
import AppError from '../utils/AppError.js';
import getPrisma from '../config/db.js';
import env from '../config/env.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Profile photo service (Phase 3).
 *
 * - Replace-on-upload: old photo files are removed best-effort.
 * - PhotoUrl stores only the random safe filename; files live in env.PHOTO_DIR
 *   and are served through the capability-style public endpoint.
 * - No path traversal is possible: filenames are generated server-side and the
 *   serve path is validated with a strict pattern.
 */

const SAFE_NAME = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|jpeg|png|webp)$/i;

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

export async function updatePhoto(userId, req) {
  if (!req.file) {
    throw new AppError('No photo file provided (field name: photo)', { status: 400, code: 'BAD_REQUEST' });
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { photoUrl: true } });
  if (!user) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (user.photoUrl) {
    const oldPath = path.join(env.PHOTO_DIR, path.basename(user.photoUrl));
    await fs.unlink(oldPath).catch(() => { /* best effort */ });
  }

  const photoUrl = req.file.filename;
  await prisma.user.update({ where: { id: userId }, data: { photoUrl } });

  await writeAuditLog({
    userId,
    action: AuditAction.PHOTO_UPDATED,
    entityType: 'User',
    entityId: userId,
    newValue: { photoUrl },
    ...auditCtx(req),
  });

  return { photoUrl };
}

/**
 * Serve a profile photo by safe random name. Capability-style: only accessible
 * to someone who knows the random filename. Returns NotFound for anything that
 * is not a current user photo.
 */
export async function servePhotoFile(filename, _req, res) {
  if (!SAFE_NAME.test(filename)) {
    throw new AppError('Photo not found', { status: 404, code: 'NOT_FOUND' });
  }

  const prisma = getPrisma();
  const owner = await prisma.user.findFirst({
    where: { photoUrl: filename },
    select: { id: true },
  });
  if (!owner) {
    throw new AppError('Photo not found', { status: 404, code: 'NOT_FOUND' });
  }

  const filePath = path.join(env.PHOTO_DIR, filename);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  return res.sendFile(filePath);
}

export const PhotoService = { updatePhoto, servePhotoFile };
export default PhotoService;