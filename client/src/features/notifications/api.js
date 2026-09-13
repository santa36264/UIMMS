import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listNotifications(params = {}) {
  return api.get(`/notifications${buildQuery(params)}`);
}

export function getNotification(id) {
  return api.get(`/notifications/${id}`).then((body) => body.data);
}

export function markNotificationRead(id) {
  return api.patch(`/notifications/${id}/read`, {}).then((body) => body.data);
}

export function markAllNotificationsRead() {
  return api.patch('/notifications/read-all', {}).then((body) => body.data);
}