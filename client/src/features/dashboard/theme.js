/**
 * Dashboard-only visual tokens.
 *
 * The chart palette lives here (and only here) so dashboard components never
 * scatter raw hex values through their markup. The values mirror the
 * brand/gold/chart scales in tailwind.config.js.
 */
export const CHART_COLORS = {
  navy: '#2a5fa6',
  sky: '#82abd9',
  gold: '#d18d1c',
  amber: '#eec75c',
  teal: '#0f766e',
  emerald: '#047857',
  violet: '#7c3aed',
  rose: '#be123c',
  slate: '#64748b',
};

export const DONUT_COLORS = [
  CHART_COLORS.navy,
  CHART_COLORS.gold,
  CHART_COLORS.teal,
  CHART_COLORS.sky,
  CHART_COLORS.violet,
  CHART_COLORS.slate,
];

export const METRIC_TONES = {
  navy: 'text-brand-700',
  gold: 'text-gold-700',
  green: 'text-emerald-700',
  amber: 'text-amber-700',
  red: 'text-red-700',
  slate: 'text-slate-700',
  muted: 'text-slate-400',
};

export const ROLE_DASHBOARD_LABELS = {
  COORDINATOR: 'Coordinator workspace',
  HOD: 'Department workspace',
  ACADEMIC_SUPERVISOR: 'Academic supervision workspace',
  COMPANY_SUPERVISOR: 'Company supervision workspace',
  STUDENT: 'Student workspace',
};
