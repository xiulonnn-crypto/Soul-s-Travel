import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './RhythmHeatmap.css'

function buildRows(years, cellMap, expandGaps) {
  if (!years.length) return []
  const yearTotals = new Map()
  for (const y of years) {
    let total = 0
    for (let m = 1; m <= 12; m += 1) total += cellMap.get(`${y}-${m}`)?.days || 0
    yearTotals.set(y, total)
  }
  if (expandGaps) return years.map(y => ({ type: 'year', year: y, total: yearTotals.get(y) }))

  const rows = []
  let i = 0
  while (i < years.length) {
    if (yearTotals.get(years[i]) === 0) {
      let j = i
      while (j < years.length && yearTotals.get(years[j]) === 0) j += 1
      const emptySlice = years.slice(i, j)
      if (emptySlice.length > 1) {
        rows.push({
          type: 'gap',
          from: emptySlice[emptySlice.length - 1],
          to: emptySlice[0],
        })
      } else {
        rows.push({ type: 'year', year: emptySlice[0], total: 0 })
      }
      i = j
    } else {
      rows.push({ type: 'year', year: years[i], total: yearTotals.get(years[i]) })
      i += 1
    }
  }
  return rows
}

function levelClass(days) {
  if (!days) return ''
  if (days <= 4) return 'lv1'
  if (days <= 9) return 'lv2'
  return 'lv3'
}

export default function RhythmHeatmap({ data, activeYear = 'all' }) {
  const navigate = useNavigate()
  const [expandGaps, setExpandGaps] = useState(false)
  const [selectedKey, setSelectedKey] = useState(null)

  const cellMap = useMemo(() => {
    const map = new Map()
    for (const c of (data?.cells || [])) {
      map.set(`${c.year}-${c.month}`, c)
    }
    return map
  }, [data])

  const years = useMemo(() => data?.years || [], [data])
  const rows = useMemo(() => buildRows(years, cellMap, expandGaps), [years, cellMap, expandGaps])
  const selectedCell = selectedKey ? cellMap.get(selectedKey) : null
  const yearSpan = years.length ? `${years[years.length - 1]}–${years[0]}` : ''

  if (!years.length) {
    return (
      <section className="atlas-paper rhythm-card">
        <div className="rhythm-head">
          <h2 className="atlas-sec-title">旅行节律 <span>RHYTHM MATRIX</span></h2>
        </div>
        <div className="stats-empty">暂无跨年行程记录</div>
      </section>
    )
  }

  return (
    <section className="atlas-paper rhythm-card" aria-label="跨年旅行节律热力矩阵">
      <div className="rhythm-head">
        <div>
          <h2 className="atlas-sec-title">
            {years.length > 1 ? `${years.length} 年旅行节律` : '旅行节律'} <span>RHYTHM MATRIX</span>
          </h2>
          <p className="rhythm-sub">
            {yearSpan} · 按自然日含首尾拆分到各月（总计 {data.total_days_inclusive} 天），点击色格查看当月行程
          </p>
        </div>
        <div className="rhythm-legend" aria-hidden="true">
          <span>0d</span>
          <i className="rhythm-swatch" />
          <i className="rhythm-swatch lv1" />
          <i className="rhythm-swatch lv2" />
          <i className="rhythm-swatch lv3" />
          <span>10d+</span>
        </div>
      </div>

      <div className="hm-scroll">
        <div className="hm-inner">
          <div className="hm-grid hm-header">
            <span />
            {Array.from({ length: 12 }, (_, idx) => <span key={idx}>{idx + 1}月</span>)}
            <span className="hm-total-col">合计</span>
          </div>

          {rows.map((row) => {
            if (row.type === 'gap') {
              return (
                <button
                  type="button"
                  key={`gap-${row.from}-${row.to}`}
                  className="hm-gap-btn"
                  onClick={() => setExpandGaps(true)}
                >
                  ··· {row.from} – {row.to} 休整期（0 天 · 点击展开）
                </button>
              )
            }
            const isYearActive = activeYear !== 'all' && Number(activeYear) === row.year
            return (
              <div key={row.year} className={`hm-grid hm-row ${isYearActive ? 'row-active' : ''}`}>
                <span className={`atlas-num hm-year ${isYearActive ? 'active' : ''}`}>{row.year}</span>
                {Array.from({ length: 12 }, (_, idx) => {
                  const month = idx + 1
                  const key = `${row.year}-${month}`
                  const cell = cellMap.get(key)
                  const days = cell?.days || 0
                  const lv = levelClass(days)
                  if (!days) {
                    return <div key={key} className={`hm-cell ${isYearActive ? 'active-year' : ''}`} aria-hidden="true" />
                  }
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`hm-cell ${lv} ${isYearActive ? 'active-year' : ''} ${selectedKey === key ? 'selected' : ''}`}
                      title={`${row.year}年${month}月 · ${days}天`}
                      aria-label={`${row.year}年${month}月，在途 ${days} 天`}
                      onClick={() => setSelectedKey(prev => (prev === key ? null : key))}
                    >
                      {days}
                    </button>
                  )
                })}
                <span className="atlas-num hm-total-col">{row.total}d</span>
              </div>
            )
          })}
        </div>
      </div>

      {selectedCell && (
        <div className="hm-detail-bar" role="status">
          <div className="hm-detail-text">
            <strong className="atlas-num">{selectedCell.year}年{selectedCell.month}月</strong>
            <span> · 在途 <strong>{selectedCell.days}</strong> 天：</span>
            {selectedCell.trips.map(tr => (
              <button
                type="button"
                key={tr.id}
                className="hm-trip-link"
                onClick={() => navigate(`/trips/${tr.id}`)}
              >
                {tr.title}（{tr.days_in_month}天）
              </button>
            ))}
          </div>
          <button type="button" className="hm-detail-close" onClick={() => setSelectedKey(null)}>
            关闭
          </button>
        </div>
      )}
    </section>
  )
}
