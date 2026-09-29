import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { verifySupportLetter } from '../features/public/api';
import BrandShell from '../components/brand/BrandShell';
import BrandCard from '../components/brand/BrandCard';
import Button from '../components/ui/Button';
import { getErrorMessage } from '../services/api';

const CheckIcon = (
  <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
  </svg>
);

const CrossIcon = (
  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const CopyIcon = (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184"
    />
  </svg>
);

const SearchIcon = (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
    />
  </svg>
);

const InfoRow = ({ label, value, mono = false }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
    <dt className="text-sm text-slate-500">{label}</dt>
    <dd
      className={`text-sm font-semibold text-slate-900 ${mono ? 'font-mono tracking-tight' : ''}`}
    >
      {value || <span className="font-normal text-slate-400">—</span>}
    </dd>
  </div>
);

/** Placement status badge, mirroring the status colours used across the app. */
function StatusPill({ status }) {
  if (!status) return null;
  const tone = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    COMPLETED: 'bg-brand-50 text-brand-700 ring-brand-600/20',
    COMPANY_ACCEPTED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    LETTER_GENERATED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    TERMINATED: 'bg-red-50 text-red-700 ring-red-600/20',
    CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  }[status] || 'bg-slate-100 text-slate-600 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone}`}
    >
      {status.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}
    </span>
  );
}

function VerifiedResult({ result }) {
  const [copied, setCopied] = useState(false);

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(result.letterNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable — the number is visible on screen anyway */
    }
  };

  return (
    <div className="mt-6 animate-fade-rise">
      <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
          {CheckIcon}
        </span>
        <div>
          <p className="text-sm font-semibold text-emerald-900">Authentic support letter</p>
          <p className="text-xs text-emerald-700">
            This code matches a letter issued by the university.
          </p>
        </div>
      </div>

      <dl className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <dt className="text-sm text-slate-500">Letter number</dt>
          <dd className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold tracking-tight text-slate-900">
              {result.letterNumber}
            </span>
            <button
              type="button"
              onClick={copyNumber}
              className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Copy letter number"
              title="Copy letter number"
            >
              {CopyIcon}
            </button>
            <span
              className={`text-xs font-medium text-emerald-600 transition-opacity ${
                copied ? 'opacity-100' : 'opacity-0'
              }`}
              aria-live="polite"
            >
              Copied
            </span>
          </dd>
        </div>
        <InfoRow label="Organization" value={result.organization} />
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <dt className="text-sm text-slate-500">Placement status</dt>
          <dd>
            <StatusPill status={result.placementStatus} />
          </dd>
        </div>
        <InfoRow
          label="Issue date"
          value={result.issueDate ? new Date(result.issueDate).toLocaleDateString() : ''}
        />
      </dl>

      <p className="mt-4 text-xs text-slate-500">
        This confirms the letter was issued and has not been revoked. It does not
        disclose any personal information about the student.
      </p>
    </div>
  );
}

function InvalidResult() {
  return (
    <div className="mt-6 animate-fade-rise rounded-lg border border-red-200 bg-red-50 px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
          {CrossIcon}
        </span>
        <div>
          <p className="text-sm font-semibold text-red-900">Code not recognised</p>
          <p className="mt-1 text-sm text-red-800">
            We could not find a support letter for that code. Check for typing
            mistakes and try again.
          </p>
          <p className="mt-2 text-xs text-red-700">
            A valid code looks like <span className="font-mono font-semibold">SL-2026-00002</span>,
            or is the long code printed under the QR code on the letter.
          </p>
          <p className="mt-2 text-xs text-red-700">
            If you are certain the letter is genuine, contact the internship
            coordinator.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  const { code } = useParams();
  const [input, setInput] = useState(code || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const ranFor = useRef(null);

  const run = useCallback(async (raw) => {
    const value = (raw || '').trim();
    if (!value) {
      setError('Enter a verification code.');
      return;
    }
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const data = await verifySupportLetter(value);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(getErrorMessage(err) || 'Could not verify this code. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // A QR link already carries the code, so verify it on arrival instead of
  // making the person retype what is in the address bar.
  useEffect(() => {
    if (!code) return;
    setInput(code);
    if (ranFor.current === code) return;
    ranFor.current = code;
    run(code);
  }, [code, run]);

  const handleSubmit = (e) => {
    e.preventDefault();
    run(input);
  };

  return (
    <BrandShell wide>
      <BrandCard>
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
            {SearchIcon}
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Verify a support letter
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Enter the verification code printed on the letter to confirm it was
            issued by the university.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6" noValidate>
          <label
            htmlFor="verification-code"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Verification code
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-slate-400"
              aria-hidden="true"
            >
              {SearchIcon}
            </span>
            <input
              id="verification-code"
              name="verificationCode"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="SL-2026-00002"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck="false"
              aria-describedby="verification-code-hint"
              className="block w-full rounded-md border border-slate-300 bg-white py-2.5 pl-10 pr-3 font-mono text-sm tracking-wide text-slate-900 shadow-sm placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </div>
          <p id="verification-code-hint" className="mt-1.5 text-xs text-slate-500">
            Use the letter number (<span className="font-mono">SL-2026-00002</span>) or
            the long code under the QR code.
          </p>

          {error && (
            <p className="mt-3 text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant="brand"
            loading={loading}
            className="mt-4 w-full"
            size="lg"
          >
            {loading ? 'Checking…' : 'Verify letter'}
          </Button>
        </form>

        {result && (result.valid ? <VerifiedResult result={result} /> : <InvalidResult />)}
      </BrandCard>
    </BrandShell>
  );
}
