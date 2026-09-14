import { ResponsiveContainer, LineChart as RLineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

/**
 * LineChart (Master Fixation, §23). Responsive; supports one or more series.
 * Empty handled by ChartCard.
 */
export default function LineChart({ data = [], xKey = 'name', series = [{ key: 'value', color: '#6366f1' }], height = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RLineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name || s.key} stroke={s.color || '#6366f1'} strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} />
        ))}
      </RLineChart>
    </ResponsiveContainer>
  );
}