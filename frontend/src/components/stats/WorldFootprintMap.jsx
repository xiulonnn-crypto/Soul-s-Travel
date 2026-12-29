import { useMemo } from 'react'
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
  Maldives: [73.2, 3.2], 'United Kingdom': [-2, 54],
}

// Pixel offsets reserve label space around the dense Europe and Southeast Asia clusters.
const LABEL_OFFSETS = {
  // Europe: labels fan out from west to east, so their leaders never cross.
  '英国': [-34, -8], '挪威': [-44, -22], '瑞典': [18, -50], '丹麦': [28, -16],
  '芬兰': [38, -28], '德国': [40, 2], '奥地利': [42, 22],
  // Southeast Asia: left, lower-left, lower, right and lower-right lanes stay separate.
  '缅甸': [-42, -10], '泰国': [-46, -12], '马来西亚': [-58, 32],
  '新加坡': [30, 56], '越南': [42, 25], '文莱': [44, 6],
}

const DIRECT_LABEL_POSITIONS = {
  '蒙古': 'top', '日本': 'right', '韩国': 'bottom', '斯里兰卡': 'right', '马尔代夫': 'left',
  '英国': 'left', '挪威': 'left', '芬兰': 'right', '埃及': 'left', '肯尼亚': 'right',
}

function labelOffset(name, index) {
  return LABEL_OFFSETS[name] || (index % 2 ? [18, -18] : [-18, 20])
}

const DENSE_NEIGHBOR_DISTANCE = 11

function isNearby(first, second) {
  const [firstLongitude, firstLatitude] = first.value
  const [secondLongitude, secondLatitude] = second.value
  const longitudeDistance = (firstLongitude - secondLongitude) * Math.cos(((firstLatitude + secondLatitude) / 2) * Math.PI / 180)
  const latitudeDistance = firstLatitude - secondLatitude
  return Math.hypot(longitudeDistance, latitudeDistance) <= DENSE_NEIGHBOR_DISTANCE
}

function densePinNames(pins) {
  const visited = new Set()
  const denseNames = new Set()

  pins.forEach((pin, index) => {
    if (visited.has(index)) return
    const cluster = []
    const queue = [index]
    visited.add(index)

    while (queue.length) {
      const current = queue.shift()
      cluster.push(current)
      pins.forEach((candidate, candidateIndex) => {
        if (!visited.has(candidateIndex) && isNearby(pins[current], candidate)) {
          visited.add(candidateIndex)
          queue.push(candidateIndex)
        }
      })
    }

    if (cluster.length > 2) cluster.forEach(clusterIndex => denseNames.add(pins[clusterIndex].name))
  })

  return denseNames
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
  ring.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) })
  return [(minX + maxX) / 2, (minY + maxY) / 2]
}

const featureCenters = new Map(worldJson.features.map(feature => [feature.properties.name, featureCenter(feature)]))
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export { CONTINENT_COLORS }

export default function WorldFootprintMap({ countries = [], byContinent = [] }) {
  registerWorld()

  const continentByCountry = useMemo(() => new Map(
    byContinent.flatMap(item => item.countries.map(country => [country, item.continent]))
  ), [byContinent])

  const pins = useMemo(() => countries.map(([name, visits]) => {
    const english = toEnglishCountry(name)
    const coord = PIN_COORDS[english] || featureCenters.get(english)
    return coord ? { name, value: [...coord, visits], continent: continentByCountry.get(name) || '其他' } : null
  }).filter(Boolean), [countries, continentByCountry])

  // China remains in the footprint list but is intentionally omitted from the map.
  const mapPins = pins.filter(pin => pin.name !== '中国')
  const denseNames = densePinNames(mapPins)
  const leaderPins = mapPins.filter(pin => denseNames.has(pin.name))
  const directPins = mapPins
    .filter(pin => !denseNames.has(pin.name))
    .map(pin => ({ ...pin, label: { position: DIRECT_LABEL_POSITIONS[pin.name] || 'top' } }))
  const view = viewForPins(mapPins)

  const option = {
    animationDuration: 650,
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: CHART_COLORS.paper, borderColor: CHART_COLORS.grid,
      textStyle: { color: CHART_COLORS.ink, fontSize: 12 },
      formatter: param => param.data?.value?.length === 3
        ? `${escapeHtml(param.data.name)}<br/>到访 ${param.data.value[2]} 次`
        : '',
    },
    geo: {
      map: 'travel-world', roam: true, silent: false,
      center: view.center, zoom: view.zoom,
      scaleLimit: { min: 0.8, max: 5 },
      itemStyle: {
        areaColor: '#EEE7DA', borderColor: CHART_COLORS.paper, borderWidth: 0.7,
        decal: { symbol: 'circle', symbolSize: 1.6, color: '#C8BAA3', dashArrayX: [1, 5], dashArrayY: [1, 5] },
      },
      emphasis: { itemStyle: { areaColor: '#e4d2b5' }, label: { show: false } },
      select: { disabled: true },
    },
    series: [
      {
        type: 'scatter', coordinateSystem: 'geo', z: 5,
        symbolSize: 19,
        itemStyle: { color: CHART_COLORS.paper, borderWidth: 1.5, borderColor: params => CONTINENT_COLORS[params.data.continent] },
        tooltip: { show: false }, data: mapPins,
      },
      {
        type: 'scatter', coordinateSystem: 'geo', z: 6,
        symbolSize: 8,
        itemStyle: { color: params => CONTINENT_COLORS[params.data.continent], shadowBlur: 5, shadowColor: 'rgba(75, 54, 31, .25)' },
        data: mapPins,
      },
      {
        type: 'scatter', coordinateSystem: 'geo', z: 7, silent: true,
        symbolSize: 0,
        label: {
          show: true, formatter: '{b}', position: 'top', distance: 10,
          color: CHART_COLORS.ink, fontSize: 11, fontWeight: 600,
          textBorderColor: CHART_COLORS.paper, textBorderWidth: 4,
        },
        data: directPins,
      },
      {
        type: 'custom', coordinateSystem: 'geo', z: 8, silent: true,
        data: leaderPins.map(pin => pin.value),
        renderItem: (params, api) => {
          const pin = leaderPins[params.dataIndex]
          const point = api.coord([api.value(0), api.value(1)])
          const [dx, dy] = labelOffset(pin.name, params.dataIndex)
          const labelX = point[0] + dx
          const labelY = point[1] + dy
          const lineEndX = labelX + (dx < 0 ? 4 : -4)

          return {
            type: 'group',
            children: [
              {
                type: 'line',
                shape: { x1: point[0], y1: point[1], x2: lineEndX, y2: labelY },
                style: { stroke: CONTINENT_COLORS[pin.continent], lineWidth: 1, opacity: 0.68, fill: 'none' },
              },
              {
                type: 'text',
                style: {
                  text: pin.name, x: labelX, y: labelY,
                  align: dx < 0 ? 'right' : 'left', verticalAlign: 'middle',
                  fill: CHART_COLORS.ink, font: '600 11px PingFang SC, Microsoft YaHei, sans-serif',
                  stroke: CHART_COLORS.paper, lineWidth: 4, lineJoin: 'round',
                },
              },
            ],
          }
        },
      },
    ],
  }

  return <ReactECharts option={option} style={{ height: '100%', width: '100%' }} notMerge lazyUpdate />
}
