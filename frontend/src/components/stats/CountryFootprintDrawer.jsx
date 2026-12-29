import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { CONTINENT_COLORS } from '../../utils/chartPalette'
import './CountryFootprintDrawer.css'

function formatWan(val) {
  if (!val) return ''
  return val >= 10000 ? `¥${(val / 10000).toFixed(1)}w` : `¥${Math.round(val).toLocaleString()}`
}

export default function CountryFootprintDrawer({ detail, isPrivate, onClose }) {
  const navigate = useNavigate()

  useEffect(() => {
    if (!detail) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [detail, onClose])

  if (!detail) return null
  const color = CONTINENT_COLORS[detail.continent] || CONTINENT_COLORS['其他']
  const cities = detail.cities || []
  const trips = detail.trips || []

  return (
    <div
      className="atlas-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="atlas-drawer-panel" role="dialog" aria-modal="true" aria-label={`${detail.country}旅行足迹`}>
        <div className="atlas-drawer-head">
          <div>
            <div className="atlas-eyebrow">{detail.continent} · COUNTRY FOOTPRINT</div>
            <h2 className="atlas-drawer-title">
              <i className="atlas-drawer-dot" style={{ backgroundColor: color }} />
              {detail.country}
            </h2>
            <p className="atlas-drawer-sub">
              累计到访 <strong>{detail.visit_count}</strong> 次 · 涉及 <strong>{cities.length}</strong> 座城市
            </p>
          </div>
          <button type="button" className="atlas-btn-ghost atlas-drawer-close" onClick={onClose} aria-label="关闭抽屉">
            关闭<span className="drawer-esc-hint"> Esc</span>
          </button>
        </div>

        {cities.length > 0 && (
          <div className="atlas-drawer-cities">
            {cities.map(ct => (
              <span key={ct} className="atlas-drawer-city-chip">{ct}</span>
            ))}
          </div>
        )}

        <div className="atlas-drawer-trips">
          {trips.map(t => (
            <div key={t.id} className="atlas-drawer-trip-card">
              <div className="atlas-drawer-trip-top">
                <span className="atlas-num atlas-drawer-date">{t.start_date} ~ {t.end_date}</span>
                {t.evaluation_score != null && (
                  <span className="atlas-drawer-score">{t.evaluation_score} 分</span>
                )}
              </div>
              <div className="atlas-drawer-trip-title">{t.title}</div>
              {t.tagline && <div className="atlas-drawer-trip-tagline">“{t.tagline}”</div>}
              {Array.isArray(t.cities) && t.cities.length > 0 && (
                <div className="atlas-drawer-trip-cities">
                  {t.cities.map(ct => <span key={ct}>{ct}</span>)}
                </div>
              )}
              <div className="atlas-drawer-trip-foot">
                {isPrivate ? (
                  t.total_expense > 0
                    ? <span className="atlas-num atlas-drawer-expense">{formatWan(t.total_expense)}</span>
                    : <span className="atlas-drawer-private-note">未记录费用</span>
                ) : (
                  <span className="atlas-drawer-private-note">公开态隐藏金额</span>
                )}
                <button
                  type="button"
                  className="atlas-btn-ghost"
                  onClick={() => {
                    onClose?.()
                    navigate(`/trips/${t.id}`)
                  }}
                >
                  查看档案 →
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
