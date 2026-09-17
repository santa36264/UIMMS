import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Student management API module.
 * HOD: department is resolved server-side — never sent by the client.
 * Coordinator: must pass departmentId in the payload.
 */

export function listStudents(params = {}) {
  return api.get(`/students${buildQuery(params)}`);
}

export function createStudent(payload) {
  return api.post('/students', payload).then((body) => body.data);
}

export default { listStudents, createStudent };
