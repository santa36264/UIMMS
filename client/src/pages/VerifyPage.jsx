import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { verifySupportLetter } from '../features/public/api';
import Button from '../components/ui/Button';
import { getErrorMessage } from '../services/api';

function ResultCard({ result }) {
  if (!result || !result.valid) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center">
        <p className="text-sm font-medium text-red-700">This verification code is not valid.</p>
        <p className="mt-1 text-xs text-red-600">
          Contact the internship coordinator if you believe this is an error.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 text-sm">
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <p className="font-medium text-emerald-800">Support letter verified</p>
      </div>
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        <div className="flex justify-between px-4 py-2">
          <dt className="text-slate-500">Letter number</dt>
          <dd className="font-medium text-slate-800">{result.letterNumber || '—'}</dd>
        </div>
        <div className="flex justify-between px-4 py-2">
          <dt className="text-slate-500">Organization</dt>
          <dd className="font-medium text-slate-800">{result.organization?.name || '—'}</dd>
        </div>
        <div className="flex justify-between px-4 py-2">
          <dt className="text-slate-500">Placement status</dt>
          <dd className="font-medium text-slate-800">{result.placementStatus || '—'}</dd>
        </div>
        {result.issueDate && (
          <div className="flex justify-between px-4 py-2">
            <dt className="text-slate-500">Issue date</dt>
            <dd className="font-medium text-slate-800">
              {new Date(result.issueDate).toLocaleDateString()}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export default function VerifyPage() {
  const { code } = useParams();
  const [input, setInput] = useState(code || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e) => {
    e.preventDefault();
    const value = input.trim();
    if (!value) {
      setError('Enter a verification code.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await verifySupportLetter(value);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(getErrorMessage(err) || 'Could not verify this code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-900 px-4 py-8">
      <div className="w-full max-w-md">
        <div className="rounded-lg bg-white p-6 shadow-xl">
          <h1 className="text-lg font-semibold text-slate-900">Support letter verification</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter the verification code shown on the letter to confirm its authenticity.
          </p>

          <form onSubmit={handleVerify} className="mt-4 space-y-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. SL-2026-000123"
              className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
            {error && <p className="text-xs font-medium text-red-600">{error}</p>}
            <Button type="submit" loading={loading} className="w-full">
              Verify
            </Button>
          </form>

          {result && (
            <div className="mt-4">
              <ResultCard result={result} />
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-indigo-200">Powered by UIMMS</p>
      </div>
    </div>
  );
}