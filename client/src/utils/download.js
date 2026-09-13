import { getAccessToken } from '../services/api';
import { ACCESS_TOKEN_KEY } from '../services/api';

/**
 * Download a support-letter PDF (or any authenticated binary endpoint).
 * Fetches with the access token in the URL context where a blob is returned.
 */
export async function downloadAuthenticatedFile(path, fallbackName = 'document.pdf') {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  const url = `${apiBase}${path}`;

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${getAccessToken()}` },
    });
  } catch {
    // Network level failure fall back to opening the URL directly.
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }

  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match ? match[1] : fallbackName;

  const urlObject = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = urlObject;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(urlObject), 10000);
}

export { ACCESS_TOKEN_KEY };