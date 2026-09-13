import { listAssignments } from '../features/supervisorAssignments/api';
import { listDefenseSessions } from '../features/defense/api';
import { listFinalResults } from '../features/finalResults/api';
import { listHodProfiles } from '../features/hodProfiles/api';

/**
 * There is no dedicated /academic-years or /departments catalog endpoint
 * (confirmed in the backend audit). These helpers derive the distinct scope
 * options from enriched resources that already carry {id,name} of the
 * academic year and department, so the UI never invents data.
 */
async function collect(sources, pickFn) {
  const seen = new Map();
  for (const { promise, keyOf } of sources) {
    try {
      const body = await promise;
      for (const item of (body.items || [])) {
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

export async function loadAcademicYearOptions() {
  return collect(
    [
      { promise: listAssignments({ limit: 200 }), keyOf: (a) => a.placement?.academicYear },
      { promise: listDefenseSessions({ limit: 200 }), keyOf: (s) => s.academicYear },
      { promise: listFinalResults({ limit: 200 }), keyOf: (r) => r.placement?.academicYear },
    ],
  );
}

export async function loadDepartmentOptions() {
  return collect(
    [
      { promise: listAssignments({ limit: 200 }), keyOf: (a) => a.placement?.department },
      { promise: listDefenseSessions({ limit: 200 }), keyOf: (s) => s.department },
      { promise: listFinalResults({ limit: 200 }), keyOf: (r) => r.placement?.department },
      { promise: listHodProfiles({ limit: 200 }), keyOf: (h) => h.department },
    ],
  );
}