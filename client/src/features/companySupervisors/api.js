import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listCompanySupervisors(params = {}) {
  return api.get(`/company-supervisors${buildQuery(params)}`);
}

export function getCompanySupervisor(id) {
  return api.get(`/company-supervisors/${id}`).then((body) => body.data);
}

export function createCompanySupervisor(payload) {
  return api.post('/company-supervisors', payload).then((body) => body.data);
}

export function updateCompanySupervisor(id, payload) {
  return api.patch(`/company-supervisors/${id}`, payload).then((body) => body.data);
}

export function setCompanySupervisorStatus(id, isActive) {
  return api
    .patch(`/company-supervisors/${id}/status`, { isActive })
    .then((body) => body.data);
}

export function getOwnProfile() {
  return api.get('/company-supervisors/me').then((body) => body.data);
}

export function listOwnStudents(params = {}) {
  return api.get(`/company-supervisors/me/students${buildQuery(params)}`);
}

export function listOwnPlacements(params = {}) {
  return api.get(`/company-supervisors/me/placements${buildQuery(params)}`);
}

export const COMPANY_SUPERVISOR_FORM_FIELDS = [
  ['firstName', 'First name', 'text', true],
  ['lastName', 'Last name', 'text', true],
  ['email', 'Email', 'email', true],
  ['organizationId', 'Organization', 'select', true],
  ['jobTitle', 'Job title', 'text', false],
  ['isPrimary', 'Primary contact', 'checkbox', false],
  ['temporaryPassword', 'Temporary password', 'text', false],
];