import api from '../../services/api';

export function verifySupportLetter(verificationCode) {
  return api.get(`/public/support-letters/${encodeURIComponent(verificationCode)}`).then((body) => body.data);
}