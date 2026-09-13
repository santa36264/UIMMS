import { success } from '../utils/apiResponse.js';
import * as svc from '../services/notificationService.js';

export async function list(req, res, next) {
  try {
    const result = await svc.listNotifications(req.user, req.query);
    return success(res, { message: 'Notifications retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const notification = await svc.getNotification(req.params.id, req.user);
    return success(res, { message: 'Notification retrieved', data: notification });
  } catch (err) { return next(err); }
}

export async function markAsRead(req, res, next) {
  try {
    const notification = await svc.markAsRead(req.params.id, req.user, req);
    return success(res, { message: 'Notification marked as read', data: notification });
  } catch (err) { return next(err); }
}

export async function markAllRead(req, res, next) {
  try {
    const result = await svc.markAllAsRead(req.user, req);
    return success(res, { message: 'All notifications marked as read', data: result });
  } catch (err) { return next(err); }
}

export default { list, getById, markAsRead, markAllRead };