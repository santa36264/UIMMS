import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listPlacements(params = {}) {
  return api.get(`/placements${buildQuery(params)}`);
}

export function getPlacement(id) {
  return api.get(`/placements/${id}`).then((body) => body.data);
}

export function createPlacementFromRequest(payload) {
  return api.post('/placements/from-request', payload).then((body) => body.data);
}

export function updatePlacement(id, payload) {
  return api.patch(`/placements/${id}`, payload).then((body) => body.data);
}

export function transitionPlacementStatus(id, status, reason) {
  return api.post(`/placements/${id}/status`, { status, reason: reason || undefined }).then((body) => body.data);
}

export function getPlacementStatusHistory(id) {
  return api.get(`/placements/${id}/status-history`).then((body) => body.data);
}

/**
 * Build reference option maps from all data sources that include academicYear
 * and department info. Used by coordinator/hod forms that require these IDs
 * (defense create, placement create — not from-request).
 */
export async function loadReferenceOptions() {
  const [eligible, sessions, results, workload] = await Promise.all([
    api.get('/supervisor-assignments/eligible-supervisors?limit=100').catch(() => ({ data: [] })),
    api.get('/defense-sessions?limit=100').catch(() => ({ data: [] })),
    api.get('/final-results?limit=100').catch(() => ({ data: [] })),
    api.get('/supervisor-assignments/workload').catch(() => ({ data: [], meta: {} })),
  ]);

  const years = new Map();
  const departments = new Map();

  function addItem(type, id, name) {
    if (!id || !name) return;
    const map = type === 'year' ? years : departments;
    map.set(id, { id, name });
  }

  // eligible supervisors: each supervisor has a department
  const eligibleData = eligible.data || [];
  for (const s of eligibleData) {
    addItem('year', s.academicYearId, s.academicYearName);
    if (s.department) addItem('department', s.department.id, s.department.name);
    if (s.user && s.user.department) addItem('department', s.user.department.id, s.user.department.name);
  }

  // workload meta carries the resolved academicYear
  if (workload.meta && workload.meta.academicYear) {
    addItem('year', workload.meta.academicYear.id, workload.meta.academicYear.name);
  }

  // defense sessions: academicYear + department
  const sessionItems = sessions.data?.items || [];
  for (const ds of sessionItems) {
    if (ds.academicYear) addItem('year', ds.academicYear.id, ds.academicYear.name);
    if (ds.department) addItem('department', ds.department.id, ds.department.name);
  }

  // final results: placement has academicYear + department
  const resultItems = results.data?.items || [];
  for (const r of resultItems) {
    const p = r.placement;
    if (p && p.academicYear) addItem('year', p.academicYear.id, p.academicYear.name);
    if (p && p.department) addItem('department', p.department.id, p.department.name);
  }

  return {
    academicYears: [...years.values()],
    departments: [...departments.values()],
  };
}