import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Area, AreaChart, ResponsiveContainer } from 'recharts'
import { axisStyle, CHART_COLORS, CATEGORICAL_COLORS, EXPENSE_COLORS, tooltipStyle } from '../utils/chartPalette'

export function CategoryPie({ data }) {
  const total = data.reduce((sum, item) => sum + (item.total || 0), 0)
  return (
    <div className="pie-with-legend">
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={data} dataKey="total" nameKey="category" cx="50%" cy="50%"
               outerRadius={72} innerRadius={38}
               isAnimationActive={false}
               label={({ category, percent }) => `${category} ${(percent * 100).toFixed(0)}%`}
               labelLine={{ strokeWidth: 1, stroke: CHART_COLORS.muted }}
               stroke={CHART_COLORS.paper}
               strokeWidth={2}>
            {data.map((item, i) => <Cell key={item.category || i} fill={EXPENSE_COLORS[item.category] || CATEGORICAL_COLORS[i % CATEGORICAL_COLORS.length]} />)}
          </Pie>
          <Tooltip {...tooltipStyle} formatter={v => [`¥${Math.round(v).toLocaleString()}`, '花销']} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pie-legend-list" aria-label="花销分类图例">
        {data.map((item, i) => {
          const pct = total > 0 ? ((item.total / total) * 100).toFixed(1) : '0.0'
          const color = EXPENSE_COLORS[item.category] || CATEGORICAL_COLORS[i % CATEGORICAL_COLORS.length]
          return (
            <span key={item.category || i} className="pie-legend-item">
              <i style={{ backgroundColor: color }} />
              <span>{item.category}</span>
              <strong>{pct}%</strong>
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function TripExpenseBar({ data }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data}>
        <XAxis dataKey="title" tick={axisStyle} />
        <YAxis tick={axisStyle} tickFormatter={v => (v >= 10000 ? `¥${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万` : `¥${Math.round(v)}`)} />
        <Tooltip {...tooltipStyle} formatter={v => [`¥${Math.round(v).toLocaleString()}`, '总花销']} />
        <Bar dataKey="total" fill={CHART_COLORS.slate} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PerDayTrend({ data }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data}>
        <XAxis dataKey="title" tick={axisStyle} />
        <YAxis tick={axisStyle} tickFormatter={v => `¥${Math.round(v).toLocaleString()}`} />
        <Tooltip {...tooltipStyle} formatter={v => [`¥${Math.round(v).toLocaleString()}`, '人均每天']} />
        <defs>
          <linearGradient id="colorPpd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_COLORS.slate} stopOpacity={0.18} />
            <stop offset="100%" stopColor={CHART_COLORS.slate} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="per_person_per_day" stroke={CHART_COLORS.slate} fill="url(#colorPpd)" strokeWidth={2.5} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function YearExpenseBar({ data }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data}>
        <XAxis dataKey="year" tick={{ ...axisStyle, fontSize: 12 }} />
        <YAxis tick={axisStyle} tickFormatter={v => (v >= 10000 ? `¥${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万` : `¥${Math.round(v)}`)} />
        <Tooltip {...tooltipStyle} formatter={v => [`¥${Math.round(v).toLocaleString()}`, '总花销']} />
        <Bar dataKey="total" radius={[6, 6, 0, 0]}>
          {data.map((item, i) => <Cell key={item.year || i} fill={CHART_COLORS.slate} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DestinationRank({ data }) {
  const max = data.length > 0 ? data[0][1] : 1
  return (
    <div>
      {data.slice(0, 8).map(([name, count], i) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${CHART_COLORS.grid}` }}>
          <span style={{ width: 22, height: 22, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
                         fontSize: 11, fontWeight: 700,
                         background: i < 3 ? ['#F2E3DD', '#E5ECEE', '#E9E3ED'][i] : CHART_COLORS.track,
                         color: i < 3 ? [CHART_COLORS.terracotta, CHART_COLORS.slate, CHART_COLORS.plum][i] : CHART_COLORS.muted }}>
            {i + 1}
          </span>
          <span style={{ width: 64, fontSize: 13, fontWeight: 500 }}>{name}</span>
          <div style={{ flex: 1, height: 8, background: CHART_COLORS.track, borderRadius: 6, overflow: 'hidden' }}>
            <div style={{ width: `${(count / max) * 100}%`, height: '100%', borderRadius: 6, background: i === 0 ? CHART_COLORS.terracotta : CHART_COLORS.slate }} />
          </div>
          <span style={{ width: 32, textAlign: 'right', fontSize: 11, color: CHART_COLORS.muted }}>{count}次</span>
        </div>
      ))}
    </div>
  )
}
