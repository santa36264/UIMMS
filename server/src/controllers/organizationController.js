import { success } from '../utils/apiResponse.js';
import * as organizationService from '../services/organizationService.js';

/**
 * Organizations controller (thin). All logic lives in organizationService.
 */

export async function listOrganizations(req, res, next) {
  try {
    const { items, meta } = await organizationService.listOrganizations(req.query);
    return success(res, { message: 'Organizations retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getOrganization(req, res, next) {
  try {
    const organization = await organizationService.getOrganization(req.params.id);
    return success(res, { message: 'Organization retrieved', data: organization });
  } catch (err) {
    return next(err);
  }
}

export async function createOrganization(req, res, next) {
  try {
    const organization = await organizationService.createOrganization(req.body, req.user, req);
    return success(res, { status: 201, message: 'Organization created', data: organization });
  } catch (err) {
    return next(err);
  }
}

export async function updateOrganization(req, res, next) {
  try {
    const organization = await organizationService.updateOrganization(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Organization updated', data: organization });
  } catch (err) {
    return next(err);
  }
}

export async function listContacts(req, res, next) {
  try {
    const { items, meta } = await organizationService.listContacts(req.params.id, req.query);
    return success(res, { message: 'Organization contacts retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function addContact(req, res, next) {
  try {
    const contact = await organizationService.addContact(req.params.id, req.body, req.user, req);
    return success(res, { status: 201, message: 'Contact added', data: contact });
  } catch (err) {
    return next(err);
  }
}

export async function updateContact(req, res, next) {
  try {
    const contact = await organizationService.updateContact(
      req.params.id,
      req.params.contactId,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Contact updated', data: contact });
  } catch (err) {
    return next(err);
  }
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