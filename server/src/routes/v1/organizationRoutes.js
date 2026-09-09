import { Router } from 'express';
import * as organizationController from '../../controllers/organizationController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  organizationIdParamsSchema,
  listOrganizationsQuerySchema,
  createOrganizationSchema,
  updateOrganizationSchema,
  contactListQuerySchema,
  contactParamsSchema,
  createContactSchema,
  updateContactSchema,
} from '../../validators/organizationValidators.js';

/**
 * /api/v1/organizations
 *
 * Organizations (persistent records — never deleted; deactivated instead).
 * Management is COORDINATOR, HOD. Read is AUTHENTICATED.
 *
 *   GET   /organizations                         AUTHENTICATED      list/search/filter
 *   GET   /organizations/:id                     AUTHENTICATED      details
 *   POST  /organizations                         COORDINATOR, HOD   create
 *   PATCH /organizations/:id                     COORDINATOR, HOD   update / deactivate
 *   GET   /organizations/:id/contacts            AUTHENTICATED      list contacts
 *   POST  /organizations/:id/contacts            COORDINATOR, HOD   add contact
 *   PATCH /organizations/:id/contacts/:contactId COORDINATOR, HOD   update contact
 */
const router = Router();

router.use(authenticateRequest);

router.get('/', validate(listOrganizationsQuerySchema, 'query'), organizationController.listOrganizations);
router.get('/:id', validate(organizationIdParamsSchema, 'params'), organizationController.getOrganization);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(createOrganizationSchema),
  organizationController.createOrganization
);

router.patch(
  '/:id',
  requireRole('COORDINATOR', 'HOD'),
  validate(organizationIdParamsSchema, 'params'),
  validate(updateOrganizationSchema),
  organizationController.updateOrganization
);

router.get(
  '/:id/contacts',
  validate(organizationIdParamsSchema, 'params'),
  validate(contactListQuerySchema, 'query'),
  organizationController.listContacts
);

router.post(
  '/:id/contacts',
  requireRole('COORDINATOR', 'HOD'),
  validate(organizationIdParamsSchema, 'params'),
  validate(createContactSchema),
  organizationController.addContact
);

router.patch(
  '/:id/contacts/:contactId',
  requireRole('COORDINATOR', 'HOD'),
  validate(contactParamsSchema, 'params'),
  validate(updateContactSchema),
  organizationController.updateContact
);

export default router;