import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getErrorMessage } from '../../../services/api';

/**
 * Run labeled, read-only dashboard requests with Promise.allSettled.
 *
 * - Each definition is `{ key, request, enabled?, signature? }`. `request`
 *   must resolve to the raw API body; envelope shape (`{ data, meta }`) is
 *   preserved. `signature` should identify any resolved id the request uses.
 * - Failures are recorded per key (`error`) and never coerced into zero data.
 * - `retry(key)` refreshes just that source; `retry()` refreshes every source.
 * - Only sources whose enabled state/signature/version changed are re-run, so
 *   a single retry does not duplicate all other requests.
 */
export default function useDashboardRequests(definitions = []) {
  const definitionsRef = useRef(definitions);
  definitionsRef.current = definitions;

  // `signature` lets a dashboard mark a source as dependent on a resolved id
  // (for example, a student's placement). Changing it re-runs only that source
  // instead of leaving a stale response in place.
  const signature = useMemo(
    () =>
      definitions
        .map((d) => `${d.key}:${d.enabled === false ? 'off' : 'on'}:${d.signature || ''}`)
        .join('|'),
    [definitions]
  );

  const [versions, setVersions] = useState({});
  const [state, setState] = useState({});
  const lastRunRef = useRef({});

  useEffect(() => {
    let cancelled = false;
    const all = definitionsRef.current;
    const active = all.filter((definition) => definition.enabled !== false);
    const disabled = all.filter((definition) => definition.enabled === false);

    const runSignature = (definition, enabled) =>
      `${enabled ? 'on' : 'off'}:${definition.signature || ''}:${versions[definition.key] || 0}`;

    const changed = active.filter(
      (definition) => lastRunRef.current[definition.key] !== runSignature(definition, true)
    );

    for (const definition of changed) {
      lastRunRef.current[definition.key] = runSignature(definition, true);
    }

    if (disabled.length) {
      setState((previous) => {
        const next = { ...previous };
        for (const definition of disabled) {
          lastRunRef.current[definition.key] = runSignature(definition, false);
          next[definition.key] = { data: null, error: null, loading: false, skipped: true };
        }
        return next;
      });
    }

    if (changed.length) {
      setState((previous) => {
        const next = { ...previous };
        for (const definition of changed) {
          next[definition.key] = { ...(next[definition.key] || {}), loading: true, error: null, skipped: false };
        }
        return next;
      });

      Promise.allSettled(
        changed.map((definition) => Promise.resolve().then(() => definition.request()))
      ).then((settled) => {
        if (cancelled) return;
        setState((previous) => {
          const next = { ...previous };
          changed.forEach((definition, index) => {
            const outcome = settled[index];
            next[definition.key] =
              outcome.status === 'fulfilled'
                ? { data: outcome.value, error: null, loading: false, skipped: false }
                : { data: null, error: getErrorMessage(outcome.reason), loading: false, skipped: false };
          });
          return next;
        });
      });
    }

    return () => {
      cancelled = true;
      // React 18 StrictMode intentionally mounts effects twice in development.
      // The first run is cancelled before its promise settles, so its signature
      // must be invalidated or the second run would see "already requested" and
      // leave every card stuck in its loading state.
      for (const definition of changed) {
        if (lastRunRef.current[definition.key] === runSignature(definition, true)) {
          delete lastRunRef.current[definition.key];
        }
      }
    };
  }, [signature, versions]);

  const retryKey = useCallback((key) => {
    setVersions((previous) => ({ ...previous, [key]: (previous[key] || 0) + 1 }));
  }, []);

  const retryAll = useCallback(() => {
    setVersions((previous) => {
      const next = { ...previous };
      for (const definition of definitionsRef.current) {
        next[definition.key] = (previous[definition.key] || 0) + 1;
      }
      return next;
    });
  }, []);

  const results = useMemo(() => {
    const output = {};
    for (const definition of definitionsRef.current) {
      const current = state[definition.key] || { data: null, error: null, loading: true, skipped: false };
      output[definition.key] = { ...current, retry: () => retryKey(definition.key) };
    }
    return output;
  }, [state, signature, retryKey]);

  const loading = Object.values(results).some((result) => result.loading);
  const errors = Object.entries(results)
    .filter(([, result]) => Boolean(result.error))
    .map(([key, result]) => ({ key, message: result.error, retry: result.retry }));

  return { results, retry: retryAll, retryKey, loading, errors };
}
