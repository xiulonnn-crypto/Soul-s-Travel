import { useMemo } from 'react'
import { CHART_COLORS } from '../utils/chartPalette'
import './MiniRouteMap.css'

const W = 680
const H = 228
const PAD_X = 62
const PAD_Y = 44

function approxTextWidth(text, fontSize = 11.5) {
  let w = 0
  for (const ch of String(text || '')) {
    w += ch.charCodeAt(0) > 127 ? fontSize * 1.02 : fontSize * 0.62
  }
  return w + 8
}

function overlaps(a, b, pad = 3) {
  return !(a.x2 + pad < b.x1 || b.x2 + pad < a.x1 || a.y2 + pad < b.y1 || b.y2 + pad < a.y1)
}

function buildProjection(points) {
  const lngs = points.map(p => p.lng)
  const lats = points.map(p => p.lat)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)

  const lngSpan = Math.max(maxLng - minLng, 1.5)
  const latSpan = Math.max(maxLat - minLat, 1.2)
  const cx = (minLng + maxLng) / 2
  const cy = (minLat + maxLat) / 2

  const drawW = W - PAD_X * 2
  const drawH = H - PAD_Y * 2
  const scale = Math.min(drawW / (lngSpan * 1.18), drawH / (latSpan * 1.25))

  return ([lng, lat]) => [
    W / 2 + (lng - cx) * scale,
    H / 2 - (lat - cy) * scale,
  ]
}

const LABEL_CANDIDATES = [
  { dx: 0, dy: -20, anchor: 'middle' },
  { dx: 0, dy: 24, anchor: 'middle' },
  { dx: 18, dy: 4, anchor: 'start' },
  { dx: -18, dy: 4, anchor: 'end' },
  { dx: 18, dy: -16, anchor: 'start' },
  { dx: -18, dy: -16, anchor: 'end' },
  { dx: 18, dy: 22, anchor: 'start' },
  { dx: -18, dy: 22, anchor: 'end' },
  { dx: 34, dy: -28, anchor: 'start' },
  { dx: -34, dy: -28, anchor: 'end' },
  { dx: 34, dy: 32, anchor: 'start' },
  { dx: -34, dy: 32, anchor: 'end' },
]

function placeLabels(projected) {
  const h = 15
  const dotBoxes = projected.map(pt => ({ x1: pt.x - 14, y1: pt.y - 14, x2: pt.x + 14, y2: pt.y + 14 }))
  const placed = []

  return projected.map((pt, idx) => {
    const w = approxTextWidth(pt.city)
    let chosen = null
    let bestHits = Infinity

    for (const cand of LABEL_CANDIDATES) {
      let lx = pt.x + cand.dx
      let ly = pt.y + cand.dy
      let x1 = cand.anchor === 'middle' ? lx - w / 2 : (cand.anchor === 'start' ? lx : lx - w)
      let x2 = x1 + w

      // Clamp horizontally so long labels (e.g. 马赛马拉国家保护区) stay inside viewBox.
      if (x1 < 10) {
        const shift = 10 - x1
        x1 += shift
        x2 += shift
        lx += shift
      } else if (x2 > W - 10) {
        const shift = x2 - (W - 10)
        x1 -= shift
        x2 -= shift
        lx -= shift
      }
      if (ly < 18) ly = 18
      if (ly > H - 10) ly = H - 10

      const box = { x1, y1: ly - h + 3, x2, y2: ly + 3 }
      const hits =
        placed.filter(b => overlaps(box, b, 3)).length +
        dotBoxes.filter((b, j) => j !== idx && overlaps(box, b, 2)).length

      if (hits === 0) {
        bestHits = 0
        chosen = { lx, ly, anchor: cand.anchor, box, needsLeader: Math.hypot(cand.dx, cand.dy) > 28 }
        break
      }
      if (hits < bestHits) {
        bestHits = hits
        chosen = { lx, ly, anchor: cand.anchor, box, needsLeader: Math.hypot(cand.dx, cand.dy) > 28 }
      }
    }

    const finalChoice = chosen || {
      lx: Math.min(Math.max(pt.x, w / 2 + 10), W - w / 2 - 10),
      ly: Math.min(Math.max(pt.y - 20, 18), H - 10),
      anchor: 'middle',
      box: { x1: pt.x - w / 2, y1: pt.y - 32, x2: pt.x + w / 2, y2: pt.y - 16 },
      needsLeader: false,
    }
    placed.push(finalChoice.box)
    return { ...pt, label: finalChoice }
  })
}

export default function MiniRouteMap({ route, fallbackCities = [] }) {
  const viewData = useMemo(() => {
    const pts = route?.points || []
    if (!pts.length) return null
    const project = buildProjection(pts)

    const rawProjected = pts.map((p, idx) => {
      const [x, y] = project([p.lng, p.lat])
      return { ...p, x, y, index: idx + 1 }
    })
    const projected = placeLabels(rawProjected)

    const arcs = []
    for (let i = 0; i < projected.length - 1; i += 1) {
      const a = projected[i]
      const b = projected[i + 1]
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len = Math.hypot(dx, dy) || 1
      const bend = Math.min(28, len * 0.18)
      const qx = mx - (dy / len) * bend
      const qy = my + (dx / len) * bend
      arcs.push({
        d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
        key: `${i}-${a.city}-${b.city}`,
      })
    }

    return { projected, arcs }
  }, [route])

  const pillCities = (route?.points?.length)
    ? route.points.map(p => p.city)
    : fallbackCities

  if (!viewData && !pillCities.length) return null

  return (
    <div className="card mini-route-card">
      <div className="mini-route-head">
        <div className="atlas-eyebrow">ROUTE OVERVIEW · 有效游览路线</div>
        {route?.total_km > 0 && (
          <div className="mini-route-km atlas-num">
            含往返常驻城约 {route.total_km.toLocaleString()} km
            {route.has_estimated && <span className="mini-route-est"> · 含估算</span>}
          </div>
        )}
      </div>

      {viewData && (
        <div className="mini-route-canvas">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mini-route-svg"
            role="img"
            aria-label={`行程城市连线示意图，共 ${viewData.projected.length} 站`}
          >
            <defs>
              <pattern id="atlas-dot-grid" width="18" height="18" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#dcd2bf" />
              </pattern>
            </defs>
            <rect x="0" y="0" width={W} height={H} rx="12" fill="#faf7f0" />
            <rect x="0" y="0" width={W} height={H} rx="12" fill="url(#atlas-dot-grid)" opacity="0.65" />

            {viewData.arcs.map(arc => (
              <path
                key={arc.key}
                d={arc.d}
                fill="none"
                stroke={CHART_COLORS.ochre}
                strokeWidth="2"
                strokeDasharray="6 5"
                strokeOpacity="0.72"
                strokeLinecap="round"
              />
            ))}

            {viewData.projected.map(pt => (
              <g key={`${pt.index}-${pt.city}`}>
                {pt.label.needsLeader && (
                  <line
                    x1={pt.x}
                    y1={pt.y}
                    x2={pt.label.lx}
                    y2={pt.label.ly - 4}
                    stroke={CHART_COLORS.ochre}
                    strokeWidth="0.9"
                    strokeOpacity="0.55"
                  />
                )}
                <circle cx={pt.x} cy={pt.y} r="12" fill="#fffdf9" stroke={CHART_COLORS.ochre} strokeWidth="2" />
                <text
                  x={pt.x}
                  y={pt.y + 4}
                  textAnchor="middle"
                  fill={CHART_COLORS.ink}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="Georgia, serif"
                >
                  {pt.index}
                </text>
                <text
                  x={pt.label.lx}
                  y={pt.label.ly}
                  textAnchor={pt.label.anchor}
                  fill={CHART_COLORS.ink}
                  fontSize="11.5"
                  fontWeight="600"
                  stroke="#fffdf9"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                >
                  {pt.city}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {pillCities.length > 0 && (
        <div className="detail-route-chain">
          {pillCities.map((city, i) => (
            <span key={`${city}-${i}`} className="detail-route-step">
              <span className="detail-route-pill">{i + 1}. {city}</span>
              {i < pillCities.length - 1 && <span className="detail-route-arrow">→</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
