import { useEffect, useState } from 'react';
import api from '../services/api.js';

/**
 * Placeholder dashboard.
 * Shows a backend health indicator to prove React <-> Express connectivity.
 * Real dashboard content is implemented in a later stage.
 */
export default function DashboardPage() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    async function checkHealth() {
      try {
        const response = await api.get('/health');
        if (response.success) {
          setStatus('online');
        } else {
          setStatus('error');
        }
      } catch (error) {
        setStatus('offline');
      }
    }
    checkHealth();
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mt-1 text-sm text-slate-600">
        This is a placeholder page used to validate the frontend architecture.
      </p>

      <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-700">Backend connectivity</h2>
        <div className="mt-3 flex items-center gap-2">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              status === 'online'
                ? 'bg-green-500'
                : status === 'offline'
                ? 'bg-red-500'
                : 'bg-amber-400'
            }`}
          />
          <span className="text-sm text-slate-700">
            {status === 'online'
              ? 'Connected to UIMMS API'
              : status === 'offline'
              ? 'API unreachable'
              : 'Checking...'}
          </span>
        </div>
      </div>
    </div>
  );
}
