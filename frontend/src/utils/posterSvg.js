// Pure frontend 3:4 Travel Atlas poster SVG builder & PNG rasterizer (REQ-016).
// Strictly non-monetary (RULE-002): never accepts or renders expense/income/budget fields.
import worldJson from '../assets/world.json'
import { toEnglishCountry } from './countryMap'
import { CHART_COLORS, CONTINENT_COLORS } from './chartPalette'

export const POSTER_WIDTH = 900
export const POSTER_HEIGHT = 1200

const MAP_BOX = { x: 64, y: 268, w: 772, h: 356 }

function esc(value) {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[ch])
}

function projectWorld(lng, lat) {
  // Equirectangular projection framed to exclude Antarctica and center Eurasia/Africa cleanly.
  const minLng = -170
  const maxLng = 190
  const minLat = -56
  const maxLat = 78
  const x = MAP_BOX.x + ((lng - minLng) / (maxLng - minLng)) * MAP_BOX.w
  const y = MAP_BOX.y + ((maxLat - lat) / (maxLat - minLat)) * MAP_BOX.h
  return [x, y]
}

function ringToPath(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return ''
  // Mild vertex stride keeps poster SVG fast & compact without losing recognizable coastlines.
  const step = ring.length > 80 ? 3 : (ring.length > 35 ? 2 : 1)
  const parts = []
  for (let i = 0; i < ring.length; i += step) {
    const [lng, lat] = ring[i]
    if (lat < -58) continue
    const [x, y] = projectWorld(lng, lat)
    parts.push(`${parts.length === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return parts.length >= 3 ? `${parts.join('')}Z` : ''
}

function featurePath(feature) {
  const geom = feature?.geometry
  if (!geom?.coordinates) return ''
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : (geom.type === 'MultiPolygon' ? geom.coordinates : [])
  let d = ''
  for (const poly of polys) {
    const outer = poly[0]
    if (outer) d += ringToPath(outer)
  }
  return d
}

const WORLD_FEATURES = (worldJson.features || []).map(f => ({
  name: f.properties?.name || '',
  d: featurePath(f),
})).filter(f => f.d)

function heatColor(days) {
  if (!days) return '#f3ede2'
  if (days <= 4) return '#ead9bc'
  if (days <= 9) return '#c99e63'
  return '#8f622c'
}

function fmtYearMonth(iso) {
  if (!iso) return ''
  const [y, m] = iso.slice(0, 7).split('-')
  return `${y}.${m}`
}

export function buildAtlasPosterSvg({
  profile,
  overview,
  destinations,
  routes,
  rhythm,
  trips = [],
  selectedYear = 'all',
}) {
  const isAll = selectedYear === 'all'
  const displayName = profile?.display_name || 'Soul'
  const homeCity = profile?.home_city || routes?.home_city || '北京'
  const bio = Array.from(profile?.bio || '把每一次远行，排成一本可翻阅的纸面地图册').slice(0, 42).join('')
  const years = overview?.available_years || []
  const spanLabel = isAll
    ? (years.length > 1 ? `${years[years.length - 1]}–${years[0]} CAREER` : (years[0] ? `${years[0]} EDITION` : 'CAREER'))
    : `${selectedYear} YEAR IN REVIEW`

  const headline = isAll
    ? `从 ${fmtYearMonth(overview?.first_trip_date) || '出发'} 至今，走过 ${overview?.total_trips ?? 0} 次远方`
    : `${selectedYear} 年，走过 ${overview?.total_trips ?? 0} 次远方 · ${overview?.total_countries ?? 0} 国`

  const continentByCountry = new Map(
    (destinations?.by_continent || []).flatMap(item => item.countries.map(c => [c, item.continent]))
  )
  const visitedEnglish = new Set(
    (destinations?.countries || [])
      .map(([name]) => name)
      .filter(name => name !== '中国')
      .map(name => ({ en: toEnglishCountry(name), continent: continentByCountry.get(name) || '其他' }))
      .map(x => `${x.en}|${x.continent}`)
  )
  const visitedFillByEn = new Map()
  for (const token of visitedEnglish) {
    const [en, cont] = token.split('|')
    visitedFillByEn.set(en, CONTINENT_COLORS[cont] || CHART_COLORS.ochre)
  }

  const mapPaths = WORLD_FEATURES.map(f => {
    const hitColor = visitedFillByEn.get(f.name)
    const fill = hitColor ? hitColor : '#e8dfd0'
    const opacity = hitColor ? '0.32' : '1'
    return `<path d="${f.d}" fill="${fill}" fill-opacity="${opacity}" stroke="#fffdf9" stroke-width="0.65"/>`
  }).join('')

  // Great-circle route arcs
  const arcLines = (routes?.segments || []).slice(0, 48).map(seg => {
    const [x1, y1] = projectWorld(seg.from_coord[0], seg.from_coord[1])
    const [x2, y2] = projectWorld(seg.to_coord[0], seg.to_coord[1])
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const dist = Math.hypot(x2 - x1, y2 - y1)
    const bend = Math.min(44, Math.max(12, dist * 0.2))
    const qy = my - bend
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${CHART_COLORS.ochre}" stroke-width="${seg.count > 1 ? 1.8 : 1.15}" stroke-opacity="0.58" stroke-linecap="round"/>`
  }).join('')

  const cityDots = (routes?.city_points || []).filter(p => p.country !== '中国').map(pt => {
    const [x, y] = projectWorld(pt.lng, pt.lat)
    const color = CONTINENT_COLORS[pt.continent] || CHART_COLORS.ochre
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="${color}" stroke="#fffdf9" stroke-width="1.2"/>`
  }).join('')

  const homeCoord = routes?.home_coord || [116.4074, 39.9042]
  const [hx, hy] = projectWorld(homeCoord[0], homeCoord[1])
  const homePin = `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="6" fill="#fffdf9" stroke="${CHART_COLORS.ochre}" stroke-width="2"/><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="2.5" fill="${CHART_COLORS.ochre}"/>`

  // 6 KPI tiles (strictly non-monetary!)
  const totalKm = routes?.total_km ?? overview?.total_km ?? 0
  const kmDisplay = totalKm >= 10000 ? `${(totalKm / 10000).toFixed(1)}w` : totalKm.toLocaleString()
  const laps = routes?.earth_laps ?? overview?.earth_laps ?? 0
  const kpis = [
    { val: String(overview?.total_trips ?? 0), sub: '', label: '次远方' },
    { val: String(overview?.total_countries ?? 0), sub: `${overview?.world_coverage ?? 0}%`, label: '有效国 · 解锁地球' },
    { val: String(overview?.total_cities ?? 0), sub: '', label: '座城市' },
    { val: String(overview?.total_days ?? 0), sub: '晚', label: `含首尾 ${overview?.total_days_inclusive ?? 0} 天` },
    { val: String(overview?.total_continents ?? 0), sub: '', label: '大洲' },
    { val: kmDisplay, sub: 'km', label: `约绕地球 ${laps} 圈` },
  ]
  const kpiSvg = kpis.map((k, idx) => {
    const col = idx % 3
    const row = Math.floor(idx / 3)
    const cw = 244
    const ch = 84
    const x = 64 + col * (cw + 20)
    const y = 656 + row * (ch + 16)
    return `
      <rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="14" fill="#faf6ee" stroke="#e4dbcd" stroke-width="1"/>
      <text x="${x + 20}" y="${y + 42}" font-family="Georgia, serif" font-size="30" font-weight="600" fill="${CHART_COLORS.ink}">${esc(k.val)}<tspan dx="5" font-size="13" fill="${CHART_COLORS.ochre}">${esc(k.sub)}</tspan></text>
      <text x="${x + 20}" y="${y + 66}" font-family="'PingFang SC', sans-serif" font-size="11.5" fill="${CHART_COLORS.muted}">${esc(k.label)}</text>
    `
  }).join('')

  // Compact rhythm heatmap strip (up to 6 active years, or single year)
  const cellMap = new Map()
  for (const c of (rhythm?.cells || [])) cellMap.set(`${c.year}-${c.month}`, c.days)
  const allActiveYears = (rhythm?.years || []).filter(y => {
    if (!isAll && Number(selectedYear) !== y) return false
    for (let m = 1; m <= 12; m += 1) {
      if (cellMap.get(`${y}-${m}`)) return true
    }
    return false
  })
  const activeYears = allActiveYears.slice(0, 6)
  const rhythmCaption = allActiveYears.length > 6
    ? 'RHYTHM HEATMAP · 出行节律（近 6 个活跃年）'
    : 'RHYTHM HEATMAP · 出行节律（按自然日）'

  const rhythmRowsSvg = activeYears.map((yr, rIdx) => {
    const ry = 890 + rIdx * 23
    let row = `<text x="64" y="${ry + 11}" font-family="Georgia, serif" font-size="11" fill="${CHART_COLORS.muted}">${yr}</text>`
    for (let m = 1; m <= 12; m += 1) {
      const days = cellMap.get(`${yr}-${m}`) || 0
      const cx = 112 + (m - 1) * 38
      row += `<rect x="${cx}" y="${ry}" width="32" height="14" rx="4" fill="${heatColor(days)}" stroke="#e3dacb" stroke-width="0.6"/>`
    }
    return row
  }).join('')

  // Keywords & tags (pure non-monetary)
  const tagCounts = new Map()
  for (const tr of trips) {
    for (const tg of (tr.tags || [])) tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1)
  }
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => `#${t}`)
  if (!topTags.length) {
    (destinations?.countries || []).slice(0, 4).forEach(([name]) => topTags.push(name))
  }
  let tagX = 64
  const tagsSvg = topTags.map(tg => {
    const w = Math.max(66, tg.length * 14 + 26)
    if (tagX + w > 640) return ''
    const el = `<rect x="${tagX}" y="1064" width="${w}" height="30" rx="15" fill="#f2eadc" stroke="#ded2be" stroke-width="1"/><text x="${tagX + w / 2}" y="1084" text-anchor="middle" font-family="'PingFang SC', sans-serif" font-size="12" fill="#5e5346">${esc(tg)}</text>`
    tagX += w + 10
    return el
  }).join('')

  const monthLabels = Array.from({ length: 12 }, (_, idx) => {
    const cx = 128 + idx * 38
    return `<text x="${cx}" y="881" text-anchor="middle" font-family="Georgia, serif" font-size="9.5" fill="${CHART_COLORS.muted}">${idx + 1}</text>`
  }).join('')

  const stampMain = isAll ? `${overview?.total_countries ?? 0} 国` : `${selectedYear}`
  const stampSub = isAll ? `${overview?.world_coverage ?? 0}% WORLD` : `${overview?.total_countries ?? 0} COUNTRIES`

  const topCountriesText = (destinations?.countries || [])
    .slice(0, 6)
    .map(([c]) => c)
    .join(' · ')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${POSTER_WIDTH}" height="${POSTER_HEIGHT}" viewBox="0 0 ${POSTER_WIDTH} ${POSTER_HEIGHT}">
  <rect width="${POSTER_WIDTH}" height="${POSTER_HEIGHT}" fill="#eee8dd"/>
  <rect x="34" y="34" width="832" height="1132" rx="22" fill="#fffdf9" stroke="#dfd3bf" stroke-width="1.5"/>
  <rect x="46" y="46" width="808" height="1108" rx="16" fill="none" stroke="#eee5d6" stroke-width="1"/>

  <!-- Editorial Header -->
  <text x="64" y="92" font-family="Georgia, serif" font-size="12" font-weight="600" letter-spacing="3.2" fill="${CHART_COLORS.muted}">SOUL'S TRAVEL · TRAVEL ATLAS</text>
  <text x="836" y="92" text-anchor="end" font-family="Georgia, serif" font-size="12" font-weight="600" letter-spacing="2.4" fill="${CHART_COLORS.ochre}">${esc(spanLabel)}</text>
  <line x1="64" y1="108" x2="836" y2="108" stroke="#e4dbcd" stroke-width="1"/>

  <text x="64" y="156" font-family="'Songti SC', 'STSong', Georgia, serif" font-size="18" fill="${CHART_COLORS.muted}">${esc(displayName)} · 常驻${esc(homeCity)}</text>
  <text x="64" y="206" font-family="'Songti SC', 'STSong', Georgia, serif" font-size="38" font-weight="700" fill="${CHART_COLORS.ink}">${esc(headline)}</text>
  <text x="64" y="240" font-family="'PingFang SC', 'Microsoft YaHei', sans-serif" font-size="14" fill="#6b6255">「${esc(bio)}」</text>

  <!-- Map Panel -->
  <rect x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}" rx="18" fill="#faf6ee" stroke="#e5dccb" stroke-width="1"/>
  <clipPath id="poster-map-clip">
    <rect x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}" rx="18"/>
  </clipPath>
  <g clip-path="url(#poster-map-clip)">
    ${mapPaths}
    ${arcLines}
    ${cityDots}
    ${homePin}
  </g>
  <text x="${MAP_BOX.x + 18}" y="${MAP_BOX.y + MAP_BOX.h - 14}" font-family="'PingFang SC', sans-serif" font-size="10.5" fill="${CHART_COLORS.muted}">足迹：${esc(topCountriesText || '等待出发')}</text>

  <!-- KPI 6 Grid -->
  ${kpiSvg}

  <!-- Rhythm Strip -->
  <text x="64" y="862" font-family="Georgia, serif" font-size="11" font-weight="600" letter-spacing="2.4" fill="${CHART_COLORS.muted}">${esc(rhythmCaption)}</text>
  ${monthLabels}
  ${rhythmRowsSvg || `<text x="64" y="920" font-family="'PingFang SC', sans-serif" font-size="12" fill="${CHART_COLORS.muted}">暂无跨年热力数据</text>`}

  <!-- Tags & Keywords -->
  <text x="64" y="1050" font-family="Georgia, serif" font-size="10.5" font-weight="600" letter-spacing="2.2" fill="${CHART_COLORS.muted}">KEYWORDS</text>
  ${tagsSvg}

  <!-- Vintage Stamp Seal -->
  <g transform="translate(756, 995) rotate(-8)">
    <circle cx="0" cy="0" r="64" fill="#fffdf9" stroke="${CHART_COLORS.ochre}" stroke-width="2.5"/>
    <circle cx="0" cy="0" r="56" fill="none" stroke="${CHART_COLORS.ochre}" stroke-width="1.2" stroke-dasharray="4 3"/>
    <text x="0" y="-22" text-anchor="middle" font-family="Georgia, serif" font-size="9" letter-spacing="1.8" fill="${CHART_COLORS.ochre}">ATLAS SEAL</text>
    <text x="0" y="10" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="24" font-weight="700" fill="${CHART_COLORS.ink}">${esc(stampMain)}</text>
    <text x="0" y="31" text-anchor="middle" font-family="Georgia, serif" font-size="9" letter-spacing="1.2" fill="${CHART_COLORS.muted}">${esc(stampSub)}</text>
  </g>

  <!-- Footer -->
  <line x1="64" y1="1116" x2="836" y2="1116" stroke="#e4dbcd" stroke-width="1"/>
  <text x="64" y="1140" font-family="'PingFang SC', sans-serif" font-size="11" fill="${CHART_COLORS.muted}">非商业个人旅行档案 · 不含单程花费与隐私信息</text>
  <text x="836" y="1140" text-anchor="end" font-family="Georgia, serif" font-size="11" fill="${CHART_COLORS.muted}">Generated by Soul's Travel</text>
</svg>`
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadPosterSvg(svgString, filename) {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
  triggerDownload(blob, filename)
}

export function downloadPosterPng(svgString, filename, width = 1080, height = 1440) {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#eee8dd'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        URL.revokeObjectURL(url)
        canvas.toBlob(blob => {
          if (!blob) {
            reject(new Error('PNG export failed'))
            return
          }
          triggerDownload(blob, filename)
          resolve(true)
        }, 'image/png')
      } catch (err) {
        URL.revokeObjectURL(url)
        reject(err)
      }
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err || new Error('SVG render failed'))
    }
    img.src = url
  })
}
