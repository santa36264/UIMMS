import { ResponsiveContainer, BarChart as RBarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

/**
 * BarChart (Master Fixation, §23). Responsive, handles single or multiple series.
 * `series` = [{ key, color, name }]. Empty handled by ChartCard.
 */
export default function BarChart({ data = [], xKey = 'name', series = [{ key: 'value', color: '#6366f1' }], height = 260, stacked = false }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RBarChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} interval={0} angle={data.length > 6 ? -18 : 0} textAnchor={data.length > 6 ? 'end' : 'middle'} height={data.length > 6 ? 52 : 30} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.name || s.key} fill={s.color || '#6366f1'} radius={[4, 4, 0, 0]} stackId={stacked ? 'stack' : undefined} />
        ))}
      </RBarChart>
    </ResponsiveContainer>
  );
}