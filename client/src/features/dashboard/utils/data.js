/**
 * Small, dependency-free normalization helpers for dashboard data.
 *
 * List endpoints return `{ data, meta }` envelopes (the axios interceptor
 * unwraps one level, so a settled result's `data` IS that envelope). A few
 * legacy helpers unwrap further (for example `listImportJobs`), so both shapes
 * are accepted here. Only server-provided `meta.total` is ever used as a
 * total — the length of a fetched page is never presented as one.
 */

export function listRows(result) {
  const body = result?.data;
  if (!body) return [];
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.items)) return body.items;
  if (Array.isArray(body.rows)) return body.rows;
  return [];
}

export function listTotal(result) {
  const body = result?.data;
  if (!body) return null;
  if (typeof body?.meta?.total === 'number') return body.meta.total;
  if (typeof body?.total === 'number') return body.total;
  return null;
}

export function valueOf(result) {
  if (!result || result.error || result.loading || result.skipped) return null;
  return result.data ?? null;
}

export function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Add only when every source is available; otherwise return null (Unavailable). */
export function sumAvailable(values) {
  if (!values.length || values.some((v) => !isNumber(v))) return null;
  return values.reduce((total, value) => total + value, 0);
}

export function attentionCounts(result) {
  const data = valueOf(result);
  if (!data) return null;
  const keys = ['noRecentActivity', 'pendingReports', 'returnedReports'];
  const counts = keys.map((key) => data.attention?.[key]?.count);
  if (counts.some((count) => !isNumber(count))) return null;
  return {
    noRecentActivity: counts[0],
    pendingReports: counts[1],
    returnedReports: counts[2],
    total: counts.reduce((sum, count) => sum + count, 0),
    notConfigured: isNumber(data.notConfigured?.count) ? data.notConfigured.count : null,
  };
}

export function placementStatusRows(counts, order) {
  if (!counts || typeof counts !== 'object') return [];
  return order
    .filter((status) => isNumber(counts[status]) && counts[status] > 0)
    .map((status) => ({ name: status, value: counts[status] }));
}

export function personName(user) {
  if (!user) return null;
  if (user.firstName || user.lastName) {
    return `${user.firstName || ''} ${user.lastName || ''}`.trim();
  }
  if (typeof user.name === 'string') return user.name;
  return null;
}

export function studentName(placement) {
  return personName(placement?.student?.user) || placement?.student?.studentId || null;
}

export function organizationName(row) {
  return row?.organization?.name || row?.organizationName || null;
}

/** True when a result failed; used to build explicit partial-failure banners. */
export function failedEntries(results, labels = {}) {
  return Object.entries(results || {})
    .filter(([, result]) => Boolean(result?.error))
    .map(([key, result]) => ({
      key,
      label: labels[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
      message: result.error,
      retry: result.retry,
    }));
}
