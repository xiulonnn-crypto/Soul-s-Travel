import assert from 'node:assert/strict'
import {
  aggregateOverview,
  aggregateDestinations,
  aggregateExpenses,
  aggregateHighlights,
  aggregateRhythm,
  aggregateRoutes,
  aggregateScores,
  haversineKm,
  listPublicTrips,
  getPublicTripById,
} from './atlasAggregates.js'

const SAMPLE = {
  profile: { display_name: 'Soul', bio: 'hi', home_city: '北京' },
  summary_expenses: {
    total_expense: 48000,
    avg_expense_per_trip: 16000,
    by_year: [
      { year: 2019, total: 13000, trip_count: 1 },
      { year: 2025, total: 35000, trip_count: 2 },
    ],
    by_category: [{ category: '住宿', total: 38000 }, { category: '交通', total: 10000 }],
  },
  trips: [
    {
      id: 1, title: 'Japan Spring', start_date: '2019-04-27', end_date: '2019-05-04',
      traveler_count: 2, status: 'completed', tags: ['人文'], is_featured: true, evaluation_score: 88,
      legs: [
        { city: '东京', country: '日本', continent: '亚洲', is_sightseeing: true },
        { city: '多哈', country: '卡塔尔', continent: '亚洲', is_sightseeing: false },
      ],
    },
    {
      id: 2, title: 'Japan Autumn', start_date: '2025-10-01', end_date: '2025-10-05',
      traveler_count: 2, status: 'completed', tags: ['都市'], evaluation_score: 91,
      legs: [
        { city: '大阪', country: '日本', continent: '亚洲', is_sightseeing: true },
        { city: '奈良', country: '日本', continent: '亚洲', is_sightseeing: true },
        { city: '首尔', country: '韩国', continent: '亚洲', is_sightseeing: true },
      ],
    },
    {
      id: 3, title: 'Kenya Safari', start_date: '2025-05-01', end_date: '2025-05-10',
      traveler_count: 2, status: 'completed', tags: ['自然'], evaluation_score: 92,
      legs: [
        { city: '马赛马拉', country: '肯尼亚', continent: '非洲', is_sightseeing: true },
      ],
    },
  ],
}

// Overview & transit filter
const ov = aggregateOverview(SAMPLE)
assert.equal(ov.total_trips, 3)
assert.equal(ov.total_countries, 3)
assert.equal(ov.total_cities, 5)
assert.equal(ov.total_days_inclusive, 23)
assert.deepEqual(ov.available_years, [2025, 2019])

// Year filter
const ov2025 = aggregateOverview(SAMPLE, 2025)
assert.equal(ov2025.total_trips, 2)
assert.equal(ov2025.total_expense, null) // Never leak/fabricate per-year expense in static mode

// Destinations exclude non-sightseeing transit leg
const dest = aggregateDestinations(SAMPLE)
assert.deepEqual(dest.countries.map(([c]) => c), ['日本', '韩国', '肯尼亚'])
assert.equal(dest.country_details[0].visit_count, 2)

// Expenses hide single-trip year (2019)
const exp = aggregateExpenses(SAMPLE)
assert.equal(exp.hidden_single_trip_years, 1)
assert.deepEqual(exp.by_year, [{ year: 2025, total: 35000, trip_count: 2 }])

// Highlights non-monetary
const hl = aggregateHighlights(SAMPLE)
assert.equal(hl.most_expensive, null)
assert.equal(hl.cheapest_per_day, null)
assert.equal(hl.most_cities.value, '3 城')
assert.equal(hl.most_visited_country.country, '日本')

// Rhythm cross-month golden case (2019-04-27 ~ 2019-05-04 -> 4 + 4)
const rh = aggregateRhythm(SAMPLE)
const map = new Map(rh.cells.map(c => [`${c.year}-${c.month}`, c]))
assert.equal(map.get('2019-4').days, 4)
assert.equal(map.get('2019-5').days, 4)
assert.equal(rh.total_days_inclusive, 23)

// Trip list search & zero expense
const list = listPublicTrips(SAMPLE, { search: '奈良' })
assert.equal(list.length, 1)
assert.equal(list[0].id, 2)
assert.equal('total_expense' in list[0], false)

// Phase 2: Haversine golden case (Beijing <-> Tokyo ~2,095 km one-way)
const bjTokyo = haversineKm(39.90, 116.40, 35.68, 139.69)
assert.ok(bjTokyo >= 2085 && bjTokyo <= 2105, `Expected ~2095 km, got ${bjTokyo}`)

// Phase 2: First visit date for Passport Stamps
assert.equal(dest.country_details[0].first_visit_date, '2019-04-27')
assert.equal(dest.country_details[0].first_visit_ym, '2019.04')

// Phase 2: Routes aggregation & ordered points on trip detail
const WITH_COORDS = {
  ...SAMPLE,
  profile: { ...SAMPLE.profile, home_coord: [116.4074, 39.9042] },
  trips: [
    {
      ...SAMPLE.trips[1],
      legs: [
        { city: '大阪', country: '日本', continent: '亚洲', is_sightseeing: true, lat: 34.6937, lng: 135.5023 },
        { city: '多哈', country: '卡塔尔', continent: '亚洲', is_sightseeing: false, lat: 25.2854, lng: 51.5310 },
        { city: '奈良', country: '日本', continent: '亚洲', is_sightseeing: true, lat: 34.6851, lng: 135.8048 },
        { city: '无坐标城', country: '未知', continent: '其他', is_sightseeing: true },
        { city: '首尔', country: '韩国', continent: '亚洲', is_sightseeing: true, lat: 37.5665, lng: 126.9780 },
      ],
    },
  ],
}
const rt = aggregateRoutes(WITH_COORDS)
assert.ok(rt.total_km > 3500 && rt.total_km < 5000, `Unexpected total_km: ${rt.total_km}`)
assert.equal(rt.segments.length, 4)
assert.equal(rt.city_points.length, 3)

const detail = getPublicTripById(WITH_COORDS, 2)
assert.deepEqual(detail.route.points.map(p => p.city), ['大阪', '奈良', '首尔'])
assert.equal(detail.historical_avg_score, 91)

const sc = aggregateScores(SAMPLE)
assert.equal(sc.rated_count, 3)
assert.equal(sc.historical_avg, 90.3)
assert.deepEqual(sc.by_trip, [])
assert.deepEqual(sc.by_year, [])

// Phase 3: overseas home_country & home_coord_estimated propagate cleanly
const OVERSEAS_HOME = {
  ...WITH_COORDS,
  profile: {
    display_name: 'Soul',
    bio: 'hi',
    home_city: '伦敦',
    home_country: '英国',
    home_coord: [-0.1276, 51.5072],
    home_coord_estimated: true,
  },
}
const rtOverseas = aggregateRoutes(OVERSEAS_HOME)
assert.equal(rtOverseas.home_country, '英国')
assert.equal(rtOverseas.has_estimated, true)

console.log('All atlasAggregates tests passed.')
