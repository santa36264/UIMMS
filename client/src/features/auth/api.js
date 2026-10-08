import api from '../../services/api';
import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../../services/api';

/**
 * Auth management API (Phase 3).
 *
 * changePassword / forgotPassword / resetPassword are JSON contracts under
 * /auth; uploadProfilePhoto posts multipart to /auth/me/photo. The photo URL
 * is the random server filename served at /public/profile-photos/:name.
 */
export function changePassword(payload) {
  return api.post('/auth/change-password', payload).then((body) => body.data);
}

export function forgotPassword(email) {
  return api.post('/auth/forgot-password', { email }).then((body) => body.data);
}

export function resetPassword(token, newPassword) {
  return api.post('/auth/reset-password', { token, newPassword }).then((body) => body.data);
}

export function activateAccount(token, newPassword) {
  return api.post('/auth/activate', { token, newPassword }).then((body) => body.data);
}

export function resendActivationEmail(email) {
  return api.post('/auth/resend-activation', { email }).then((body) => body.data);
}

export function uploadProfilePhoto(file) {
  const fd = new FormData();
  fd.append('photo', file);
  return api.post('/auth/me/photo', fd).then((body) => body.data);
}

export function profilePhotoUrl(photoName) {
  if (!photoName) return null;
  return `${api.defaults.baseURL}/public/profile-photos/${photoName}`;
}

/** Force-local supersession after a password change (server revokes sessions). */
export function clearLocalSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem('ui_active_role');
}

export default { 
  changePassword, 
  forgotPassword, 
  resetPassword, 
  activateAccount,
  resendActivationEmail,
  uploadProfilePhoto, 
  profilePhotoUrl, 
  clearLocalSession 
};