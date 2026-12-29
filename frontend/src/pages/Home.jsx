import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dataClient } from '../services/dataClient'
import { useViewMode } from '../context/viewMode'
import { CONTINENT_COLORS } from '../utils/chartPalette'
import WorldFootprintMap from '../components/stats/WorldFootprintMap'
import ContinentCards from '../components/stats/ContinentCards'
import CountryFootprintDrawer from '../components/stats/CountryFootprintDrawer'
import WishlistDrawer from '../components/stats/WishlistDrawer'
import RhythmHeatmap from '../components/stats/RhythmHeatmap'
import PassportStamps from '../components/stats/PassportStamps'
import HighlightTimeline from '../components/stats/HighlightTimeline'
import TripCard from '../components/TripCard'
import AtlasPosterModal from '../components/AtlasPosterModal'
import './Stats.css'
import './Home.css'

function formatYearMonth(iso) {
  if (!iso) return ''
  const [y, m] = iso.slice(0, 7).split('-')
  return `${y} 年 ${parseInt(m, 10)} 月`
}

export default function Home() {
  const navigate = useNavigate()
  const { isPrivate, isPublicView } = useViewMode()

  const [selectedYear, setSelectedYear] = useState('all')
  const [tripSort, setTripSort] = useState('featured')
  const [mapMode, setMapMode] = useState('pins')
  const [selectedCountry, setSelectedCountry] = useState(null)
  const [wishlistOpen, setWishlistOpen] = useState(false)
  const [posterOpen, setPosterOpen] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [allVisitedCountries, setAllVisitedCountries] = useState(null)

  const [state, setState] = useState({
    loading: true,
    error: null,
    profile: null,
    overview: null,
    destinations: null,
    highlights: null,
    rhythm: null,
    routes: null,
    wishlist: [],
    trips: [],
    availableYears: [],
  })

  useEffect(() => {
    let cancelled = false
    const yearParam = selectedYear === 'all' ? undefined : Number(selectedYear)
    const opts = { year: yearParam, publicOnly: isPublicView }

    Promise.all([
      dataClient.getProfilePublic(),
      dataClient.getOverview(opts),
      dataClient.getDestinations(opts),
      dataClient.getHighlights(opts),
      dataClient.getRhythm({ publicOnly: isPublicView }),
      dataClient.getRoutes(opts),
      dataClient.listTrips({ ...opts, status: isPublicView ? undefined : 'completed' }),
      dataClient.getWishlist({ publicOnly: isPublicView }).catch(() => []),
    ])
      .then(([profile, overview, destinations, highlights, rhythm, routes, trips, wishlist]) => {
        if (cancelled) return
        const years = overview?.available_years || []
        if (selectedYear !== 'all' && (years.length === 0 || !years.includes(Number(selectedYear)))) {
          setSelectedYear('all')
          return
        }
        setState({
          loading: false,
          error: null,
          profile,
          overview,
          destinations,
          highlights,
          rhythm,
          routes,
          wishlist: Array.isArray(wishlist) ? wishlist : [],
          trips: Array.isArray(trips) ? trips : [],
          availableYears: years,
        })
        if (selectedYear === 'all') {
          setAllVisitedCountries(new Set((destinations?.countries || []).map(([name]) => name)))
        }
      })
      .catch(err => {
        if (cancelled) return
        setState(prev => ({
          ...prev,
          loading: false,
          error: err?.message || '加载旅行档案失败',
        }))
      })

    return () => { cancelled = true }
  }, [selectedYear, isPublicView, retryKey])

  const handleSelectCountry = useCallback((country) => {
    setSelectedCountry(country)
  }, [])

  const selectedCountryDetail = useMemo(() => {
    if (!selectedCountry) return null
    return (state.destinations?.country_details || []).find(d => d.country === selectedCountry) || null
  }, [selectedCountry, state.destinations])

  const sortedTrips = useMemo(() => {
    const list = [...state.trips]
    if (tripSort === 'featured') {
      return list.sort((a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((b.evaluation_score || 0) - (a.evaluation_score || 0)) || b.start_date.localeCompare(a.start_date))
    }
    if (tripSort === 'score') {
      return list.sort((a, b) => ((b.evaluation_score || 0) - (a.evaluation_score || 0)) || b.start_date.localeCompare(a.start_date))
    }
    return list.sort((a, b) => b.start_date.localeCompare(a.start_date))
  }, [state.trips, tripSort])

  const { profile, overview, destinations, highlights, rhythm, routes, wishlist, availableYears } = state
  const totalKm = routes?.total_km ?? overview?.total_km ?? 0
  const kmText = totalKm >= 10000 ? `${(totalKm / 10000).toFixed(1)}w` : totalKm.toLocaleString()
  const earthLaps = routes?.earth_laps ?? overview?.earth_laps ?? 0
  const hasEstimatedKm = Boolean(routes?.has_estimated ?? overview?.has_estimated_km)
  const displayName = profile?.display_name || 'Soul'
  const bio = profile?.bio || '把每一次远行，排成一本可翻阅的纸面地图册'
  const homeCity = profile?.home_city || '北京'
  const initial = displayName.trim().slice(0, 1).toUpperCase() || 'S'
  const yearSpan = availableYears.length > 1
    ? `${availableYears[availableYears.length - 1]}–${availableYears[0]}`
    : (availableYears[0] ? `${availableYears[0]}` : '')
  const countryCountMap = useMemo(
    () => new Map(destinations?.countries || []),
    [destinations]
  )
  const visitedCountrySet = useMemo(
    () => new Set((destinations?.countries || []).map(([name]) => name)),
    [destinations]
  )
  const wishlistVisitedSet = allVisitedCountries || visitedCountrySet
  const mapWishlist = useMemo(
    () => (selectedYear === 'all' ? wishlist.filter(item => !visitedCountrySet.has(item.country)) : []),
    [selectedYear, wishlist, visitedCountrySet]
  )
  const refreshWishlist = useCallback(() => {
    dataClient.getWishlist({ publicOnly: isPublicView })
      .then(list => setState(prev => ({ ...prev, wishlist: Array.isArray(list) ? list : [] })))
      .catch(() => {})
  }, [isPublicView])

  if (state.loading) {
    return (
      <div className="home-page atlas-home">
        <div className="atlas-skeleton-hero" />
        <div className="atlas-kpi-grid">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="atlas-skeleton-kpi" />)}
        </div>
        <div className="atlas-skeleton-panel" />
      </div>
    )
  }

  if (state.error) {
    return (
      <div className="home-page atlas-home">
        <div className="atlas-paper atlas-error-card">
          <div className="atlas-eyebrow">TRAVEL ATLAS</div>
          <h2 className="atlas-sec-title">暂时无法读取旅行档案</h2>
          <p>{state.error}</p>
          <button
            type="button"
            className="atlas-btn-primary"
            onClick={() => {
              setState(prev => ({ ...prev, loading: true, error: null }))
              setRetryKey(k => k + 1)
            }}
          >
            重试加载
          </button>
        </div>
      </div>
    )
  }

  const isEmpty = !overview || overview.total_trips === 0
  const headline = isEmpty
    ? (selectedYear === 'all'
      ? '尚未开启旅行档案，等待第一次远方'
      : `${selectedYear} 年暂无公开行程记录`)
    : (selectedYear === 'all'
      ? <><span className="atlas-nowrap">从 <span className="hl">{formatYearMonth(overview.first_trip_date)}</span> 出发，</span><span className="atlas-nowrap">已走过 <span className="hl">{overview.total_trips}</span> 次远方</span></>
      : <><span className="atlas-nowrap"><span className="hl">{selectedYear}</span> 年，走过了 <span className="hl">{overview.total_trips}</span> 次远方 · </span><span className="atlas-nowrap">抵达 <span className="hl">{overview.total_countries}</span> 国</span></>)

  return (
    <div className="home-page atlas-home">
      {/* 个人名片 Hero */}
      <header className="atlas-hero">
        <div className="atlas-hero-top">
          <div className="atlas-eyebrow">
            SOUL’S TRAVEL &nbsp;/&nbsp; TRAVEL ATLAS &nbsp;·&nbsp; {isPublicView ? 'PUBLIC EDITION' : 'LOCAL WORKSPACE'}
          </div>
          {availableYears.length > 0 && (
            <div className="atlas-year-pills" role="tablist" aria-label="年份切换">
              <button
                type="button"
                role="tab"
                aria-selected={selectedYear === 'all'}
                className={selectedYear === 'all' ? 'active' : ''}
                onClick={() => { setSelectedYear('all'); setSelectedCountry(null) }}
              >
                全部
              </button>
              {availableYears.map(yr => (
                <button
                  type="button"
                  role="tab"
                  key={yr}
                  aria-selected={selectedYear === String(yr)}
                  className={selectedYear === String(yr) ? 'active' : ''}
                  onClick={() => { setSelectedYear(String(yr)); setSelectedCountry(null) }}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="atlas-hero-body">
          <div className="atlas-hero-intro">
            <div className="atlas-identity">
              <div className="atlas-avatar" aria-hidden="true">{initial}</div>
              <div className="atlas-id-meta">
                <strong>{displayName}</strong>
                <span>· 常驻{homeCity}</span>
                {yearSpan && <span className="atlas-span-badge atlas-num">{yearSpan}</span>}
              </div>
            </div>
            <h1 className="atlas-headline">{headline}</h1>
            <p className="atlas-bio">「{bio}」</p>
          </div>
          <div className="atlas-hero-actions">
            {!isEmpty && (
              <button type="button" className="atlas-btn-ghost" onClick={() => setPosterOpen(true)}>
                导出海报
              </button>
            )}
            {isPrivate && (
              <>
                <button type="button" className="atlas-btn-ghost" onClick={() => navigate('/trips?open=meta')}>
                  批量整理文案
                </button>
                <button type="button" className="atlas-btn-primary" onClick={() => navigate('/trips/new')}>
                  + 新建行程
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 核心成就数字条（6 项真实指标） */}
      <section className="atlas-kpi-grid" aria-label="核心旅行指标">
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">{overview?.total_trips ?? 0}</div>
          <div className="atlas-kpi-label">次远方</div>
        </div>
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">
            {overview?.total_countries ?? 0}
            <small>{overview?.world_coverage ?? 0}%</small>
          </div>
          <div className="atlas-kpi-label">有效游览国 · 解锁地球</div>
        </div>
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">{overview?.total_cities ?? 0}</div>
          <div className="atlas-kpi-label">座城市</div>
        </div>
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">
            {overview?.total_days ?? 0}
            <small>晚</small>
          </div>
          <div className="atlas-kpi-label">在途（含首尾 {overview?.total_days_inclusive ?? 0} 天）</div>
        </div>
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">{overview?.total_continents ?? 0}</div>
          <div className="atlas-kpi-label">大洲</div>
        </div>
        <div className="atlas-kpi-card">
          <div className="atlas-kpi-val atlas-num">
            {kmText}
            <small>km</small>
          </div>
          <div className="atlas-kpi-label">
            约绕地球 {earthLaps} 圈{hasEstimatedKm ? '（估算）' : ''}
          </div>
        </div>
      </section>

      {/* 世界足迹 + 交互世界地图 */}
      <section className="atlas-footprint-split" aria-label="世界足迹与交互世界地图">
        <div className="atlas-paper atlas-fp-panel">
          <div className="atlas-fp-head">
            <h2 className="atlas-sec-title">世界足迹 <span>FOOTPRINT</span></h2>
            <div className="atlas-fp-head-actions">
              {(isPrivate || wishlist.length > 0) && (
                <button
                  type="button"
                  className="atlas-wishlist-trigger"
                  onClick={() => setWishlistOpen(true)}
                >
                  想去清单{wishlist.length > 0 ? ` (${wishlist.length})` : ''}
                </button>
              )}
              <span className="atlas-fp-hint">点击国家看行程</span>
            </div>
          </div>

          <ContinentCards data={destinations?.by_continent || []} />

          <div className="atlas-fp-groups">
            {(destinations?.by_continent || []).map(item => (
              <div key={item.continent} className="atlas-fp-group">
                <div className="atlas-eyebrow">{item.continent} · {item.country_count}</div>
                <div className="atlas-chip-wrap">
                  {item.countries.map(name => {
                    const cnt = countryCountMap.get(name) || 1
                    const isSel = selectedCountry === name
                    return (
                      <button
                        type="button"
                        key={name}
                        className={`atlas-country-chip ${isSel ? 'selected' : ''}`}
                        onClick={() => handleSelectCountry(name)}
                      >
                        <i style={{ backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} />
                        <span>{name}</span>
                        {cnt > 1 && <span className="atlas-chip-cnt atlas-num">×{cnt}</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className="atlas-fp-note">
            已按统一口径排除纯中转、纯机场与返程城市；点击任意点位或国家标签打开足迹抽屉。
          </p>
        </div>

        <div className="atlas-paper atlas-map-panel">
          <div className="atlas-map-head">
            <h2 className="atlas-sec-title">世界地图 <span>WORLD MAP</span></h2>
            <div className="atlas-map-head-right">
              <div className="atlas-seg atlas-map-modes" role="tablist" aria-label="地图视图切换">
                {[
                  ['pins', '坐标点位'],
                  ['routes', '航线弧线'],
                  ['choropleth', '国家着色'],
                ].map(([key, label]) => (
                  <button
                    type="button"
                    role="tab"
                    key={key}
                    aria-selected={mapMode === key}
                    className={mapMode === key ? 'active' : ''}
                    onClick={() => setMapMode(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="world-map-legend">
                {(destinations?.by_continent || []).map(item => (
                  <span key={item.continent}>
                    <i style={{ backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} />
                    {item.continent} {item.country_count}
                  </span>
                ))}
                {mapWishlist.length > 0 && (
                  <span>
                    <i className="wishlist-legend-dot" />
                    待解锁 {mapWishlist.length}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="atlas-map-canvas">
            <WorldFootprintMap
              countries={destinations?.countries || []}
              byContinent={destinations?.by_continent || []}
              routes={routes}
              wishlist={mapWishlist}
              mapMode={mapMode}
              selectedCountry={selectedCountry}
              onSelectCountry={handleSelectCountry}
              onOpenWishlist={() => setWishlistOpen(true)}
            />
          </div>
          <div className="atlas-map-foot">
            <span>
              {mapMode === 'routes'
                ? `大圆航线从「${routes?.home_city || homeCity}」出发 · 累计约 ${totalKm.toLocaleString()} km`
                : mapMode === 'choropleth'
                  ? '着色深浅对应累计到访次数 · 点击国家查看足迹'
                  : '可滚轮缩放与拖拽探索 · 标签自动避让'}
            </span>
            <span>
              {mapMode === 'routes'
                ? '菱形原点标记常驻出发城 · 点击城市/国家查看足迹'
                : mapMode === 'choropleth'
                  ? '注：常驻国“中国”按规范不在地图着色'
                  : '注：常驻国“中国”按规范不在地图打点'}
            </span>
          </div>
        </div>
      </section>

      {/* 跨年旅行节律热力矩阵 */}
      <RhythmHeatmap data={rhythm} activeYear={selectedYear} />

      {/* 数字旅行护照印章墙 */}
      <PassportStamps
        countryDetails={destinations?.country_details || []}
        activeYear={selectedYear}
        selectedCountry={selectedCountry}
        onSelectCountry={handleSelectCountry}
      />

      {/* 可点击旅行之最 Bento */}
      <section className="atlas-block">
        <div className="atlas-block-head">
          <h2 className="atlas-sec-title">旅行之最 <span>HIGHLIGHTS</span></h2>
          <span className="atlas-block-desc">
            {isPublicView ? '公开态已隐藏“最贵 / 最省”，全卡可点击' : '私有态展示完整 6 项，全卡可点击'}
          </span>
        </div>
        <HighlightTimeline
          data={highlights}
          isPublicView={isPublicView}
          onSelectCountry={handleSelectCountry}
        />
      </section>

      {/* 精选旅程画廊 */}
      <section className="atlas-block">
        <div className="atlas-block-head gallery-head">
          <div>
            <h2 className="atlas-sec-title">精选旅程 <span>FEATURED JOURNEYS</span></h2>
            <p className="atlas-block-desc">
              {isPublicView ? '纯排版书脊卡片 · 公开态已隐藏单程金额' : '纯排版书脊卡片 · 私有态展示单程总花费'}
            </p>
          </div>
          <div className="atlas-gallery-controls">
            <div className="atlas-seg" role="tablist" aria-label="排序方式">
              {[
                ['featured', '精选置顶'],
                ['latest', '最近出发'],
                ['score', '最高评分'],
              ].map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  className={tripSort === key ? 'active' : ''}
                  onClick={() => setTripSort(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="atlas-btn-ghost" onClick={() => navigate('/trips')}>
              全部 {state.trips.length} →
            </button>
          </div>
        </div>

        <div className="trip-list">
          {sortedTrips.slice(0, 4).map((trip, i) => (
            <TripCard key={trip.id} trip={trip} index={i} />
          ))}
          {sortedTrips.length === 0 && (
            <div className="empty-state">
              {isPrivate ? '当前筛选下没有行程记录，点击右上角开始创建' : '该年份暂无公开行程'}
            </div>
          )}
        </div>
      </section>

      <CountryFootprintDrawer
        detail={selectedCountryDetail}
        isPrivate={isPrivate}
        onClose={() => setSelectedCountry(null)}
      />

      <WishlistDrawer
        open={wishlistOpen}
        items={wishlist}
        visitedCountries={wishlistVisitedSet}
        isYearFiltered={selectedYear !== 'all'}
        isPrivate={isPrivate}
        onClose={() => setWishlistOpen(false)}
        onChanged={refreshWishlist}
      />

      <AtlasPosterModal
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        profile={profile}
        overview={overview}
        destinations={destinations}
        routes={routes}
        rhythm={rhythm}
        trips={state.trips}
        selectedYear={selectedYear}
      />
    </div>
  )
}
