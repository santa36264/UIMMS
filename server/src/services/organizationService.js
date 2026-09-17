import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Organizations + organization contacts service.
 *
 * Organizations are PERSISTENT institutional records: one record per real
 * organization across academic years and departments. They are never
 * physically deleted; deactivation (isActive=false) keeps history intact.
 */

const ORGANIZATION_ALLOWED_SORT = ['name', 'city', 'createdAt'];

const ORG_SELECT = {
  id: true,
  name: true,
  legalName: true,
  organizationType: true,
  industry: true,
  address: true,
  city: true,
  region: true,
  country: true,
  phone: true,
  email: true,
  website: true,
  description: true,
  isVerified: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

// ============================================================
// ORGANIZATIONS
// ============================================================

export async function listOrganizations(query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const where = {
    ...(query.search ? { name: { contains: query.search } } : {}),
    ...(query.city ? { city: { contains: query.city } } : {}),
    // Accept both ?type= and ?organizationType= from the client
    ...((query.type || query.organizationType) ? { organizationType: query.type || query.organizationType } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.organization.findMany({
      where,
      orderBy: buildSortedOrder(query.sortBy, query.sortOrder, ORGANIZATION_ALLOWED_SORT),
      skip: (page - 1) * limit,
      take: limit,
      select: ORG_SELECT,
    }),
    prisma.organization.count({ where }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function getOrganization(id) {
  const prisma = getPrisma();
  const organization = await prisma.organization.findUnique({
    where: { id },
    select: ORG_SELECT,
  });
  if (!organization) {
    throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
  }
  return organization;
}

export async function createOrganization(payload, actor, req) {
  const prisma = getPrisma();

  // Normalize empty email to null
  const emailToUse = payload.email?.trim() || null;

  // Check global email uniqueness across Users AND Organizations
  if (emailToUse) {
    const [existingUser, existingOrg] = await Promise.all([
      prisma.user.findUnique({ where: { email: emailToUse.toLowerCase() } }),
      prisma.organization.findFirst({ where: { email: emailToUse.toLowerCase() } }),
    ]);
    
    if (existingUser) {
      throw new AppError('Email address is already in use by a user account', { status: 409, code: 'CONFLICT' });
    }
    if (existingOrg) {
      throw new AppError('Email address is already in use by another organization', { status: 409, code: 'CONFLICT' });
    }
  }

  // Server-controlled defaults: isVerified=false, isActive=true (never client-set).
  const organization = await prisma.organization.create({
    data: {
      name: payload.name,
      legalName: payload.legalName,
      organizationType: payload.organizationType,
      industry: payload.industry,
      address: payload.address,
      city: payload.city,
      region: payload.region,
      country: payload.country,
      phone: payload.phone,
      email: emailToUse,
      website: payload.website,
      description: payload.description,
    },
    select: ORG_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.ORGANIZATION_CREATED,
    entityType: 'Organization',
    entityId: organization.id,
    newValue: { name: organization.name },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return organization;
}

export async function updateOrganization(id, payload, actor, req) {
  const prisma = getPrisma();

  const existing = await prisma.organization.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Normalize empty email to null
  const emailToUse = payload.email !== undefined 
    ? (payload.email?.trim() || null) 
    : undefined;

  // Check global email uniqueness if email is being changed
  if (emailToUse !== undefined && emailToUse !== existing.email) {
    if (emailToUse) {
      const [existingUser, existingOrg] = await Promise.all([
        prisma.user.findUnique({ where: { email: emailToUse.toLowerCase() } }),
        prisma.organization.findFirst({ where: { email: emailToUse.toLowerCase() } }),
      ]);
      
      if (existingUser) {
        throw new AppError('Email address is already in use by a user account', { status: 409, code: 'CONFLICT' });
      }
      if (existingOrg && existingOrg.id !== id) {
        throw new AppError('Email address is already in use by another organization', { status: 409, code: 'CONFLICT' });
      }
    }
  }

  const data = {
    name: payload.name,
    legalName: payload.legalName,
    organizationType: payload.organizationType,
    industry: payload.industry,
    address: payload.address,
    city: payload.city,
    region: payload.region,
    country: payload.country,
    phone: payload.phone,
    email: emailToUse,
    website: payload.website,
    description: payload.description,
  };
  if (payload.isActive !== undefined) data.isActive = payload.isActive;
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key];
  }

  const organization = await prisma.organization.update({
    where: { id },
    data,
    select: ORG_SELECT,
  });

  const action =
    existing.isActive === true && organization.isActive === false
      ? AuditAction.ORGANIZATION_DEACTIVATED
      : AuditAction.ORGANIZATION_UPDATED;

  await writeAuditLog({
    userId: actor.id,
    action,
    entityType: 'Organization',
    entityId: organization.id,
    oldValue: { isActive: existing.isActive },
    newValue: { isActive: organization.isActive },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return organization;
}

// ============================================================
// ORGANIZATION CONTACTS
// ============================================================

const CONTACT_SELECT = {
  id: true,
  organizationId: true,
  name: true,
  jobTitle: true,
  email: true,
  phone: true,
  isPrimary: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

async function assertOrganizationExists(id) {
  const prisma = getPrisma();
  const count = await prisma.organization.count({ where: { id } });
  if (count === 0) {
    throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
  }
}

export async function listContacts(organizationId, query) {
  const prisma = getPrisma();

  await assertOrganizationExists(organizationId);

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const where = {
    organizationId,
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.organizationContact.findMany({
      where,
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: CONTACT_SELECT,
    }),
    prisma.organizationContact.count({ where }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function addContact(organizationId, payload, actor, req) {
  const prisma = getPrisma();
  await assertOrganizationExists(organizationId);

  const { contact } = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.organizationContact.updateMany({
        where: { organizationId },
        data: { isPrimary: false },
      });
    }

    const contact = await tx.organizationContact.create({
      data: {
        organizationId,
        name: payload.name,
        jobTitle: payload.jobTitle,
        email: payload.email,
        phone: payload.phone,
        isPrimary: payload.isPrimary ?? false,
      },
      select: CONTACT_SELECT,
    });

    return { contact };
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.CONTACT_ADDED,
    entityType: 'OrganizationContact',
    entityId: contact.id,
    newValue: { name: contact.name, isPrimary: contact.isPrimary },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return contact;
}

export async function updateContact(organizationId, contactId, payload, actor, req) {
  const prisma = getPrisma();
  await assertOrganizationExists(organizationId);

  const existing = await prisma.organizationContact.findUnique({ where: { id: contactId } });
  if (!existing || existing.organizationId !== organizationId) {
    throw new AppError('Contact not found', { status: 404, code: 'NOT_FOUND' });
  }

  const data = {
    name: payload.name,
    jobTitle: payload.jobTitle,
    email: payload.email,
    phone: payload.phone,
    isPrimary: payload.isPrimary,
    isActive: payload.isActive,
  };
  if (payload.isPrimary === undefined) delete data.isPrimary;
  if (payload.isActive === undefined) delete data.isActive;
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key];
  }

  const { contact } = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary === true) {
      await tx.organizationContact.updateMany({
        where: { organizationId, id: { not: contactId } },
        data: { isPrimary: false },
      });
    }

    const contact = await tx.organizationContact.update({
      where: { id: contactId },
      data,
      select: CONTACT_SELECT,
    });

    return { contact };
  });

  const action =
    existing.isActive === true && contact.isActive === false
      ? AuditAction.CONTACT_DEACTIVATED
      : AuditAction.CONTACT_UPDATED;

  await writeAuditLog({
    userId: actor.id,
    action,
    entityType: 'OrganizationContact',
    entityId: contact.id,
    oldValue: { isPrimary: existing.isPrimary, isActive: existing.isActive },
    newValue: { isPrimary: contact.isPrimary, isActive: contact.isActive },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return contact;
}

export default {
  listOrganizations,
  getOrganization,
  createOrganization,
  updateOrganization,
  listContacts,
  addContact,
  updateContact,
};