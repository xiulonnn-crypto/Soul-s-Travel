import { useEffect, useState } from 'react'
import { Button, Spin, Select, Popover, message } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { evaluationApi, tripDayApi } from '../services/api'
import { dataClient } from '../services/dataClient'
import { CHART_COLORS, EVALUATION_COLORS } from '../utils/chartPalette'
import './TripEvaluation.css'

const DIM_META = {
  cost:          { icon: '💰', color: EVALUATION_COLORS.cost },
  pace:          { icon: '🏃', color: EVALUATION_COLORS.pace },
  accommodation: { icon: '🏨', color: EVALUATION_COLORS.accommodation },
  transport:     { icon: '✈️', color: EVALUATION_COLORS.transport },
  attractions:   { icon: '🎯', color: EVALUATION_COLORS.attractions },
}

function ScoreRing({ score }) {
  const pct = Math.min(score, 100)
  return (
    <div className="eval-ring" style={{ background: `conic-gradient(${CHART_COLORS.slate} ${pct}%, ${CHART_COLORS.track} 0)` }}>
      <div className="eval-ring-inner">
        <span className="eval-ring-num">{score}</span>
        <span className="eval-ring-label">/100</span>
      </div>
    </div>
  )
}

function Stars({ score }) {
  const full = Math.round(score / 20)
  return (
    <div className="eval-stars">
      {[1, 2, 3, 4, 5].map(i => (
        <span key={i} className={i <= full ? 'star-on' : 'star-off'}>⭐</span>
      ))}
    </div>
  )
}

function DimensionCard({ dimKey, dim, isPublicView }) {
  const meta = DIM_META[dimKey] || { icon: '📊', color: CHART_COLORS.neutral }
  const isRedactedDim = isPublicView && (dimKey === 'cost' || dimKey === 'accommodation')
  return (
    <div className="eval-dim-card">
      <div className="dim-header">
        <span className="dim-icon-label">{meta.icon} {dim.label}</span>
        <span className="dim-score" style={{ color: meta.color }}>{dim.score}</span>
      </div>
      <div className="dim-bar-track">
        <div className="dim-bar-fill" style={{ width: `${dim.score}%`, background: meta.color }} />
      </div>
      <div className="dim-text">
        {isRedactedDim ? '公开模式下仅展示评分与体验标签，已隐藏金额与预算信息' : dim.text}
      </div>
      {dim.tags && dim.tags.length > 0 && (
        <div className="dim-tags">
          {dim.tags.map((t, i) => (
            <span key={i} className={`eval-tag tag-${t.type}`}>
              {t.type === 'positive' ? '✓' : t.type === 'info' ? 'ℹ' : '⚠'} {t.text}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function CityCard({ city, index, legs, isPublicView }) {
  const [missedSpots, setMissedSpots] = useState(city.missed_spots || [])
  const [openSpot, setOpenSpot] = useState(null)
  const [selectedDayId, setSelectedDayId] = useState(null)
  const [adding, setAdding] = useState(false)

  const leg = legs?.find(l => l.city === city.city)
  const days = leg?.days || []

  const handleAdd = async (spot) => {
    if (!selectedDayId) return
    setAdding(true)
    try {
      await tripDayApi.addActivity(selectedDayId, spot)
      setMissedSpots(prev => prev.filter(s => s !== spot))
      setOpenSpot(null)
      setSelectedDayId(null)
      message.success(`已将「${spot}」添加到行程`)
    } catch {
      message.error('添加失败')
    } finally {
      setAdding(false)
    }
  }

  const scoreBg = city.score >= 85 ? EVALUATION_COLORS.high : city.score >= 70 ? EVALUATION_COLORS.medium : EVALUATION_COLORS.low
  return (
    <div className="eval-city-card">
      <div className="city-card-header">
        <div className="city-card-left">
          <div className="city-badge">{index + 1}</div>
          <span className="city-name">{city.city}</span>
          <span className="city-meta">{city.days}天 · {city.country}</span>
        </div>
        <div className="city-score-pill" style={{ background: scoreBg }}>{city.score}</div>
      </div>
      {city.text && <div className="city-card-text">{city.text}</div>}
      {city.tags && city.tags.length > 0 && (
        <div className="dim-tags">
          {city.tags.map((t, i) => (
            <span key={i} className={`eval-tag tag-${t.type}`}>
              {t.type === 'positive' ? '✓' : t.type === 'info' ? 'ℹ' : '⚠'} {t.text}
            </span>
          ))}
        </div>
      )}
      {!isPublicView && missedSpots.length > 0 && (
        <div className="city-missed">
          <span>📍 可能漏记的景点：</span>
          {missedSpots.map(spot => (
            <Popover
              key={spot}
              trigger="click"
              open={openSpot === spot}
              onOpenChange={open => { setOpenSpot(open ? spot : null); if (!open) setSelectedDayId(null) }}
              content={
                <div style={{ width: 220 }}>
                  <div style={{ marginBottom: 8, fontSize: 13 }}>确认已去过「{spot}」？</div>
                  <Select
                    placeholder="选择添加到哪一天"
                    style={{ width: '100%', marginBottom: 8 }}
                    value={selectedDayId}
                    onChange={setSelectedDayId}
                    options={days.map(d => ({ label: `第 ${d.day_number} 天 · ${d.date}`, value: d.id }))}
                  />
                  <Button type="primary" size="small" block loading={adding} disabled={!selectedDayId} onClick={() => handleAdd(spot)}>
                    确认添加
                  </Button>
                </div>
              }
            >
              <span className="missed-spot-tag">{spot}</span>
            </Popover>
          ))}
        </div>
      )}
    </div>
  )
}

export default function TripEvaluation({ tripId, trip, isPublicView = false }) {
  const requestKey = `${tripId}-${isPublicView ? 'pub' : 'priv'}`
  const [state, setState] = useState({ key: null, data: null })
  const [regenerating, setRegenerating] = useState(false)

  useEffect(() => {
    let cancelled = false
    const key = `${tripId}-${isPublicView ? 'pub' : 'priv'}`
    dataClient.getEvaluation(tripId, { publicOnly: isPublicView })
      .then(d => {
        if (cancelled) return
        setState({ key, data: d })
      })
      .catch(() => {
        if (cancelled) return
        message.error('加载评价失败')
        setState({ key, data: null })
      })
    return () => { cancelled = true }
  }, [tripId, isPublicView])

  const handleRegenerate = () => {
    setRegenerating(true)
    evaluationApi.regenerate(tripId)
      .then(d => { setState({ key: requestKey, data: d }); message.success('评价已重新生成') })
      .catch(() => message.error('重新生成失败'))
      .finally(() => setRegenerating(false))
  }

  if (state.key !== requestKey) {
    return <div className="eval-loading"><Spin size="large" /><p>正在加载行程评价...</p></div>
  }

  const data = state.data
  if (!data || !data.evaluation_data) {
    return <div className="eval-loading"><p>暂无评价数据</p></div>
  }

  const ev = data.evaluation_data
  const dims = ev.dimensions || {}

  return (
    <div className="eval-container">
      <div className="eval-hero card">
        <ScoreRing score={data.overall_score} />
        <div className="eval-hero-body">
          <div className="eval-hero-title">{ev.summary || `综合评价 ${data.overall_score} 分`}</div>
          <Stars score={data.overall_score} />
          <div className="eval-hero-sub">
            综合评分 {data.overall_score} 分
            {!isPublicView && ev.profile_context?.tier_label && <> · 参考消费档位：{ev.profile_context.tier_label}</>}
            {data.created_at && <> · 生成于 {data.created_at.slice(0, 10)}</>}
          </div>
        </div>
        {!isPublicView && (
          <Button
            className="eval-regen-btn"
            icon={<ReloadOutlined />}
            loading={regenerating}
            onClick={handleRegenerate}
          >重新生成</Button>
        )}
      </div>

      <div className="eval-dims-grid">
        {Object.entries(dims).map(([key, dim]) => (
          <DimensionCard key={key} dimKey={key} dim={dim} isPublicView={isPublicView} />
        ))}
      </div>

      {ev.cities && ev.cities.length > 0 && (
        <div className="eval-cities card">
          <h3 className="eval-section-title">🏙️ 城市评价</h3>
          {ev.cities.map((city, i) => (
            <CityCard key={i} city={city} index={i} legs={trip?.legs} isPublicView={isPublicView} />
          ))}
        </div>
      )}

      {ev.suggestions && ev.suggestions.length > 0 && (
        <div className="eval-suggestions card">
          <h3 className="eval-section-title">💡 后续行程建议</h3>
          {ev.suggestions.map((s, i) => (
            <div key={i} className="eval-suggestion-item">{s}</div>
          ))}
        </div>
      )}
    </div>
  )
}
