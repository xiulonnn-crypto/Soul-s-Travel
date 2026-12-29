import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ResponsiveContainer } from 'recharts'
import { axisStyle, CATEGORICAL_COLORS, tooltipStyle } from '../../utils/chartPalette'

export default function CountryExpenseBar({ data }) {
  if (!data || data.length === 0) return <div className="stats-empty">暂无各国花销数据</div>
  const top = data.slice(0, 10)
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={top} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <XAxis dataKey="country" tick={{ ...axisStyle, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={axisStyle} tickFormatter={v => (v >= 10000 ? `¥${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万` : `¥${Math.round(v)}`)}
               axisLine={false} tickLine={false} />
        <Tooltip {...tooltipStyle} formatter={v => [`¥${Math.round(v).toLocaleString()}`, '花销']} />
        <Bar dataKey="total" radius={[6, 6, 0, 0]}>
          {top.map((_, i) => <Cell key={i} fill={CATEGORICAL_COLORS[i % CATEGORICAL_COLORS.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
