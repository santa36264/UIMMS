import { listDepartments, listAcademicYears } from '../features/catalogs/api';
import { listAssignments } from '../features/supervisorAssignments/api';
import { listDefenseSessions } from '../features/defense/api';
import { listFinalResults } from '../features/finalResults/api';
import { listHodProfiles } from '../features/hodProfiles/api';
import { listPlacements } from '../features/placements/api';

/**
 * Option sources for academic-year / department dropdowns.
 *
 * Max limit accepted by every list validator is 100 (stage 05 contract).
 * The catalog endpoints (/departments, /academic-years) return all rows
 * without pagination and are the preferred source. When they are
 * unreachable the UI falls back to deriving distinct options from enriched
 * resources — all capped at limit:100.
 */

const LIMIT = 100; // server maximum (listXxx validators use max(100))

async function collect(sources, pickFn) {
  const seen = new Map();
  for (const { promise, keyOf } of sources) {
    try {
      const body = await promise;
      for (const item of (body.data || [])) {
        const value = keyOf(item);
        if (value && value.id && !seen.has(value.id)) {
          seen.set(value.id, value);
        }
      }
    } catch {
      /* a failing source is skipped */
    }
  }
  return [...seen.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

function toOptions(rows) {
  return (rows || [])
    .map((row) => ({ id: row.id, name: row.name?.trim() || row.code || row.id }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

export async function loadAcademicYearOptions() {
  try {
    const rows = await listAcademicYears();
    if (rows.length > 0) return toOptions(rows);
  } catch {
    /* fall through to the derived fallback */
  }
  // Fallback: derive from related resources (limit capped at 100)
  return collect([
    { promise: listAssignments({ limit: LIMIT }),    keyOf: (a) => a.placement?.academicYear },
    { promise: listDefenseSessions({ limit: LIMIT }), keyOf: (s) => s.academicYear },
    { promise: listFinalResults({ limit: LIMIT }),   keyOf: (r) => r.placement?.academicYear },
    { promise: listPlacements({ limit: LIMIT }),     keyOf: (p) => p.academicYear },
  ]);
}

export async function loadDepartmentOptions() {
  try {
    const rows = await listDepartments();
    if (rows.length > 0) return toOptions(rows);
  } catch {
    /* fall through to the derived fallback */
  }
  // Fallback: derive from related resources (limit capped at 100)
  return collect([
    { promise: listAssignments({ limit: LIMIT }),    keyOf: (a) => a.placement?.department },
    { promise: listDefenseSessions({ limit: LIMIT }), keyOf: (s) => s.department },
    { promise: listFinalResults({ limit: LIMIT }),   keyOf: (r) => r.placement?.department },
    { promise: listHodProfiles({ limit: LIMIT }),    keyOf: (h) => h.department },
    { promise: listPlacements({ limit: LIMIT }),     keyOf: (p) => p.department },
  ]);
}
