import { useId } from 'react';
import { ResponsiveContainer, BarChart as RBarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { CHART_COLORS, chartColor } from '../../constants';

const DEFAULT_SERIES = [{ key: 'value', color: CHART_COLORS.brand, name: 'Value' }];

const axisTick = { fontSize: 11, fill: CHART_COLORS.slate };
const tooltipStyle = {
  borderRadius: 8,
  border: `1px solid ${CHART_COLORS.grid}`,
  fontSize: 12,
  boxShadow: '0 8px 24px -6px rgb(19 40 69 / 0.18)',
};

/**
 * Brand-themed bar chart. `series` = [{ key, color, name }]; callers can pass
 * legacy hex colors and they are normalized to the design-system palette.
 */
export default function BarChart({
  data = [],
  xKey = 'name',
  series = DEFAULT_SERIES,
  height = 260,
  stacked = false,
  ariaLabel,
  description,
  descriptionId,
}) {
  const generatedId = useId();
  const resolvedDescriptionId = descriptionId || `bar-chart-desc-${generatedId}`;
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <RBarChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
        <XAxis
          dataKey={xKey}
          tick={axisTick}
          interval={0}
          angle={data.length > 6 ? -18 : 0}
          textAnchor={data.length > 6 ? 'end' : 'middle'}
          height={data.length > 6 ? 52 : 30}
        />
        <YAxis allowDecimals={false} tick={axisTick} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: CHART_COLORS.brand, fontWeight: 600 }} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: CHART_COLORS.slate }} />}
        {series.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name || s.key}
            fill={chartColor(s.color, 'brand')}
            radius={[4, 4, 0, 0]}
            stackId={stacked ? 'stack' : undefined}
          />
        ))}
      </RBarChart>
    </ResponsiveContainer>
  );

  if (!ariaLabel) return chart;
  return (
    <>
      {description && !descriptionId && <p id={resolvedDescriptionId} className="sr-only">{description}</p>}
      <div role="img" aria-label={ariaLabel} aria-describedby={description ? resolvedDescriptionId : undefined}>
        {chart}
      </div>
    </>
  );
}
