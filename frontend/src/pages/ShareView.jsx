import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Tag } from 'antd'
import { shareApi } from '../services/api'
import MiniRouteMap from '../components/MiniRouteMap'
import { EVALUATION_COLORS, CHART_COLORS } from '../utils/chartPalette'
import './TripDetail.css'

const DIM_ORDER = ['pace', 'accommodation', 'transport', 'attractions', 'cost']

export default function ShareView() {
  const { token } = useParams()
  const [trip, setTrip] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    shareApi.get(token)
      .then(data => { if (!cancelled) setTrip(data) })
      .catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [token])

  if (error) {
    return (
      <div className="share-page">
        <div className="share-hero" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div className="atlas-eyebrow">SOUL’S TRAVEL · SHARED ATLAS</div>
          <h1 style={{ fontFamily: 'var(--display-font, Georgia, serif)', fontSize: 22, marginTop: 10 }}>
            行程不存在或已取消分享
          </h1>
        </div>
      </div>
    )
  }
  if (!trip) return <div className="loading">加载中...</div>

  const routeCities = (trip.legs || [])
    .filter(leg => leg.is_sightseeing !== false && leg.city && leg.city !== '[待确认]')
    .map(leg => leg.city)
  const uniqueRoute = routeCities.filter((c, i) => i === 0 || c !== routeCities[i - 1])
  const pubEval = trip.public_evaluation
  const scoreDiff = (trip.evaluation_score != null && trip.historical_avg_score != null)
    ? Math.round((trip.evaluation_score - trip.historical_avg_score) * 10) / 10
    : null

  return (
    <div className="share-page">
      <header className="share-hero">
        <div className="atlas-eyebrow" style={{ marginBottom: 10 }}>
          {trip.display_name || "SOUL'S TRAVEL"} &nbsp;/&nbsp; SHARED JOURNEY · 只读脱敏版
        </div>
        <div className="detail-hero-main">
          <div>
            <h1 className="detail-title" style={{ fontFamily: 'var(--display-font, Georgia, serif)', fontSize: 'clamp(24px, 4vw, 32px)' }}>
              {trip.title}
            </h1>
            {trip.tagline && <p className="detail-tagline">“{trip.tagline}”</p>}
            <div className="detail-chips" style={{ marginBottom: 0 }}>
              <Tag color="gold">📅 {trip.start_date} ~ {trip.end_date}</Tag>
              <Tag color="default">👥 {trip.traveler_count}人</Tag>
              {trip.destination_label && <Tag color="default">📍 {trip.destination_label}</Tag>}
              {(trip.tags || []).map(tg => (
                <Tag key={tg} className="detail-custom-tag">#{tg}</Tag>
              ))}
            </div>
          </div>
          {trip.evaluation_score != null && (
            <div className="detail-stamp-wrap">
              <div className="detail-score-stamp">
                <span className="atlas-num">{trip.evaluation_score}</span>
                <small>SCORE</small>
              </div>
              {scoreDiff != null && (
                <div className={`detail-avg-compare ${scoreDiff > 0 ? 'up' : (scoreDiff < 0 ? 'down' : 'flat')}`}>
                  {scoreDiff > 0 ? `较历史均分 +${scoreDiff}` : (scoreDiff < 0 ? `较历史均分 ${scoreDiff}` : '持平历史均分')}
                  （均 {trip.historical_avg_score}）
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <MiniRouteMap route={trip.route} fallbackCities={uniqueRoute} />

      {pubEval && (
        <section className="share-eval-card" aria-label="脱敏评价摘要">
          <div className="atlas-eyebrow" style={{ marginBottom: 8 }}>TRIP EVALUATION · 脱敏评价</div>
          {pubEval.summary && (
            <p style={{ margin: 0, fontSize: 14, color: '#3f382e', lineHeight: 1.65 }}>
              {pubEval.summary}
            </p>
          )}
          <div className="share-dim-grid">
            {DIM_ORDER.map(key => {
              const dim = pubEval.dimensions?.[key]
              if (!dim || dim.score == null) return null
              const barColor = EVALUATION_COLORS[key] || CHART_COLORS.ochre
              return (
                <div key={key} className="share-dim-item">
                  <div className="share-dim-head">
                    <span>{dim.label || key}</span>
                    <strong className="atlas-num" style={{ color: barColor }}>{dim.score}</strong>
                  </div>
                  <div className="share-dim-track">
                    <span style={{ width: `${Math.min(100, Math.max(0, dim.score))}%`, backgroundColor: barColor }} />
                  </div>
                  {(dim.tags || []).length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {dim.tags.slice(0, 2).map((t, i) => (
                        <Tag key={i} style={{ margin: 0, fontSize: 10 }}>{t.text}</Tag>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {(trip.legs || []).map((leg, i) => (
        <div key={leg.id ?? i} className="leg-section card">
          <div className="leg-header">
            <div className="leg-badge">{i + 1}</div>
            <div>
              <div className="leg-title">{leg.city}</div>
              <div className="leg-dates">{leg.start_date} ~ {leg.end_date}</div>
            </div>
          </div>
          {(leg.days || []).map(day => (
            <div key={day.id ?? day.day_number} className="day-block">
              <div className="day-anchor">📅 Day {day.day_number} · {day.date}</div>
              {day.highlights && (
                <div className="day-highlight-callout">
                  <span className="day-highlight-kicker">高光</span>
                  <span>{day.highlights}</span>
                </div>
              )}
              <div className="day-items-list">
                {(day.transport || []).map((t, j) => (
                  <div key={`t${j}`} className="day-item"><div className="item-icon transport">✈️</div><div className="item-name">{t}</div></div>
                ))}
                {(day.activities || []).map((a, j) => (
                  <div key={`a${j}`} className="day-item"><div className="item-icon spot">🏛</div><div className="item-name">{a}</div></div>
                ))}
                {day.accommodation && day.accommodation !== '暂无标题' && (
                  <div className="day-item"><div className="item-icon hotel">🏨</div><div className="item-name">{day.accommodation}</div></div>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}

      <footer className="share-footer">
        Soul’s Travel · 纸面地图册分享页（已自动隐藏单程花费与隐私背景）
      </footer>
    </div>
  )
}
