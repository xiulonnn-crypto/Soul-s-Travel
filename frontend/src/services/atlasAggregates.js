// Pure JS aggregation helpers for static Pages mode (mirrors backend RULE-001 ~ RULE-007).
const TOTAL_WORLD_COUNTRIES = 195
const EARTH_RADIUS_KM = 6371
const EARTH_CIRCUMFERENCE_KM = 40075
const PENDING = '[待确认]'
const DAY_MS = 86400000

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = d => (d * Math.PI) / 180
  const p1 = toRad(lat1)
  const p2 = toRad(lat2)
  const dp = toRad(lat2 - lat1)
  const dl = toRad(lng2 - lng1)
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
  return EARTH_RADIUS_KM * c
}

function parseUtcDate(iso) {
  if (!iso || typeof iso !== 'string') return null
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return Date.UTC(y, m - 1, d)
}

function diffDays(startIso, endIso) {
  const s = parseUtcDate(startIso)
  const e = parseUtcDate(endIso)
  if (s == null || e == null || e < s) return 0
  return Math.round((e - s) / DAY_MS)
}

function companionType(count) {
  if (!count || count <= 1) return '独行'
  if (count === 2) return '结伴'
  return '家庭/多人'
}

function sightseeingLegs(trip) {
  return (trip.legs || []).filter(leg => leg.is_sightseeing !== false && leg.country && leg.country !== PENDING)
}

function tripCountries(trip) {
  const seen = []
  for (const leg of sightseeingLegs(trip)) {
    if (!seen.includes(leg.country)) seen.push(leg.country)
  }
  return seen
}

function tripDestinationLabel(trip) {
  if (trip.destination_label) return trip.destination_label
  const seen = []
  for (const leg of sightseeingLegs(trip)) {
    const label = leg.country === '中国' ? leg.city : leg.country
    if (label && label !== PENDING && !seen.includes(label)) seen.push(label)
  }
  return seen.join(' · ')
}

export function filterCompletedTrips(trips = [], year = null) {
  const y = year != null && year !== '' && year !== 'all' ? Number(year) : null
  return trips.filter(t => {
    if (t.status !== 'completed') return false
    if (y != null && Number(t.start_date?.slice(0, 4)) !== y) return false
    return true
  })
}

export function aggregateOverview(atlasData, year = null) {
  const allTrips = filterCompletedTrips(atlasData?.trips || [], null)
  const availableYears = [...new Set(allTrips.map(t => Number(t.start_date.slice(0, 4))))].sort((a, b) => b - a)
  const trips = filterCompletedTrips(atlasData?.trips || [], year)

  const countries = new Set()
  const cities = new Set()
  const continents = new Set()
  let totalDays = 0
  let totalDaysInclusive = 0
  const scores = []

  for (const t of trips) {
    const d = diffDays(t.start_date, t.end_date)
    totalDays += d
    totalDaysInclusive += d + 1
    const sc = t.evaluation_score ?? t.public_evaluation?.overall_score
    if (typeof sc === 'number') scores.push(sc)
    for (const leg of sightseeingLegs(t)) {
      countries.add(leg.country)
      if (leg.continent && leg.continent !== '其他') continents.add(leg.continent)
      if (leg.city && leg.city !== PENDING) cities.add(leg.city)
    }
  }

  const dates = trips.map(t => t.start_date).filter(Boolean).sort()
  const routes = aggregateRoutes(atlasData, year)
  const summaryExp = atlasData?.summary_expenses || {}
  const isAll = year == null || year === '' || year === 'all'
  const totalExpense = (isAll && allTrips.length >= 2) ? (summaryExp.total_expense ?? 0) : null
  const avgExpense = (isAll && allTrips.length >= 2) ? (summaryExp.avg_expense_per_trip ?? 0) : null

  return {
    year: isAll ? null : Number(year),
    available_years: availableYears,
    total_trips: trips.length,
    total_days: totalDays,
    total_days_inclusive: totalDaysInclusive,
    total_countries: countries.size,
    total_cities: cities.size,
    total_continents: continents.size,
    total_km: routes.total_km,
    earth_laps: routes.earth_laps,
    has_estimated_km: routes.has_estimated,
    total_expense: totalExpense,
    avg_expense_per_trip: avgExpense,
    avg_score: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
    rated_count: scores.length,
    first_trip_date: dates[0] || null,
    last_trip_date: dates[dates.length - 1] || null,
    world_coverage: Math.round((countries.size / TOTAL_WORLD_COUNTRIES) * 1000) / 10,
  }
}

export function aggregateDestinations(atlasData, year = null) {
  const trips = filterCompletedTrips(atlasData?.trips || [], year)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
  const countryCounts = new Map()
  const cityCounts = new Map()
  const contCountries = new Map()
  const contTrips = new Map()
  const countryCont = new Map()
  const countryCities = new Map()
  const countryTrips = new Map()
  const countryFirstVisit = new Map()

  for (const trip of trips) {
    const valid = sightseeingLegs(trip)
    const seenCountries = tripCountries(trip)
    const seenConts = new Set()
    const citiesByCountry = new Map()

    for (const leg of valid) {
      const cont = leg.continent || '其他'
      countryCont.set(leg.country, cont)
      if (leg.city && leg.city !== PENDING) {
        cityCounts.set(leg.city, (cityCounts.get(leg.city) || 0) + 1)
        if (!citiesByCountry.has(leg.country)) citiesByCountry.set(leg.country, [])
        const arr = citiesByCountry.get(leg.country)
        if (!arr.includes(leg.city)) arr.push(leg.city)
        if (!countryCities.has(leg.country)) countryCities.set(leg.country, [])
        const cArr = countryCities.get(leg.country)
        if (!cArr.includes(leg.city)) cArr.push(leg.city)
      }
    }

    for (const country of seenCountries) {
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1)
      const prevFirst = countryFirstVisit.get(country)
      if (trip.start_date && (!prevFirst || trip.start_date < prevFirst)) {
        countryFirstVisit.set(country, trip.start_date)
      }
      const cont = countryCont.get(country) || '其他'
      if (!contCountries.has(cont)) contCountries.set(cont, new Set())
      contCountries.get(cont).add(country)
      seenConts.add(cont)
      if (!countryTrips.has(country)) countryTrips.set(country, [])
      countryTrips.get(country).push({
        id: trip.id,
        title: trip.title,
        start_date: trip.start_date,
        end_date: trip.end_date,
        tagline: trip.tagline || '',
        cities: citiesByCountry.get(country) || [],
        evaluation_score: trip.evaluation_score ?? trip.public_evaluation?.overall_score ?? null,
      })
    }
    for (const cont of seenConts) contTrips.set(cont, (contTrips.get(cont) || 0) + 1)
  }

  const byContinent = [...contCountries.entries()]
    .map(([continent, set]) => ({
      continent,
      country_count: set.size,
      trip_count: contTrips.get(continent) || 0,
      countries: [...set].sort(),
    }))
    .sort((a, b) => b.country_count - a.country_count)

  const countries = [...countryCounts.entries()].sort((a, b) => b[1] - a[1])
  const cities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1])
  const countryDetails = countries.map(([country, visitCount]) => {
    const firstDate = countryFirstVisit.get(country) || null
    return {
      country,
      continent: countryCont.get(country) || '其他',
      visit_count: visitCount,
      first_visit_date: firstDate,
      first_visit_ym: firstDate ? firstDate.slice(0, 7).replace('-', '.') : null,
      cities: countryCities.get(country) || [],
      trips: countryTrips.get(country) || [],
    }
  })

  return { countries, cities, by_continent: byContinent, country_details: countryDetails }
}

export function aggregateExpenses(atlasData) {
  const s = atlasData?.summary_expenses || {}
  const rawYears = Array.isArray(s.by_year) ? s.by_year : []
  const safeYears = rawYears.filter(item => (item.trip_count ?? 0) >= 2)
  return {
    by_category: Array.isArray(s.by_category) ? s.by_category : [],
    by_year: safeYears,
    hidden_single_trip_years: rawYears.length - safeYears.length,
  }
}

export function aggregateHighlights(atlasData, year = null) {
  const trips = filterCompletedTrips(atlasData?.trips || [], year)
  const result = {
    earliest: null,
    longest: null,
    most_expensive: null,
    cheapest_per_day: null,
    highest_rated: null,
    lowest_rated: null,
    most_cities: null,
    most_visited_country: null,
  }
  if (!trips.length) return result

  const card = (trip, valueLabel, value) => ({
    trip_id: trip.id,
    title: trip.title,
    destination_label: tripDestinationLabel(trip),
    start_date: trip.start_date,
    value_label: valueLabel,
    value,
  })

  const earliest = [...trips].sort((a, b) => a.start_date.localeCompare(b.start_date))[0]
  result.earliest = card(earliest, '出发日期', earliest.start_date)

  const longest = [...trips].sort((a, b) => diffDays(b.start_date, b.end_date) - diffDays(a.start_date, a.end_date))[0]
  result.longest = card(longest, '晚', `${diffDays(longest.start_date, longest.end_date)} 晚`)

  const cityCountOf = t => new Set(sightseeingLegs(t).map(l => l.city).filter(c => c && c !== PENDING)).size
  const mostCities = [...trips].sort((a, b) => cityCountOf(b) - cityCountOf(a))[0]
  if (cityCountOf(mostCities) > 0) {
    result.most_cities = card(mostCities, '城市数', `${cityCountOf(mostCities)} 城`)
  }

  const cMap = new Map()
  for (const t of trips) {
    for (const c of tripCountries(t)) cMap.set(c, (cMap.get(c) || 0) + 1)
  }
  if (cMap.size) {
    const [topCountry, topVisits] = [...cMap.entries()].sort((a, b) => b[1] - a[1])[0]
    const isSingleYear = year != null && year !== '' && year !== 'all'
    result.most_visited_country = {
      trip_id: null,
      country: topCountry,
      title: topVisits > 1 ? '重访是真爱' : (isSingleYear ? '年度到访国' : '到访国家'),
      destination_label: '点击查看该国足迹抽屉',
      start_date: null,
      value_label: '到访次数',
      value: `${topCountry} · ${topVisits}次`,
    }
  }

  const rated = trips
    .map(t => ({ trip: t, score: t.evaluation_score ?? t.public_evaluation?.overall_score }))
    .filter(x => typeof x.score === 'number')
  if (rated.length) {
    const highest = [...rated].sort((a, b) => b.score - a.score)[0]
    const lowest = [...rated].sort((a, b) => a.score - b.score)[0]
    result.highest_rated = card(highest.trip, '评分', `${highest.score} 分`)
    if (lowest.trip.id !== highest.trip.id) {
      result.lowest_rated = card(lowest.trip, '评分', `${lowest.score} 分`)
    }
  }
  return result
}

export function aggregateTimeline(atlasData, year = null) {
  const trips = filterCompletedTrips(atlasData?.trips || [], year)
  const byMonth = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, trip_count: 0 }))
  const companion = new Map()
  for (const t of trips) {
    const m = Number(t.start_date.slice(5, 7))
    if (m >= 1 && m <= 12) byMonth[m - 1].trip_count += 1
    const cType = companionType(t.traveler_count)
    companion.set(cType, (companion.get(cType) || 0) + 1)
  }
  return {
    by_month: byMonth,
    by_companion: ['独行', '结伴', '家庭/多人'].map(type => ({ type, count: companion.get(type) || 0 })),
  }
}

export function aggregateRhythm(atlasData) {
  const trips = filterCompletedTrips(atlasData?.trips || [], null)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
  if (!trips.length) {
    return { years: [], min_year: null, max_year: null, cells: [], total_days_inclusive: 0 }
  }
  const cellDays = new Map()
  const cellTrips = new Map()
  let totalDaysInclusive = 0

  for (const trip of trips) {
    const s = parseUtcDate(trip.start_date)
    const e = parseUtcDate(trip.end_date)
    if (s == null || e == null || e < s) continue
    const perMonth = new Map()
    for (let cur = s; cur <= e; cur += DAY_MS) {
      const dt = new Date(cur)
      const key = `${dt.getUTCFullYear()}-${dt.getUTCMonth() + 1}`
      cellDays.set(key, (cellDays.get(key) || 0) + 1)
      perMonth.set(key, (perMonth.get(key) || 0) + 1)
      totalDaysInclusive += 1
    }
    const destLabel = tripDestinationLabel(trip)
    for (const [key, daysInMonth] of perMonth.entries()) {
      if (!cellTrips.has(key)) cellTrips.set(key, [])
      cellTrips.get(key).push({
        id: trip.id,
        title: trip.title,
        destination_label: destLabel,
        days_in_month: daysInMonth,
        start_date: trip.start_date,
        end_date: trip.end_date,
      })
    }
  }

  if (!cellDays.size) {
    return { years: [], min_year: null, max_year: null, cells: [], total_days_inclusive: 0 }
  }
  const allYears = [...cellDays.keys()].map(k => Number(k.split('-')[0]))
  const minYear = Math.min(...allYears)
  const maxYear = Math.max(...allYears)
  const years = []
  for (let y = maxYear; y >= minYear; y -= 1) years.push(y)

  const cells = [...cellDays.entries()]
    .map(([key, days]) => {
      const [y, m] = key.split('-').map(Number)
      return { year: y, month: m, days, trips: cellTrips.get(key) || [] }
    })
    .sort((a, b) => a.year - b.year || a.month - b.month)

  return { years, min_year: minYear, max_year: maxYear, cells, total_days_inclusive: totalDaysInclusive }
}

export function listPublicTrips(atlasData, { year = null, search = '' } = {}) {
  const q = (search || '').trim().toLowerCase()
  return filterCompletedTrips(atlasData?.trips || [], year)
    .filter(t => {
      if (!q) return true
      const hay = [
        t.title, t.tagline, tripDestinationLabel(t),
        ...(t.tags || []),
        ...sightseeingLegs(t).flatMap(l => [l.city, l.country]),
      ].filter(Boolean).join(' ').toLowerCase()
      return hay.includes(q)
    })
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
    .map(t => {
      const legs = sightseeingLegs(t)
      const d = diffDays(t.start_date, t.end_date)
      return {
        id: t.id,
        title: t.title,
        start_date: t.start_date,
        end_date: t.end_date,
        traveler_count: t.traveler_count,
        status: t.status,
        tagline: t.tagline || '',
        tags: t.tags || [],
        is_featured: Boolean(t.is_featured),
        is_public: true,
        destination_label: tripDestinationLabel(t),
        leg_count: (t.legs || []).length,
        valid_countries: tripCountries(t),
        valid_cities: [...new Set(legs.map(l => l.city).filter(c => c && c !== PENDING))],
        valid_continents: [...new Set(legs.map(l => l.continent).filter(c => c && c !== '其他'))],
        days_diff: d,
        days_inclusive: d + 1,
        evaluation_score: t.evaluation_score ?? t.public_evaluation?.overall_score ?? null,
      }
    })
}

export function aggregateRoutes(atlasData, year = null) {
  const isAll = year == null || year === '' || year === 'all'
  const trips = filterCompletedTrips(atlasData?.trips || [], year)
  const homeCity = atlasData?.profile?.home_city || '北京'
  const homeCountry = atlasData?.profile?.home_country || '中国'
  const homeCoordEstimated = Boolean(atlasData?.profile?.home_coord_estimated)
  const rawHome = atlasData?.profile?.home_coord
  const homeCoord = Array.isArray(rawHome) && rawHome.length === 2 ? rawHome : [116.4074, 39.9042]
  const homeNode = { city: homeCity, country: homeCountry, lat: homeCoord[1], lng: homeCoord[0], estimated: homeCoordEstimated }

  let totalKm = 0
  let hasEstimated = homeCoordEstimated
  const segMap = new Map()
  const cityMap = new Map()

  for (const trip of trips) {
    const stops = []
    for (const leg of sightseeingLegs(trip)) {
      if (typeof leg.lat !== 'number' || typeof leg.lng !== 'number') continue
      if (leg.coord_estimated) hasEstimated = true
      const city = leg.city && leg.city !== PENDING ? leg.city : leg.country
      const prev = stops[stops.length - 1]
      if (prev && prev.city === city && prev.country === leg.country) continue
      stops.push({
        city,
        country: leg.country,
        continent: leg.continent || '其他',
        lat: leg.lat,
        lng: leg.lng,
        estimated: Boolean(leg.coord_estimated),
      })
    }
    if (!stops.length) continue
    for (const st of stops) {
      const ck = `${st.city}|${st.country}`
      if (!cityMap.has(ck)) cityMap.set(ck, { ...st, visits: 0 })
      cityMap.get(ck).visits += 1
    }
    const chain = [homeNode, ...stops, homeNode]
    let tripKm = 0
    for (let i = 0; i < chain.length - 1; i += 1) {
      const a = chain[i]
      const b = chain[i + 1]
      if (a.city === b.city && a.country === b.country) continue
      const d = haversineKm(a.lat, a.lng, b.lat, b.lng)
      if (d < 1) continue
      tripKm += d
      const ka = `${a.city}|${a.country}`
      const kb = `${b.city}|${b.country}`
      const pairKey = ka <= kb ? `${ka}__${kb}` : `${kb}__${ka}`
      if (!segMap.has(pairKey)) {
        segMap.set(pairKey, {
          from_city: a.city,
          to_city: b.city,
          from_country: a.country,
          to_country: b.country,
          from_coord: [a.lng, a.lat],
          to_coord: [b.lng, b.lat],
          km: Math.round(d),
          is_international: Boolean(a.country && b.country && a.country !== b.country),
          estimated: Boolean(a.estimated || b.estimated),
          count: 0,
          trip_ids: [],
        })
      }
      const entry = segMap.get(pairKey)
      entry.count += 1
      if (!entry.trip_ids.includes(trip.id)) entry.trip_ids.push(trip.id)
    }
    totalKm += Math.round(tripKm)
  }

  return {
    year: isAll ? null : Number(year),
    home_city: homeCity,
    home_country: homeCountry,
    home_coord: homeCoord,
    total_km: totalKm,
    earth_laps: Math.round((totalKm / EARTH_CIRCUMFERENCE_KM) * 10) / 10,
    has_estimated: hasEstimated,
    trip_count: trips.length,
    segments: [...segMap.values()].sort((a, b) => b.count - a.count || b.km - a.km),
    city_points: [...cityMap.values()].sort((a, b) => b.visits - a.visits),
  }
}

export function aggregateScores(atlasData) {
  const allTrips = filterCompletedTrips(atlasData?.trips || [], null)
  const rated = allTrips
    .map(t => t.evaluation_score ?? t.public_evaluation?.overall_score)
    .filter(s => typeof s === 'number')
  return {
    historical_avg: rated.length ? Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10 : null,
    rated_count: rated.length,
    by_trip: [],
    by_year: [],
  }
}

export function getPublicTripById(atlasData, id) {
  const numId = Number(id)
  const allTrips = filterCompletedTrips(atlasData?.trips || [], null)
  const trip = allTrips.find(t => Number(t.id) === numId)
  if (!trip) return null
  const scores = aggregateScores(atlasData)
  const route = aggregateRoutes({ ...atlasData, trips: [trip] }, null)
  const orderedPoints = []
  for (const leg of sightseeingLegs(trip)) {
    if (typeof leg.lat !== 'number' || typeof leg.lng !== 'number') continue
    const city = leg.city && leg.city !== PENDING ? leg.city : leg.country
    const prev = orderedPoints[orderedPoints.length - 1]
    if (prev && prev.city === city && prev.country === leg.country) continue
    orderedPoints.push({
      city,
      country: leg.country,
      lat: leg.lat,
      lng: leg.lng,
      estimated: Boolean(leg.coord_estimated),
      is_home: false,
    })
  }
  return {
    ...trip,
    destination_label: tripDestinationLabel(trip),
    evaluation_score: trip.evaluation_score ?? trip.public_evaluation?.overall_score ?? null,
    historical_avg_score: scores.historical_avg,
    route: orderedPoints.length ? { ...route, points: orderedPoints } : null,
  }
}
