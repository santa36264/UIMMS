import { useEffect, useState } from 'react';

import { getMyReportingRequirements } from './api';

const STATE = {
  LOADING: 'LOADING',
  CONFIGURED: 'CONFIGURED',
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  ERROR: 'ERROR',
};

/**
 * ReportingRequirementsPanel (STUDENT)
 *
 * Fetches the authenticated student's own applicable internship reporting
 * requirements from GET /internship-configurations/me. The server is the
 * single source of truth: the student's identity, own active placement and
 * applicable configuration are resolved server-side from the session. This
 * component never sends studentId / departmentId / configurationId /
 * placementId and never hard-codes a reporting policy. If the server says
 * reporting requirements are not configured, it is shown explicitly.
 */
export default function ReportingRequirementsPanel() {
  const [state, setState] = useState(STATE.LOADING);
  const [error, setError] = useState(null);
  const [requirements, setRequirements] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await getMyReportingRequirements();
        if (!alive) return;
        setRequirements(data);
        setState(data?.configured === false ? STATE.NOT_CONFIGURED : STATE.CONFIGURED);
      } catch (e) {
        if (!alive) return;
        setError(
          e?.response?.status === 404 || e?.response?.status === 403
            ? ''
            : e?.message || 'Something went wrong.'
        );
        setState(STATE.ERROR);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (state === STATE.LOADING) {
    return (
      <section
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        data-testid="reporting-requirements-loading"
      >
        <h3 className="text-sm font-semibold text-slate-700">Reporting requirements</h3>
        <p role="status" className="mt-2 text-sm text-slate-500">Loading your reporting requirements…</p>
      </section>
    );
  }

  if (state === STATE.ERROR) {
    return (
      <section
        className="rounded-xl border border-red-200 bg-red-50 p-5"
        data-testid="reporting-requirements-error"
      >
        <h3 className="text-sm font-semibold text-red-700">Reporting requirements unavailable</h3>
        <p role="alert" className="mt-2 text-sm text-red-600">{error || 'Reporting requirements could not be loaded.'}</p>
      </section>
    );
  }

  if (state === STATE.NOT_CONFIGURED) {
    return (
      <section
        className="rounded-xl border border-amber-200 bg-amber-50 p-5"
        data-testid="reporting-requirements-not-configured"
      >
        <h3 className="text-sm font-semibold text-amber-800">
          Reporting requirements not yet configured
        </h3>
        <p className="mt-2 text-sm text-amber-700">
          Reporting requirements have not been configured for your internship placement yet.
        </p>
      </section>
    );
  }

  const items = Array.isArray(requirements?.requiredReportTypes)
    ? requirements.requiredReportTypes
    : [];

  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      data-testid="reporting-requirements-configured"
    >
      <h3 className="text-sm font-semibold text-slate-700">Reporting requirements</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No specific reporting requirements for your placement.
        </p>
      ) : (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
