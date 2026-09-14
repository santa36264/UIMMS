import { useCallback, useEffect, useState } from 'react';
import { listPlacements } from '../placements/api';
import { getErrorMessage } from '../../services/api';

/**
 * Shared loader for "the student's placement".
 * Prefers an ACTIVE placement, then the most recent one; graders see their own
 * scoped list via the backend.
 */
export default function useStudentPlacement() {
  const [placement, setPlacement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const body = await listPlacements({ limit: 100 });
      const items = body.data || [];
      const active = items.find((p) => p.status === 'ACTIVE');
      setPlacement(active || items[0] || null);
    } catch (err) {
      setError(getErrorMessage(err));
      setPlacement(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { placement, loading, error, refresh: load };
}