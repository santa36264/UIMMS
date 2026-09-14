import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Read-only catalog endpoints.
 *
 * The server exposes two equivalent URL sets (both are authenticated):
 *   /api/v1/catalogs/departments   — original implementation path
 *   /api/v1/departments            — Stage 05 contract path (alias)
 *
 * The client calls the Stage 05 contract paths so that any external spec
 * or test that references the documented API works without adjustment.
 */

export function listDepartments(params = {}) {
  return api.get(`/departments${buildQuery(params)}`).then((body) => body.data || []);
}

export function listAcademicYears(params = {}) {
  return api.get(`/academic-years${buildQuery(params)}`).then((body) => body.data || []);
}

export function listSemesters(params = {}) {
  return api.get(`/semesters${buildQuery(params)}`).then((body) => body.data || []);
}

export default { listDepartments, listAcademicYears, listSemesters };
