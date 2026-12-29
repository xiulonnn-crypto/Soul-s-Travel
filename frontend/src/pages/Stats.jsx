import { useEffect, useState } from 'react'
import { statsApi } from '../services/api'
import { CategoryPie, TripExpenseBar, PerDayTrend, DestinationRank, YearExpenseBar } from '../components/StatsChart'
import StatsHero from '../components/stats/StatsHero'
import OverviewCards from '../components/stats/OverviewCards'
import WorldFootprintMap, { CONTINENT_COLORS } from '../components/stats/WorldFootprintMap'
import ContinentCards from '../components/stats/ContinentCards'
import HighlightTimeline from '../components/stats/HighlightTimeline'
import MonthDistribution from '../components/stats/MonthDistribution'
import CompanionPie from '../components/stats/CompanionPie'
import CountryExpenseBar from '../components/stats/CountryExpenseBar'
import './Stats.css'

function Section({ title, desc, children }) {
  return (
    <section className="stats-section">
      <div className="stats-section-head">
        <h2 className="stats-section-title">{title}</h2>
        {desc && <span className="stats-section-desc">{desc}</span>}
      </div>
      {children}
    </section>
  )
}

function countryRows(countries) {
  const rows = []
  for (let cursor = 0; cursor < countries.length; cursor += 5) {
    const row = countries.slice(cursor, cursor + 5)
    if (row.length) rows.push(row)
  }
  return rows
}

export default function Stats() {
  const [overview, setOverview] = useState(null)
  const [destinations, setDestinations] = useState(null)
  const [expenses, setExpenses] = useState(null)
  const [highlights, setHighlights] = useState(null)
  const [timeline, setTimeline] = useState(null)

  useEffect(() => {
    statsApi.overview().then(setOverview).catch(() => {})
    statsApi.destinations().then(setDestinations).catch(() => {})
    statsApi.expenses().then(setExpenses).catch(() => {})
    statsApi.highlights().then(setHighlights).catch(() => {})
    statsApi.timeline().then(setTimeline).catch(() => {})
  }, [])

  return (
    <div className="stats-page">
      <StatsHero overview={overview} />

      <section className="footprint-section" aria-label="世界足迹与世界地图">
        <div className="footprint-panel">
          <div className="footprint-panel-head">
            <h2>世界足迹 <span>FOOTPRINT</span></h2>
            <span>已抵达 {overview?.total_countries ?? destinations?.countries?.length ?? 0} 国</span>
          </div>
          <div className="footprint-metrics">
            <div><strong>{overview?.total_countries ?? 0}</strong><span>国家 / COUNTRIES</span></div>
            <div><strong>{overview?.total_continents ?? 0}</strong><span>大洲 / CONTINENTS</span></div>
            <div><strong>{overview?.total_cities ?? 0}</strong><span>城市 / CITIES</span></div>
          </div>
          <ContinentCards data={destinations?.by_continent || []} />
          <div className="footprint-country-list" aria-label="到访国家列表">
            {(destinations?.by_continent || []).map(item => (
              <div className="footprint-country-group" key={item.continent}>
                <span className="country-group-title">{item.continent} · {item.country_count}</span>
                <div className="footprint-country-rows">
                  {countryRows(item.countries).map((countries, rowIndex) => (
                    <div className="footprint-country-row" key={rowIndex}>
                      {countries.map(name => (
                        <span className="country-chip" key={name}><i style={{ backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} />{name}</span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="footprint-note">每一个彩色坐标，都是已经写进旅程的地方。</p>
        </div>
        <div className="world-map-panel">
          <div className="world-map-head">
            <h2>世界地图 <span>WORLD MAP</span></h2>
            <div className="world-map-legend">
              {(destinations?.by_continent || []).map(item => (
                <span key={item.continent}><i style={{ backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} />{item.continent} {item.country_count}</span>
              ))}
            </div>
          </div>
          <div className="world-map-canvas">
            <WorldFootprintMap countries={destinations?.countries || []} byContinent={destinations?.by_continent || []} />
          </div>
          <p className="world-map-swipe-hint">左右滑动地图，查看其他大洲</p>
        </div>
      </section>

      <OverviewCards overview={overview} />

      <Section title="旅行之最" desc="那些写进记忆的片段">
        {highlights && <HighlightTimeline data={highlights} />}
      </Section>

      <Section title="时间画像" desc="什么时候爱出发">
        <div className="chart-row">
          {expenses && expenses.by_year && (
            <div className="chart-card">
              <h3 className="chart-card-title">年度开销</h3>
              <YearExpenseBar data={expenses.by_year} />
            </div>
          )}
          {timeline && (
            <div className="chart-card">
              <h3 className="chart-card-title">月份出行分布</h3>
              <MonthDistribution data={timeline.by_month} />
            </div>
          )}
        </div>
      </Section>

      <Section title="同行画像" desc="和谁一起去的">
        <div className="chart-row">
          {timeline && (
            <div className="chart-card">
              <h3 className="chart-card-title">独行 / 结伴 / 家庭</h3>
              <CompanionPie data={timeline.by_companion} />
            </div>
          )}
          {destinations && (
            <div className="chart-card">
              <h3 className="chart-card-title">国家访问 top</h3>
              <DestinationRank data={destinations.countries} label="国家" />
            </div>
          )}
        </div>
      </Section>

      <Section title="开销洞察" desc="钱花在了哪里">
        <div className="chart-row">
          {expenses && (
            <div className="chart-card">
              <h3 className="chart-card-title">开销类别占比</h3>
              <CategoryPie data={expenses.by_category} />
            </div>
          )}
          {expenses && expenses.by_country && (
            <div className="chart-card">
              <h3 className="chart-card-title">各国花费 top</h3>
              <CountryExpenseBar data={expenses.by_country} />
            </div>
          )}
        </div>
        <div className="chart-row">
          {expenses && (
            <div className="chart-card">
              <h3 className="chart-card-title">各旅行花费对比</h3>
              <TripExpenseBar data={expenses.by_trip} />
            </div>
          )}
          {expenses && (
            <div className="chart-card">
              <h3 className="chart-card-title">人均日消费趋势</h3>
              <PerDayTrend data={expenses.per_day_trend} />
            </div>
          )}
        </div>
      </Section>
    </div>
  )
}
