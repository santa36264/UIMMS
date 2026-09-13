/** Build a query string from an object, skipping null/undefined/empty values. */
export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return;
    search.set(key, String(value));
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

/** Merge a partial params object into an existing query string. */
export function mergeQuery(existing, patch) {
  const search = new URLSearchParams(existing);
  Object.entries(patch).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      search.delete(key);
    } else {
      search.set(key, String(value));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

export function readQuery(search, key) {
  return new URLSearchParams(search).get(key) || '';
}