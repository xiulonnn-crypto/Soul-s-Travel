import { useNavigate } from 'react-router-dom'

const HIGHLIGHT_META = {
  earliest:             { icon: '🎬', title: '最早的一次',   accent: '#a4773d' },
  longest:              { icon: '⏱️', title: '最长的一次',   accent: '#697A45' },
  highest_rated:        { icon: '⭐', title: '评分最高',     accent: '#765A72' },
  most_cities:          { icon: '🏙️', title: '最多城市',     accent: '#4F6F7A' },
  most_visited_country: { icon: '🔁', title: '最常重访国',   accent: '#A65E43' },
  most_expensive:       { icon: '💎', title: '最贵的一次',   accent: '#bd8548' },
  cheapest_per_day:     { icon: '🪶', title: '日均最省',     accent: '#3E7770' },
  lowest_rated:         { icon: '🧭', title: '评分最低',     accent: '#6D665D' },
}

const PRIVATE_ORDER = ['earliest', 'longest', 'highest_rated', 'most_expensive', 'cheapest_per_day', 'lowest_rated']
const PUBLIC_ORDER = ['earliest', 'longest', 'highest_rated', 'most_cities', 'most_visited_country']

export default function HighlightTimeline({ data, isPublicView = false, onSelectCountry }) {
  const navigate = useNavigate()
  if (!data) return null
  const order = isPublicView ? PUBLIC_ORDER : PRIVATE_ORDER
  const items = order.filter(k => data[k]).map(k => ({ key: k, ...data[k] }))
  if (items.length === 0) {
    return <div className="stats-empty">还没有行程记录，添加后这里会展示各项之最</div>
  }

  const handleClick = (it) => {
    if (it.country && onSelectCountry) {
      onSelectCountry(it.country)
    } else if (it.trip_id) {
      navigate(`/trips/${it.trip_id}`)
    }
  }

  return (
    <div className="highlight-grid">
      {items.map((it) => {
        const meta = HIGHLIGHT_META[it.key]
        const clickable = Boolean((it.country && onSelectCountry) || it.trip_id)
        return (
          <button
            type="button"
            key={it.key}
            className={`highlight-card ${clickable ? 'clickable' : ''}`}
            onClick={() => handleClick(it)}
            disabled={!clickable}
          >
            <div className="highlight-head">
              <span className="highlight-icon" style={{ background: `${meta.accent}1a`, color: meta.accent }}>{meta.icon}</span>
              <span className="highlight-title">{meta.title}</span>
            </div>
            <div className="highlight-value atlas-num" style={{ color: meta.accent }}>{it.value}</div>
            <div className="highlight-trip">{it.title}</div>
            {it.destination_label && (
              <div className="highlight-dest">{it.destination_label}</div>
            )}
          </button>
        )
      })}
    </div>
  )
}
