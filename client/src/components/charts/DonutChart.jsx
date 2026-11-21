import { useId } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { CHART_COLORS, CHART_PALETTE, chartColor, chartColorAt } from '../../constants';

const tooltipStyle = {
  borderRadius: 8,
  border: `1px solid ${CHART_COLORS.grid}`,
  fontSize: 12,
  boxShadow: '0 8px 24px -6px rgb(19 40 69 / 0.18)',
};

/**
 * Donut chart. Accessible labels via legend + tooltip and a brand/semantic
 * categorical palette. Expects `data` like [{ name, value }]; ChartCard handles
 * empty states, but a local fallback keeps standalone use safe.
 */
export default function DonutChart({
  data = [],
  nameKey = 'name',
  valueKey = 'value',
  colors = CHART_PALETTE,
  centerLabel,
  height = 260,
  ariaLabel,
  description,
  descriptionId,
}) {
  const generatedId = useId();
  const resolvedDescriptionId = descriptionId || `donut-chart-desc-${generatedId}`;
  const total = data.reduce((sum, d) => sum + (Number(d?.[valueKey]) || 0), 0);
  const palette = colors.length ? colors.map((color, index) => chartColor(color) || chartColorAt(index)) : CHART_PALETTE;

  if (data.length === 0) {
    return <p className="flex h-full items-center justify-center text-sm text-slate-400">No data to display</p>;
  }

  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          nameKey={nameKey}
          dataKey={valueKey}
          cx="50%"
          cy="50%"
          innerRadius="55%"
          outerRadius="80%"
          paddingAngle={2}
          strokeWidth={1}
          stroke={CHART_COLORS.grid}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={palette[index % palette.length] || chartColorAt(index)} />
          ))}
        </Pie>
        {centerLabel && (
          <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
            <tspan x="50%" dy="-0.4em" className="fill-slate-900" fontSize="20" fontWeight="600">
              {centerLabel}
            </tspan>
            {/* eslint-disable-next-line react/no-unknown-property */}
            <tspan x="50%" dy="1.4em" className="fill-slate-400" fontSize="11">
              total
            </tspan>
          </text>
        )}
        <Tooltip
          formatter={(value) => `${value} (${total ? Math.round((Number(value) / total) * 100) : 0}%)`}
          contentStyle={tooltipStyle}
        />
        <Legend wrapperStyle={{ fontSize: 12, color: CHART_COLORS.slate }} />
      </PieChart>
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
