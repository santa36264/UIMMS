import api from '../../services/api';

export function getInternshipProgress(placementId) {
  return api.get(`/internship-progress/${placementId}`).then((body) => body.data);
}