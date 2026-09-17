import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * University Branding Configuration service (Phase G).
 *
 * Only COORDINATOR can create/update branding config.
 * All authenticated users can read the active config (needed for document headers).
 * Sensitive assets (stamp, signature paths) are NEVER returned to non-admin roles.
 */

// ─── Get active config ────────────────────────────────────────────────────────

export async function getActive(user) {
  const prisma = getPrisma();
  const config = await prisma.universityBrandingConfig.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!config) return null;
  return sanitize(config, user);
}

export async function getById(id, user) {
  const prisma = getPrisma();
  const config = await prisma.universityBrandingConfig.findUnique({ where: { id } });
  if (!config) throw new AppError('Branding config not found', 404, 'NOT_FOUND');
  return sanitize(config, user);
}

export async function list(user, { page = 1, limit = 20 } = {}) {
  if (!user.roles.includes('COORDINATOR'))
    throw new AppError('Only coordinators can list branding configs', 403, 'FORBIDDEN');
  const prisma = getPrisma();
  const [rows, total] = await Promise.all([
    prisma.universityBrandingConfig.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.universityBrandingConfig.count(),
  ]);
  return { rows: rows.map(r => sanitize(r, user)), total };
}

// ─── Create / Update (COORDINATOR only) ──────────────────────────────────────

export async function create(user, data, req) {
  if (!user.roles.includes('COORDINATOR'))
    throw new AppError('Only coordinators can manage branding config', 403, 'FORBIDDEN');
  const prisma = getPrisma();

  const config = await prisma.universityBrandingConfig.create({
    data: {
      universityName:       data.universityName,
      collegeName:          data.collegeName          ?? null,
      address:              data.address              ?? null,
      phone:                data.phone                ?? null,
      email:                data.email                ?? null,
      website:              data.website              ?? null,
      logoFilePath:         data.logoFilePath         ?? null,
      stampFilePath:        data.stampFilePath        ?? null,
      authorizedSignaturePath: data.authorizedSignaturePath ?? null,
      referencePrefix:      data.referencePrefix      ?? 'REF',
      referenceStartNumber: data.referenceStartNumber ?? 1,
      referenceCurrentNumber: data.referenceStartNumber ?? 1,
      isActive:             data.isActive ?? true,
      createdByUserId:      user.id,
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.BRANDING_CONFIG_CREATED,
    entityType: 'UniversityBrandingConfig', entityId: config.id,
    newValue: JSON.stringify({ universityName: config.universityName }),
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return sanitize(config, user);
}

export async function update(user, id, data, req) {
  if (!user.roles.includes('COORDINATOR'))
    throw new AppError('Only coordinators can manage branding config', 403, 'FORBIDDEN');
  const prisma = getPrisma();

  const existing = await prisma.universityBrandingConfig.findUnique({ where: { id } });
  if (!existing) throw new AppError('Branding config not found', 404, 'NOT_FOUND');

  const updated = await prisma.universityBrandingConfig.update({
    where: { id },
    data: {
      ...(data.universityName       !== undefined && { universityName: data.universityName }),
      ...(data.collegeName          !== undefined && { collegeName: data.collegeName }),
      ...(data.address              !== undefined && { address: data.address }),
      ...(data.phone                !== undefined && { phone: data.phone }),
      ...(data.email                !== undefined && { email: data.email }),
      ...(data.website              !== undefined && { website: data.website }),
      ...(data.referencePrefix      !== undefined && { referencePrefix: data.referencePrefix }),
      ...(data.isActive             !== undefined && { isActive: data.isActive }),
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.BRANDING_CONFIG_UPDATED,
    entityType: 'UniversityBrandingConfig', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return sanitize(updated, user);
}

/**
 * Generate the next official reference number in the sequence.
 * Called inside a transaction when issuing an official document.
 */
export async function nextReferenceNumber(tx) {
  const prisma = tx ?? getPrisma();
  const config = await prisma.universityBrandingConfig.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!config) return 'REF/001';

  const next = config.referenceCurrentNumber + 1;
  await prisma.universityBrandingConfig.update({
    where: { id: config.id },
    data: { referenceCurrentNumber: next },
  });

  return `${config.referencePrefix}/${String(next).padStart(4, '0')}`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sanitize(config, user) {
  const isAdmin = user?.roles?.some(r => ['COORDINATOR', 'HOD'].includes(r));
  const out = { ...config };
  if (!isAdmin) {
    // Don't expose stamp/signature file paths to non-admins
    delete out.stampFilePath;
    delete out.authorizedSignaturePath;
  }
  return out;
}
