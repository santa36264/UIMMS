/**
 * Shared pagination + allowlisted-sort helpers (Stage 05 pagination contract).
 *
 * - Lists are ALWAYS paginated (no unlimited responses).
 * - `meta` reflects the effective page/limit after clamping.
 * - Sort fields are allowlisted per endpoint; arbitrary client field names are
 *   never passed into Prisma orderBy/filter structures.
 */

export function getPaginationMeta(total, page, limit) {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

/**
 * Build a safe Prisma `orderBy` object from an allowed sort-field set.
 * Falls back to the endpoint default when the field is not allowed.
 */
export function buildSortedOrder(sortBy, sortOrder, allowed, fallback = 'createdAt') {
  const field = allowed.includes(sortBy) ? sortBy : fallback;
  return [{ [field]: sortOrder === 'asc' ? 'asc' : 'desc' }];
}

export default { getPaginationMeta, buildSortedOrder };