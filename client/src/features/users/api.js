import api from '../../services/api';

export function getUserMe() {
  return api.get('/users/me').then((body) => body.data);
}

export function updateUserMe(payload) {
  return api.patch('/users/me', payload).then((body) => body.data);
}

export default { getUserMe, updateUserMe };