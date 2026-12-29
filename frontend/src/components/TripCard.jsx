import { useNavigate } from 'react-router-dom'
import { EnvironmentOutlined } from '@ant-design/icons'
import { formatTripDateRange } from '../utils/formatTripDateRange'
import { CONTINENT_COLORS } from '../utils/chartPalette'
import { useViewMode } from '../context/viewMode'
import './TripCard.css'

const SPINE_FALLBACK = ['#4F6F7A', '#697A45', '#a4773d', '#935F57', '#765A72']

function parseUtcDays(startIso, endIso) {
  if (!startIso || !endIso) return 0
  const [sy, sm, sd] = startIso.slice(0, 10).split('-').map(Number)
  const [ey, em, ed] = endIso.slice(0, 10).split('-').map(Number)
  if (!sy || !ey) return 0
  return Math.max(0, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000))
}

function stampClass(score) {
  if (score >= 85) return 'stamp-green'
  if (score >= 70) return 'stamp-ochre'
  return 'stamp-muted'
}

function partyLabel(count) {
  if (!count || count <= 1) return 'SOLO'
  if (count === 2) return 'DUO'
  return 'FAMILY'
}

export default function TripCard({ trip, index = 0 }) {
  const navigate = useNavigate()
  const { isPrivate } = useViewMode()

  const firstCont = trip.valid_continents?.[0]
  const spineColor = (firstCont && CONTINENT_COLORS[firstCont]) || SPINE_FALLBACK[index % SPINE_FALLBACK.length]
  const nights = typeof trip.days_diff === 'number'
    ? trip.days_diff
    : parseUtcDays(trip.start_date, trip.end_date)
  const durationBadge = nights > 0 ? `${nights}晚` : '1日'

  const destination = trip.destination_label || ''
  const cityCount = Array.isArray(trip.valid_cities) ? trip.valid_cities.length : (trip.leg_count || 0)
  const expense = trip.total_expense || 0
  const score = trip.evaluation_score ?? null
  const tags = Array.isArray(trip.tags) ? trip.tags.slice(0, 3) : []
  const year = trip.start_date ? trip.start_date.slice(0, 4) : ''
  const dateStr = formatTripDateRange(trip.start_date, trip.end_date)

  const handleOpen = () => navigate(`/trips/${trip.id}`)

  return (
    <article
      className="trip-card-wrapper"
      role="link"
      tabIndex={0}
      aria-label={`查看行程：${trip.title}`}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleOpen()
        }
      }}
    >
      <div className="trip-card">
        <div className="card-spine" style={{ background: spineColor }} />

        <div className="card-body">
          <div className="card-top">
            <div className="card-title-row">
              <h3 className="card-title">{trip.title}</h3>
              <span className="card-days" style={{ background: spineColor }}>
                {durationBadge}
              </span>
            </div>
            <div className="card-meta-badges">
              {destination && (
                <div className="card-dest" style={{ color: spineColor }}>
                  <EnvironmentOutlined />
                  <span>{destination}</span>
                  {cityCount > 0 && <span className="card-leg">· {cityCount}城</span>}
                </div>
              )}
              {isPrivate && trip.is_featured && (
                <span className="card-flag featured">精选</span>
              )}
              {isPrivate && trip.is_public === false && (
                <span className="card-flag private">仅私有</span>
              )}
            </div>
          </div>

          {trip.tagline && (
            <p className="card-tagline">“{trip.tagline}”</p>
          )}

          {tags.length > 0 && (
            <div className="card-tags">
              {tags.map(tg => (
                <span key={tg} className="card-tag-chip">{tg}</span>
              ))}
            </div>
          )}

          <div className="card-middle">
            {score !== null && (
              <div className={`card-stamp ${stampClass(score)}`}>
                <span className="stamp-score">{score}</span>
                <span className="stamp-label">SCORE</span>
              </div>
            )}
          </div>

          <div className="card-bottom">
            <span className="card-date">
              {year}<br />{dateStr}
            </span>
            {isPrivate && expense > 0 ? (
              <span className="card-expense">
                ¥{expense >= 10000 ? `${(expense / 10000).toFixed(1)}w` : Math.round(expense).toLocaleString()}
              </span>
            ) : (
              <span className="card-index-label">
                {partyLabel(trip.traveler_count)} · #{String(trip.id).padStart(2, '0')}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
