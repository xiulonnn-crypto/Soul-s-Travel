import { useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { axisStyle, CHART_COLORS, EVALUATION_COLORS, tooltipStyle } from '../../utils/chartPalette'

const DIMS = [
  { key: 'overall', label: '综合', color: CHART_COLORS.ochre, width: 3 },
  { key: 'pace', label: '节奏', color: EVALUATION_COLORS.pace, width: 1.6 },
  { key: 'accommodation', label: '住宿', color: EVALUATION_COLORS.accommodation, width: 1.6 },
  { key: 'transport', label: '交通', color: EVALUATION_COLORS.transport, width: 1.6 },
  { key: 'attractions', label: '景点', color: EVALUATION_COLORS.attractions, width: 1.6 },
  { key: 'cost', label: '性价比', color: EVALUATION_COLORS.cost, width: 1.6 },
]

export default function ScoreEvolutionChart({ data }) {
  const [granularity, setGranularity] = useState('year')
  const byYear = data?.by_year || []
  const byTrip = data?.by_trip || []
  const chartData = granularity === 'year' ? byYear : byTrip

  if (!chartData.length) {
    return <div className="stats-empty">暂无历史评分进化数据</div>
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <span style={{ fontSize: 12, color: CHART_COLORS.muted }}>
          历史综合均分：<strong className="atlas-num" style={{ color: CHART_COLORS.ochre }}>{data.historical_avg ?? '—'}</strong>（{data.rated_count || 0} 份评价）
        </span>
        <div className="atlas-seg" role="tablist" aria-label="评分进化粒度">
          <button
            type="button"
            className={granularity === 'year' ? 'active' : ''}
            onClick={() => setGranularity('year')}
          >
            按年均值
          </button>
          <button
            type="button"
            className={granularity === 'trip' ? 'active' : ''}
            onClick={() => setGranularity('trip')}
          >
            按次行程
          </button>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={chartData} margin={{ top: 10, right: 64, left: 0, bottom: 6 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
          <XAxis
            dataKey={granularity === 'year' ? 'year' : 'title'}
            tick={{ ...axisStyle, fontSize: granularity === 'year' ? 12 : 10 }}
            tickFormatter={val => (typeof val === 'string' && val.length > 6 ? `${val.slice(0, 6)}…` : val)}
            interval={granularity === 'year' ? 0 : 'preserveStartEnd'}
          />
          <YAxis domain={[dataMin => Math.min(50, Math.floor(dataMin / 10) * 10), 100]} tick={axisStyle} width={32} />
          {data?.historical_avg != null && (
            <ReferenceLine
              y={data.historical_avg}
              stroke={CHART_COLORS.ochre}
              strokeDasharray="4 4"
              strokeOpacity={0.65}
              label={{ value: `均分 ${data.historical_avg}`, position: 'right', fill: CHART_COLORS.ochre, fontSize: 10 }}
            />
          )}
          <Tooltip
            {...tooltipStyle}
            labelFormatter={(label, payload) => {
              const row = payload?.[0]?.payload
              if (granularity === 'year') return `${label} 年（${row?.trip_count ?? 0} 次评价）`
              return `${row?.title || label}（${row?.start_date || ''}）`
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {DIMS.map(dim => (
            <Line
              key={dim.key}
              type="monotone"
              dataKey={dim.key}
              name={dim.label}
              stroke={dim.color}
              strokeWidth={dim.width}
              dot={{ r: dim.key === 'overall' ? 3.5 : 2 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
