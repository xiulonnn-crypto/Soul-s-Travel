import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'
import { CHART_COLORS, COMPANION_COLORS, tooltipStyle } from '../../utils/chartPalette'

export default function CompanionPie({ data }) {
  if (!data || data.length === 0) return null
  const active = data.filter(d => d.count > 0)
  if (active.length === 0) return <div className="stats-empty">暂无旅伴数据</div>
  const total = active.reduce((sum, d) => sum + d.count, 0)
  return (
    <div className="pie-with-legend">
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={active}
            dataKey="count"
            nameKey="type"
            cx="50%"
            cy="50%"
            innerRadius={40}
            outerRadius={74}
            isAnimationActive={false}
            label={({ type, percent }) => `${type} ${(percent * 100).toFixed(0)}%`}
            labelLine={{ strokeWidth: 1 }}
            stroke={CHART_COLORS.paper}
            strokeWidth={2}
          >
            {active.map((d) => (
              <Cell key={d.type} fill={COMPANION_COLORS[d.type] || CHART_COLORS.neutral} />
            ))}
          </Pie>
          <Tooltip {...tooltipStyle} formatter={v => [`${v} 次`, '']} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pie-legend-list" aria-label="同行方式图例">
        {active.map((d) => {
          const pct = total > 0 ? ((d.count / total) * 100).toFixed(1) : '0.0'
          const color = COMPANION_COLORS[d.type] || CHART_COLORS.neutral
          return (
            <span key={d.type} className="pie-legend-item">
              <i style={{ backgroundColor: color }} />
              <span>{d.type}</span>
              <strong>{d.count}次 · {pct}%</strong>
            </span>
          )
        })}
      </div>
    </div>
  )
}
