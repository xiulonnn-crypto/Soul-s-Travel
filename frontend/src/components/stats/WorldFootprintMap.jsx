import { useEffect, useMemo, useRef, useState } from 'react'
import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import worldJson from '../../assets/world.json'
import { toEnglishCountry } from '../../utils/countryMap'
import { CHART_COLORS, CONTINENT_COLORS } from '../../utils/chartPalette'

// Small islands and countries spanning the date line benefit from an explicit pin.
const PIN_COORDS = {
  Russia: [93, 61], 'United States': [-99, 39], Canada: [-106, 57],
  Brazil: [-52, -12], Australia: [134, -25], 'New Zealand': [172, -41],
  Fiji: [178, -17], Japan: [139, 36], Singapore: [103.8, 1.35],
  Maldives: [73.2, 3.2], 'United Kingdom': [-2, 54], Philippines: [122, 12.2],
}

// 8 directions + expanded radial rings for greedy pixel-space collision avoidance (RULE-004).
const CANDIDATE_DIRS = [
  [0, -1], [1, 0], [-1, 0], [0, 1],
  [0.85, -0.85], [-0.85, -0.85], [0.85, 0.85], [-0.85, 0.85],
  [1, -0.35], [-1, -0.35], [1, 0.35], [-1, 0.35],
]
const RADII = [16, 30, 46, 62, 78]

function approxLabelSize(name) {
  let w = 8
  for (const ch of String(name)) {
    w += ch.charCodeAt(0) > 127 ? 11.5 : 6.8
  }
  return { w, h: 16 }
}

function rectsOverlap(a, b, pad = 2) {
  return !(
    a.x2 + pad < b.x1 ||
    b.x2 + pad < a.x1 ||
    a.y2 + pad < b.y1 ||
    b.y2 + pad < a.y1
  )
}

function computeLabelPlacements(pins, view, containerW, containerH) {
  const W = Math.max(containerW || 760, 260)
  const H = Math.max(containerH || 380, 220)
  // Account for ECharts default geo aspectScale (0.75) inside actual container dimensions.
  const lonScale = (W / 320) * view.zoom
  const latScale = (H / 160) * view.zoom * 0.85
  const project = ([lon, lat]) => [
    W / 2 + (lon - view.center[0]) * lonScale,
    H / 2 - (lat - view.center[1]) * latScale,
  ]

  const pinPts = pins.map(pin => ({ pin, pt: project(pin.value) }))
  const dotBoxes = pinPts.map(({ pt }) => ({ x1: pt[0] - 8, y1: pt[1] - 8, x2: pt[0] + 8, y2: pt[1] + 8 }))

  // Place denser pins first so crowded clusters claim clean outer lanes first.
  const density = pinPts.map((item, i) => ({
    item,
    i,
    score: pinPts.reduce((acc, other, j) => {
      if (i === j) return acc
      const d = Math.hypot(item.pt[0] - other.pt[0], item.pt[1] - other.pt[1])
      return acc + (d < 85 ? 1 : 0)
    }, 0),
  })).sort((a, b) => b.score - a.score || a.item.pt[0] - b.item.pt[0])

  const placedBoxes = []
  const offsets = new Map()
  const insideBounds = (b) => b.x1 >= 6 && b.x2 <= W - 6 && b.y1 >= 8 && b.y2 <= H - 8

  for (const { item: { pin, pt } } of density) {
    const { w, h } = approxLabelSize(pin.name)
    let chosen = null
    let bestOverlap = Infinity
    for (const r of RADII) {
      for (const [ux, uy] of CANDIDATE_DIRS) {
        const dx = Math.round(ux * r)
        const dy = Math.round(uy * r)
        const align = Math.abs(ux) < 0.2 ? 'center' : (ux > 0 ? 'left' : 'right')
        const lx = pt[0] + dx
        const ly = pt[1] + dy
        const x1 = align === 'center' ? lx - w / 2 : (align === 'left' ? lx : lx - w)
        const x2 = x1 + w
        const box = { x1, y1: ly - h / 2, x2, y2: ly + h / 2 }
        if (!insideBounds(box)) continue
        const overlapCount =
          placedBoxes.filter(b => rectsOverlap(box, b, 3)).length +
          dotBoxes.filter(b => rectsOverlap(box, b, 1)).length
        if (overlapCount === 0) {
          chosen = { dx, dy, align, needsLeader: r > 20, box }
          break
        }
        if (overlapCount < bestOverlap) {
          bestOverlap = overlapCount
          chosen = { dx, dy, align, needsLeader: r > 20, box }
        }
      }
      if (chosen && bestOverlap === Infinity) break
    }
    if (!chosen) {
      // Clamp fallback placement strictly inside container bounds.
      const align = pt[0] > W - w - 24 ? 'right' : 'left'
      const rawDx = align === 'right' ? -16 : 16
      const clampedY = Math.min(Math.max(pt[1] - 14, 12), H - 12)
      const dy = Math.round(clampedY - pt[1])
      const x1 = align === 'left' ? pt[0] + rawDx : pt[0] + rawDx - w
      chosen = { dx: rawDx, dy, align, needsLeader: true, box: { x1, y1: clampedY - h / 2, x2: x1 + w, y2: clampedY + h / 2 } }
    }
    placedBoxes.push(chosen.box)
    offsets.set(pin.name, chosen)
  }
  return offsets
}

function viewForPins(pins) {
  if (!pins.length) return { center: [13, 17], zoom: 1.07 }
  const longitudes = pins.map(pin => pin.value[0])
  const latitudes = pins.map(pin => pin.value[1])
  const minLongitude = Math.min(...longitudes)
  const maxLongitude = Math.max(...longitudes)
  const minLatitude = Math.min(...latitudes)
  const maxLatitude = Math.max(...latitudes)
  const longitudeSpan = maxLongitude - minLongitude
  const latitudeSpan = maxLatitude - minLatitude
  return {
    center: [(minLongitude + maxLongitude) / 2, (minLatitude + maxLatitude) / 2],
    zoom: Math.min(1.45, Math.max(1.07, Math.min(
      360 / (longitudeSpan + 70),
      180 / (latitudeSpan + 60),
    ))),
  }
}

let registered = false
function registerWorld() {
  if (!registered) {
    echarts.registerMap('travel-world', worldJson)
    registered = true
  }
}

function collectRing(points, rings) {
  if (!Array.isArray(points) || !points.length) return
  if (typeof points[0][0] === 'number') { rings.push(points); return }
  points.forEach(part => collectRing(part, rings))
}

function featureCenter(feature) {
  const rings = []
  collectRing(feature.geometry?.coordinates, rings)
  const ring = rings.sort((a, b) => b.length - a.length)[0]
  if (!ring?.length) return null
  let minX = 180, maxX = -180, minY = 90, maxY = -90
  ring.forEach(([x, y]) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  })
  return [(minX + maxX) / 2, (minY + maxY) / 2]
}

const featureCenters = new Map(worldJson.features.map(feature => [feature.properties.name, featureCenter(feature)]))
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export { CONTINENT_COLORS }

export default function WorldFootprintMap({
  countries = [],
  byContinent = [],
  selectedCountry = null,
  onSelectCountry,
}) {
  registerWorld()
  const wrapRef = useRef(null)
  const [size, setSize] = useState({ w: 760, h: 380 })

  useEffect(() => {
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize(prev => (Math.abs(prev.w - rect.width) > 12 || Math.abs(prev.h - rect.height) > 12
          ? { w: Math.round(rect.width), h: Math.round(rect.height) }
          : prev))
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const isCompact = size.w < 640

  const continentByCountry = useMemo(() => new Map(
    byContinent.flatMap(item => item.countries.map(country => [country, item.continent]))
  ), [byContinent])

  const pins = useMemo(() => countries.map(([name, visits]) => {
    const english = toEnglishCountry(name)
    const coord = PIN_COORDS[english] || featureCenters.get(english)
    return coord ? { name, value: [...coord, visits], continent: continentByCountry.get(name) || '其他' } : null
  }).filter(Boolean), [countries, continentByCountry])

  // China remains in the footprint list but is intentionally omitted from the map.
  const mapPins = useMemo(() => pins.filter(pin => pin.name !== '中国'), [pins])
  const view = useMemo(() => viewForPins(mapPins), [mapPins])
  const labelPlacements = useMemo(
    () => computeLabelPlacements(mapPins, view, size.w, size.h),
    [mapPins, view, size.w, size.h]
  )

  const ringData = useMemo(() => mapPins.map(pin => {
    const isSel = pin.name === selectedCountry
    const baseColor = CONTINENT_COLORS[pin.continent] || CHART_COLORS.neutral
    return {
      ...pin,
      itemStyle: {
        color: CHART_COLORS.paper,
        borderWidth: isSel ? 2.5 : 1.5,
        borderColor: isSel ? CHART_COLORS.ochre : baseColor,
      },
    }
  }), [mapPins, selectedCountry])

  const visibleLabelPins = useMemo(
    () => (isCompact ? mapPins.filter(pin => pin.name === selectedCountry) : mapPins),
    [isCompact, mapPins, selectedCountry]
  )

  const option = useMemo(() => ({
    animationDuration: 550,
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: CHART_COLORS.paper,
      borderColor: CHART_COLORS.grid,
      textStyle: { color: CHART_COLORS.ink, fontSize: 12 },
      formatter: param => param.data?.value?.length === 3
        ? `${escapeHtml(param.data.name)}<br/>到访 ${param.data.value[2]} 次 · 点击查看足迹`
        : '',
    },
    geo: {
      map: 'travel-world',
      roam: true,
      silent: false,
      center: view.center,
      zoom: view.zoom,
      scaleLimit: { min: 0.85, max: 5 },
      itemStyle: {
        areaColor: '#EEE7DA',
        borderColor: CHART_COLORS.paper,
        borderWidth: 0.7,
        decal: { symbol: 'circle', symbolSize: 1.5, color: '#C8BAA3', dashArrayX: [1, 5], dashArrayY: [1, 5] },
      },
      emphasis: { itemStyle: { areaColor: '#e4d2b5' }, label: { show: false } },
      select: { disabled: true },
    },
    series: [
      {
        type: 'scatter',
        coordinateSystem: 'geo',
        z: 5,
        cursor: onSelectCountry ? 'pointer' : 'default',
        symbolSize: (_val, params) => (params?.data?.name === selectedCountry ? 28 : 19),
        tooltip: { show: false },
        data: ringData,
      },
      {
        type: 'scatter',
        coordinateSystem: 'geo',
        z: 6,
        cursor: onSelectCountry ? 'pointer' : 'default',
        symbolSize: (_val, params) => (params?.data?.name === selectedCountry ? 11 : 8),
        itemStyle: {
          color: params => CONTINENT_COLORS[params.data.continent] || CHART_COLORS.neutral,
          shadowBlur: 5,
          shadowColor: 'rgba(75, 54, 31, .25)',
        },
        data: mapPins,
      },
      {
        type: 'custom',
        coordinateSystem: 'geo',
        z: 8,
        silent: true,
        data: visibleLabelPins.map(pin => pin.value),
        renderItem: (params, api) => {
          const pin = visibleLabelPins[params.dataIndex]
          if (!pin) return null
          const place = labelPlacements.get(pin.name) || { dx: 12, dy: -12, align: 'left', needsLeader: false }
          const point = api.coord([api.value(0), api.value(1)])
          const labelX = point[0] + place.dx
          const labelY = point[1] + place.dy
          const lineEndX = place.align === 'right' ? labelX + 3 : (place.align === 'left' ? labelX - 3 : labelX)
          const color = CONTINENT_COLORS[pin.continent] || CHART_COLORS.neutral
          const isSelected = pin.name === selectedCountry
          const children = []
          if (place.needsLeader) {
            children.push({
              type: 'line',
              shape: { x1: point[0], y1: point[1], x2: lineEndX, y2: labelY },
              style: { stroke: isSelected ? CHART_COLORS.ochre : color, lineWidth: isSelected ? 1.5 : 0.9, opacity: 0.65, fill: 'none' },
            })
          }
          children.push({
            type: 'text',
            style: {
              text: pin.name,
              x: labelX,
              y: labelY,
              align: place.align,
              verticalAlign: 'middle',
              fill: isSelected ? CHART_COLORS.ochre : CHART_COLORS.ink,
              font: `${isSelected ? 700 : 600} 11px PingFang SC, Microsoft YaHei, sans-serif`,
              stroke: CHART_COLORS.paper,
              lineWidth: 4,
              lineJoin: 'round',
            },
          })
          return { type: 'group', children }
        },
      },
    ],
  }), [mapPins, ringData, visibleLabelPins, view, labelPlacements, selectedCountry, onSelectCountry])

  const onEvents = useMemo(() => {
    if (!onSelectCountry) return undefined
    return {
      click: (params) => {
        if (params?.seriesType === 'scatter' && params?.data?.name) {
          onSelectCountry(params.data.name)
        }
      },
    }
  }, [onSelectCountry])

  return (
    <div ref={wrapRef} style={{ height: '100%', width: '100%' }}>
      <ReactECharts
        option={option}
        onEvents={onEvents}
        style={{ height: '100%', width: '100%' }}
        notMerge
        lazyUpdate
      />
    </div>
  )
}
