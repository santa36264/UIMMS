import api from '../../services/api';

export function getActiveBranding() {
  return api.get('/branding-config/active').then(b => b.data);
}

export function listBrandingConfigs(params = {}) {
  return api.get('/branding-config').then(b => b.data || []);
}

export function getBrandingConfig(id) {
  return api.get(`/branding-config/${id}`).then(b => b.data);
}

export function createBrandingConfig(payload) {
  return api.post('/branding-config', payload).then(b => b.data);
}

export function updateBrandingConfig(id, payload) {
  return api.patch(`/branding-config/${id}`, payload).then(b => b.data);
}
