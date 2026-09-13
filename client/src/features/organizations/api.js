import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listOrganizations(params = {}) {
  return api.get(`/organizations${buildQuery(params)}`);
}

export function getOrganization(id) {
  return api.get(`/organizations/${id}`).then((body) => body.data);
}

export function createOrganization(payload) {
  return api.post('/organizations', payload).then((body) => body.data);
}

export function updateOrganization(id, payload) {
  return api.patch(`/organizations/${id}`, payload).then((body) => body.data);
}

export function listContacts(organizationId, params = {}) {
  return api.get(`/organizations/${organizationId}/contacts${buildQuery(params)}`);
}

export function createContact(organizationId, payload) {
  return api.post(`/organizations/${organizationId}/contacts`, payload).then((body) => body.data);
}

export function updateContact(organizationId, contactId, payload) {
  return api
    .patch(`/organizations/${organizationId}/contacts/${contactId}`, payload)
    .then((body) => body.data);
}

const orgNameCache = new Map();

export async function getOrganizationName(id) {
  if (!id) return '—';
  if (orgNameCache.has(id)) return orgNameCache.get(id);
  try {
    const org = await getOrganization(id);
    const name = org?.name || '—';
    orgNameCache.set(id, name);
    return name;
  } catch {
    return '—';
  }
}

export const ORGANIZATION_FORM_FIELDS = [
  ['name', 'Organization name', 'text', true],
  ['legalName', 'Legal name', 'text', false],
  ['organizationType', 'Type', 'select', false],
  ['industry', 'Industry', 'text', false],
  ['city', 'City', 'text', false],
  ['region', 'Region', 'text', false],
  ['country', 'Country', 'text', false],
  ['address', 'Address', 'textarea', false],
  ['phone', 'Phone', 'text', false],
  ['email', 'Email', 'email', false],
  ['website', 'Website', 'url', false],
  ['description', 'Description', 'textarea', false],
];