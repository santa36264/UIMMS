import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';

const FALLBACK_COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7', '#64748b', '#f97316', '#14b8a6', '#ec4899'];

/**
 * DonutChart (Master Fixation, §23). Accessible labels via legend + tooltip.
 * Expects `data` like [{ name, value }]. Empty is handled by ChartCard.
 */
export default function DonutChart({ data = [], nameKey = 'name', valueKey = 'value', colors = FALLBACK_COLORS, centerLabel, height = 260 }) {
  const total = data.reduce((sum, d) => sum + (Number(d?.[valueKey]) || 0), 0);

  return (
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
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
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
        <Tooltip formatter={(value) => `${value} (${total ? Math.round((Number(value) / total) * 100) : 0}%)`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}