import { z } from 'zod';

/**
 * Organization + organization-contact request schemas (Zod).
 * `strict()` rejects unknown fields (mass-assignment prevention).
 * Only documented Stage 05 filter/sort params are accepted.
 */

export const OrganizationTypeValues = ['COMPANY', 'NGO', 'GOVERNMENT', 'OTHER'];

const uuid = z.uuid('Valid UUID required');

const boolString = z
  .enum(['true', 'false'], 'isActive must be true or false')
  .transform((v) => v === 'true')
  .optional();

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ============================================================
// ORGANIZATIONS
// ============================================================

export const organizationIdParamsSchema = z.object({ id: uuid }).strict();

export const listOrganizationsQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    type: z.enum(OrganizationTypeValues, 'Invalid organization type').optional(),
    organizationType: z.enum(OrganizationTypeValues, 'Invalid organization type').optional(),
    isActive: boolString,
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['name', 'city', 'createdAt']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createOrganizationSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required').max(200),
    legalName: z.string().trim().max(300).optional(),
    organizationType: z.enum(OrganizationTypeValues).default('COMPANY'),
    industry: z.string().trim().max(100).optional(),
    address: z.string().trim().max(2000).optional(),
    city: z.string().trim().max(100).optional(),
    region: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).default('Turkey'),
    phone: z.string().trim().max(30).optional(),
    email: z.string().trim().email('Invalid email address').max(255).optional().or(z.literal('')),
    website: z.string().trim().max(255).optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .strict();

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    legalName: z.string().trim().max(300).optional(),
    organizationType: z.enum(OrganizationTypeValues).optional(),
    industry: z.string().trim().max(100).optional(),
    address: z.string().trim().max(2000).optional(),
    city: z.string().trim().max(100).optional(),
    region: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(30).optional(),
    email: z.string().trim().email('Invalid email address').max(255).optional().or(z.literal('')),
    website: z.string().trim().max(255).optional(),
    description: z.string().trim().max(2000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

// ============================================================
// ORGANIZATION CONTACTS
// ============================================================

export const contactListQuerySchema = z
  .object({
    isActive: boolString,
    page: pageField,
    limit: limitField,
  })
  .strict();

export const contactParamsSchema = z.object({ id: uuid, contactId: uuid }).strict();

export const createContactSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required').max(200),
    jobTitle: z.string().trim().max(100).optional(),
    email: z.email('Invalid email address').max(255).optional(),
    phone: z.string().trim().max(30).optional(),
    isPrimary: z.boolean().optional(),
  })
  .strict();

export const updateContactSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    jobTitle: z.string().trim().max(100).optional(),
    email: z.email('Invalid email address').max(255).optional(),
    phone: z.string().trim().max(30).optional(),
    isPrimary: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export default {
  organizationIdParamsSchema,
  listOrganizationsQuerySchema,
  createOrganizationSchema,
  updateOrganizationSchema,
  contactListQuerySchema,
  contactParamsSchema,
  createContactSchema,
  updateContactSchema,
};