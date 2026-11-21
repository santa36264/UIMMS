import { formatDate } from '../../../utils/format';
import { CheckIcon } from './icons';

const JOURNEY_ORDER = [
  'DRAFT',
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'LETTER_GENERATED',
  'COMPANY_ACCEPTED',
  'ACTIVE',
  'COMPLETED',
];

const TERMINAL = ['REJECTED', 'CANCELLED', 'WITHDRAWN', 'FAILED', 'TRANSFERRED'];

/**
 * Personal, evidence-based internship journey. Every completed step is backed
 * by the placement status or by server-provided progress/evaluation totals.
 */
export default function StudentJourney({ placement, progress = null, evaluationCount = null }) {
  if (!placement) {
    return (
      <p className="text-sm text-slate-500">
        Your journey will appear here once a placement has been created for you.
      </p>
    );
  }

  const status = placement.status || 'DRAFT';
  const rank = JOURNEY_ORDER.indexOf(status);
  const blocked = TERMINAL.includes(status);
  const atLeast = (step) => !blocked && rank >= JOURNEY_ORDER.indexOf(step);
  const activities = progress?.dailyActivities?.total ?? null;
  const weekly = progress?.weeklyReports?.total ?? null;
  const hasReports = (activities !== null && activities > 0) || (weekly !== null && weekly > 0);

  const steps = [
    {
      label: 'Placement request',
      done: atLeast('REQUESTED'),
      detail: rank >= 0 ? `Current status: ${status}` : null,
    },
    {
      label: 'Placement approved',
      done: atLeast('APPROVED'),
      detail: placement.approvedAt ? `Approved ${formatDate(placement.approvedAt)}` : null,
    },
    {
      label: 'Company acceptance',
      done: atLeast('COMPANY_ACCEPTED'),
      detail: atLeast('COMPANY_ACCEPTED') ? 'Acceptance workflow completed' : 'Awaiting verified acceptance letter',
    },
    {
      label: 'Internship underway',
      done: atLeast('ACTIVE'),
      detail: placement.startDate ? `Started ${formatDate(placement.startDate)}` : null,
    },
    {
      label: 'Logbook & weekly reports',
      done: atLeast('ACTIVE') && hasReports,
      detail:
        activities !== null || weekly !== null
          ? `${activities ?? '—'} activities · ${weekly ?? '—'} weekly reports`
          : 'Reporting progress is unavailable',
    },
    {
      label: 'Evaluation feedback',
      done: atLeast('ACTIVE') && evaluationCount !== null && evaluationCount > 0,
      detail:
        evaluationCount === null
          ? 'Evaluation status is unavailable'
          : evaluationCount > 0
            ? `${evaluationCount} evaluation record(s) available`
            : 'No evaluations have been published yet',
    },
    {
      label: 'Internship completed',
      done: status === 'COMPLETED',
      detail: placement.completedAt ? `Completed ${formatDate(placement.completedAt)}` : null,
    },
  ];

  const firstPending = steps.findIndex((step) => !step.done);

  if (blocked) {
    return (
      <div>
        <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          This placement is currently <strong>{status}</strong>. The standard progression is not active.
        </p>
        <ol className="space-y-3">
          {steps.map((step) => (
            <li key={step.label} className="flex gap-3 text-sm text-slate-500">
              <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-slate-300" />
              <span>
                <span className="font-medium text-slate-600">{step.label}</span>
                {step.detail && <span className="block text-xs text-slate-400">{step.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <ol className="space-y-3">
      {steps.map((step, index) => {
        const isCurrent = index === firstPending;
        return (
          <li key={step.label} className="flex gap-3">
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                step.done
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : isCurrent
                    ? 'border-gold-500 bg-gold-50 text-gold-700'
                    : 'border-slate-300 bg-white text-transparent'
              }`}
            >
              {step.done ? <CheckIcon className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-medium ${step.done ? 'text-slate-800' : isCurrent ? 'text-brand-700' : 'text-slate-500'}`}>
                {step.label}
                {isCurrent && <span className="ml-2 text-xs font-normal text-gold-700">Next step</span>}
              </span>
              {step.detail && <span className="block text-xs text-slate-500">{step.detail}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
