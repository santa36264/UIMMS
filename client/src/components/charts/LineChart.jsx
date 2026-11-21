import { useId } from 'react';
import { ResponsiveContainer, LineChart as RLineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { CHART_COLORS, chartColor } from '../../constants';

const DEFAULT_SERIES = [{ key: 'value', color: CHART_COLORS.brand, name: 'Value' }];
const axisTick = { fontSize: 11, fill: CHART_COLORS.slate };
const tooltipStyle = {
  borderRadius: 8,
  border: `1px solid ${CHART_COLORS.grid}`,
  fontSize: 12,
  boxShadow: '0 8px 24px -6px rgb(19 40 69 / 0.18)',
};

/** Brand-themed line chart. Supports one or more series. */
export default function LineChart({
  data = [],
  xKey = 'name',
  series = DEFAULT_SERIES,
  height = 260,
  ariaLabel,
  description,
  descriptionId,
}) {
  const generatedId = useId();
  const resolvedDescriptionId = descriptionId || `line-chart-desc-${generatedId}`;
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <RLineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
        <XAxis dataKey={xKey} tick={axisTick} />
        <YAxis tick={axisTick} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: CHART_COLORS.brand, fontWeight: 600 }} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: CHART_COLORS.slate }} />}
        {series.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name || s.key}
            stroke={chartColor(s.color, 'brand')}
            strokeWidth={2}
            dot={{ r: 2, fill: chartColor(s.color, 'brand') }}
            activeDot={{ r: 4 }}
          />
        ))}
      </RLineChart>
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
