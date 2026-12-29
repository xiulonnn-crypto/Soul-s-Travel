import { useNavigate } from 'react-router-dom'
import { useViewMode } from '../context/viewMode'

export default function TimelineNode({ trip }) {
  const navigate = useNavigate()
  const { isPrivate } = useViewMode()
  const cities = (trip.valid_cities && trip.valid_cities.length > 0)
    ? trip.valid_cities.join(' / ')
    : (trip.legs ? trip.legs.map(l => l.city).join(' → ') : '')
  const nights = typeof trip.days_diff === 'number' ? trip.days_diff : null
  const expense = trip.total_expense || 0

  return (
    <div className="tl-node" onClick={() => navigate(`/trips/${trip.id}`)}>
      <div className="tl-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div className="tl-card-title">{trip.title}</div>
            {(trip.destination_label || cities) && (
              <div className="tl-card-route">
                {trip.destination_label}
                {cities ? ` · ${cities}` : ''}
              </div>
            )}
            {trip.tagline && (
              <div style={{ fontSize: 12, color: '#6d6458', marginTop: 4 }}>“{trip.tagline}”</div>
            )}
          </div>
          {trip.evaluation_score != null && (
            <span style={{
              flexShrink: 0,
              fontFamily: 'Georgia, serif',
              fontSize: 13,
              fontWeight: 700,
              padding: '3px 10px',
              borderRadius: 999,
              background: '#f0f3ea',
              color: '#566636',
              border: '1px solid #cad4b9',
            }}>
              {trip.evaluation_score} 分
            </span>
          )}
        </div>
        <div className="tl-card-meta">
          <span>{trip.start_date} ~ {trip.end_date}{nights != null ? ` · ${nights > 0 ? `${nights}晚` : '1日'}` : ''}</span>
          <span>{trip.traveler_count}人</span>
          {isPrivate && expense > 0 && (
            <span style={{ fontFamily: 'Georgia, serif', fontWeight: 700, color: '#a4773d' }}>
              ¥{expense >= 10000 ? `${(expense / 10000).toFixed(1)} 万` : Math.round(expense).toLocaleString()}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
