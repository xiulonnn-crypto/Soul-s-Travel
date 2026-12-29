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
          bestOverlap = 0
          chosen = { dx, dy, align, needsLeader: r > 20, box }
          break
        }
        if (overlapCount < bestOverlap) {
          bestOverlap = overlapCount
          chosen = { dx, dy, align, needsLeader: r > 20, box }
        }
      }
      if (bestOverlap === 0) break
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

function tintHex(hex, alpha = 0.42) {
  const clean = String(hex || '').replace('#', '')
  if (clean.length !== 6) return 'rgba(164, 119, 61, 0.35)'
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export default function WorldFootprintMap({
  countries = [],
  byContinent = [],
  routes = null,
  wishlist = [],
  mapMode = 'pins',
  selectedCountry = null,
  onSelectCountry,
  onOpenWishlist,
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
  const reduceMotion = useMemo(() => prefersReducedMotion(), [])

  const continentByCountry = useMemo(() => new Map(
    byContinent.flatMap(item => item.countries.map(country => [country, item.continent]))
  ), [byContinent])

  const countryVisitsMap = useMemo(() => new Map(countries), [countries])

  const englishToZh = useMemo(() => {
    const m = new Map()
    for (const [name] of countries) {
      if (name !== '中国') m.set(toEnglishCountry(name), name)
    }
    return m
  }, [countries])

  const pins = useMemo(() => countries.map(([name, visits]) => {
    const english = toEnglishCountry(name)
    const coord = PIN_COORDS[english] || featureCenters.get(english)
    return coord ? { name, value: [...coord, visits], continent: continentByCountry.get(name) || '其他' } : null
  }).filter(Boolean), [countries, continentByCountry])

  // China remains in the footprint list but is intentionally omitted from country pin markers.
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

  const routeLines = useMemo(() => (routes?.segments || []).map(seg => ({
    fromName: seg.from_city,
    toName: seg.to_city,
    coords: [seg.from_coord, seg.to_coord],
    km: seg.km,
    count: seg.count,
    estimated: seg.estimated,
    lineStyle: {
      color: seg.is_international ? CHART_COLORS.ochre : CHART_COLORS.slate,
      width: Math.min(2.6, 1.1 + (seg.count - 1) * 0.45),
      opacity: seg.is_international ? 0.52 : 0.36,
      curveness: seg.is_international ? 0.22 : 0.14,
    },
  })), [routes])

  const routeCityDots = useMemo(() => (routes?.city_points || [])
    .filter(pt => !(pt.city === routes?.home_city && pt.country === (routes?.home_country || '中国')))
    .map(pt => ({
      name: pt.country,
      city: pt.city,
      visits: pt.visits,
      continent: pt.continent,
      estimated: pt.estimated,
      value: [pt.lng, pt.lat, pt.visits],
      itemStyle: {
        color: CONTINENT_COLORS[pt.continent] || CHART_COLORS.ochre,
        borderColor: CHART_COLORS.paper,
        borderWidth: 1,
      },
    })), [routes])

  const homePinData = useMemo(() => {
    if (!routes?.home_coord) return []
    return [{
      name: routes.home_city || '北京',
      value: [...routes.home_coord, 0],
      isHome: true,
    }]
  }, [routes])

  const wishlistPins = useMemo(() => {
    if (!Array.isArray(wishlist) || !wishlist.length) return []
    return wishlist
      .filter(item => typeof item?.lat === 'number' && typeof item?.lng === 'number')
      .map(item => ({
        name: item.city ? `${item.country} · ${item.city}` : item.country,
        country: item.country,
        city: item.city || '',
        targetYear: item.target_year,
        estimated: Boolean(item.coord_estimated),
        isWishlist: true,
        value: [item.lng, item.lat, 0],
      }))
  }, [wishlist])

  const geoRegions = useMemo(() => {
    if (mapMode !== 'choropleth') return []
    return countries
      .filter(([name]) => name !== '中国')
      .map(([name, visits]) => {
        const cont = continentByCountry.get(name) || '其他'
        const base = CONTINENT_COLORS[cont] || CHART_COLORS.ochre
        const isSel = name === selectedCountry
        const alpha = isSel ? 0.72 : Math.min(0.62, 0.28 + (visits - 1) * 0.11)
        return {
          name: toEnglishCountry(name),
          itemStyle: {
            areaColor: tintHex(base, alpha),
            borderColor: isSel ? CHART_COLORS.ochre : CHART_COLORS.paper,
            borderWidth: isSel ? 1.8 : 0.8,
          },
          emphasis: {
            itemStyle: { areaColor: tintHex(base, 0.76) },
            label: { show: false },
          },
        }
      })
  }, [mapMode, countries, continentByCountry, selectedCountry])

  const option = useMemo(() => {
    const series = []
    if (mapMode === 'routes') {
      series.push(
        {
          type: 'lines',
          coordinateSystem: 'geo',
          z: 4,
          effect: {
            show: !reduceMotion,
            period: 5,
            trailLength: 0.28,
            color: CHART_COLORS.ochre,
            symbol: 'circle',
            symbolSize: 3.5,
          },
          lineStyle: { curveness: 0.22 },
          data: routeLines,
        },
        {
          type: 'scatter',
          coordinateSystem: 'geo',
          z: 6,
          cursor: onSelectCountry ? 'pointer' : 'default',
          symbolSize: (_val, params) => (params?.data?.name === selectedCountry ? 11 : 6.5),
          data: routeCityDots,
        },
        {
          type: 'scatter',
          coordinateSystem: 'geo',
          z: 7,
          symbol: 'diamond',
          symbolSize: 12,
          itemStyle: {
            color: CHART_COLORS.paper,
            borderColor: CHART_COLORS.ochre,
            borderWidth: 2,
          },
          data: homePinData,
        }
      )
    } else if (mapMode === 'choropleth') {
      series.push({
        type: 'scatter',
        coordinateSystem: 'geo',
        z: 6,
        cursor: onSelectCountry ? 'pointer' : 'default',
        symbolSize: (_val, params) => (params?.data?.name === selectedCountry ? 10 : 6),
        itemStyle: {
          color: params => CONTINENT_COLORS[params.data.continent] || CHART_COLORS.neutral,
          borderColor: CHART_COLORS.paper,
          borderWidth: 1,
        },
        data: mapPins,
      })
    } else {
      series.push(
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
      )
    }

    if (wishlistPins.length > 0) {
      series.push({
        type: 'scatter',
        coordinateSystem: 'geo',
        z: 4,
        symbol: 'circle',
        symbolSize: 13,
        cursor: onOpenWishlist ? 'pointer' : 'default',
        itemStyle: {
          color: 'rgba(255, 253, 249, 0.35)',
          borderColor: CHART_COLORS.ochre,
          borderWidth: 1.6,
          borderType: 'dashed',
        },
        emphasis: {
          scale: 1.25,
          itemStyle: { color: 'rgba(164, 119, 61, 0.14)', borderWidth: 2 },
        },
        data: wishlistPins,
      })
    }

    series.push({
      type: 'custom',
      coordinateSystem: 'geo',
      z: 8,
      silent: true,
      data: (mapMode === 'routes' && !isCompact)
        ? mapPins.filter(pin => pin.name === selectedCountry).map(pin => pin.value)
        : visibleLabelPins.map(pin => pin.value),
      renderItem: (params, api) => {
        const list = (mapMode === 'routes' && !isCompact)
          ? mapPins.filter(pin => pin.name === selectedCountry)
          : visibleLabelPins
        const pin = list[params.dataIndex]
        if (!pin) return null
        const rawPlace = labelPlacements.get(pin.name) || { dx: 12, dy: -12, align: 'left', needsLeader: false }
        const point = api.coord([api.value(0), api.value(1)])
        // On narrow screens clamp leader offset close to the selected pin so lines never span half the map.
        let dx = isCompact ? Math.max(-28, Math.min(28, rawPlace.dx)) : rawPlace.dx
        let dy = isCompact ? Math.max(-24, Math.min(24, rawPlace.dy)) : rawPlace.dy
        let align = rawPlace.align
        if (isCompact) {
          if (point[0] > size.w - 64) { dx = -16; align = 'right' }
          else if (point[0] < 64) { dx = 16; align = 'left' }
          else { align = 'center'; dx = 0; dy = point[1] < 36 ? 18 : -18 }
        }
        const labelX = point[0] + dx
        const labelY = point[1] + dy
        const lineEndX = align === 'right' ? labelX + 3 : (align === 'left' ? labelX - 3 : labelX)
        const color = CONTINENT_COLORS[pin.continent] || CHART_COLORS.neutral
        const isSelected = pin.name === selectedCountry
        const children = []
        if (rawPlace.needsLeader || isCompact) {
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
            align,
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
    })

    return {
      animationDuration: reduceMotion ? 0 : 550,
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: CHART_COLORS.paper,
        borderColor: CHART_COLORS.grid,
        textStyle: { color: CHART_COLORS.ink, fontSize: 12 },
        formatter: param => {
          if (param.seriesType === 'lines' && param.data?.km) {
            const estSuffix = param.data.estimated ? '（估算）' : ''
            return `${escapeHtml(param.data.fromName)} ↔ ${escapeHtml(param.data.toName)}<br/>航程约 ${param.data.km.toLocaleString()} km${estSuffix} · 往返/经过 ${param.data.count} 次`
          }
          if (param.data?.isHome) {
            return `出发原点：${escapeHtml(param.data.name)}`
          }
          if (param.data?.isWishlist) {
            const yr = param.data.targetYear != null ? `（计划 ${escapeHtml(param.data.targetYear)}）` : ''
            const est = param.data.estimated ? ' · 国家中心估算' : ''
            return `想去清单：${escapeHtml(param.data.name)}${yr}<br/>未解锁目标${est}`
          }
          if (param.data?.city) {
            return `${escapeHtml(param.data.city)}（${escapeHtml(param.data.name)}）<br/>到访 ${param.data.visits} 次 · 点击查看国家足迹`
          }
          if (param.data?.value?.length === 3) {
            return `${escapeHtml(param.data.name)}<br/>到访 ${param.data.value[2]} 次 · 点击查看足迹`
          }
          if (param.componentType === 'geo' && param.name) {
            const zh = englishToZh.get(param.name)
            if (zh) {
              return `${escapeHtml(zh)}<br/>到访 ${countryVisitsMap.get(zh) || 1} 次 · 点击查看足迹`
            }
          }
          return ''
        },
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
          decal: mapMode === 'choropleth'
            ? undefined
            : { symbol: 'circle', symbolSize: 1.5, color: '#C8BAA3', dashArrayX: [1, 5], dashArrayY: [1, 5] },
        },
        regions: geoRegions,
        emphasis: { itemStyle: { areaColor: '#e4d2b5' }, label: { show: false } },
        select: { disabled: true },
      },
      series,
    }
  }, [
    mapMode, mapPins, ringData, visibleLabelPins, routeLines, routeCityDots,
    homePinData, wishlistPins, geoRegions, view, labelPlacements, selectedCountry, onSelectCountry,
    onOpenWishlist, isCompact, size.w, reduceMotion, englishToZh, countryVisitsMap,
  ])

  const onEvents = useMemo(() => {
    if (!onSelectCountry && !onOpenWishlist) return undefined
    return {
      click: (params) => {
        if (params?.seriesType === 'scatter' && params?.data?.isWishlist) {
          onOpenWishlist?.()
          return
        }
        if (params?.seriesType === 'scatter' && !params?.data?.isHome && params?.data?.name) {
          onSelectCountry?.(params.data.name)
          return
        }
        if (params?.componentType === 'geo' && params?.name) {
          const zh = englishToZh.get(params.name)
          if (zh) onSelectCountry?.(zh)
        }
      },
    }
  }, [onSelectCountry, onOpenWishlist, englishToZh])

  return (
    <div ref={wrapRef} role="img" aria-label="世界旅行足迹交互地图" style={{ height: '100%', width: '100%' }}>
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
