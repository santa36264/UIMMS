import api from '../../services/api';

/**
 * Public company evaluation via magic link (Master Fixation / ADR-SEC-07).
 * No login required — the backend validates the single-use token.
 */

export function getPublicEvaluation(token) {
  return api.get(`/public/company-evaluations/${token}`).then((body) => body.data);
}

export function submitPublicEvaluation(token, payload) {
  return api.post(`/public/company-evaluations/${token}`, payload).then((body) => body.data);
}

export default { getPublicEvaluation, submitPublicEvaluation };