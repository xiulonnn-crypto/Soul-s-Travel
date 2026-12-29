import { useEffect, useState } from 'react'
import { dataClient } from '../services/dataClient'
import { useViewMode } from '../context/viewMode'
import { CategoryPie, TripExpenseBar, PerDayTrend, DestinationRank, YearExpenseBar } from '../components/StatsChart'
import MonthDistribution from '../components/stats/MonthDistribution'
import CompanionPie from '../components/stats/CompanionPie'
import CountryExpenseBar from '../components/stats/CountryExpenseBar'
import ScoreEvolutionChart from '../components/stats/ScoreEvolutionChart'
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

function fmtWan(num) {
  if (num == null || num === 0) return '—'
  if (num >= 10000) return `¥${(num / 10000).toFixed(1)} 万`
  return `¥${Math.round(num).toLocaleString()}`
}

export default function Stats() {
  const { isPrivate, isPublicView } = useViewMode()
  const [retryKey, setRetryKey] = useState(0)
  const [state, setState] = useState({
    loading: true,
    error: null,
    overview: null,
    destinations: null,
    expenses: null,
    timeline: null,
    scores: null,
  })

  useEffect(() => {
    let cancelled = false
    const opts = { publicOnly: isPublicView }
    Promise.all([
      dataClient.getOverview(opts),
      dataClient.getDestinations(opts),
      dataClient.getExpenses(opts),
      dataClient.getTimeline(opts),
      isPublicView ? Promise.resolve(null) : dataClient.getScores(opts),
    ])
      .then(([overview, destinations, expenses, timeline, scores]) => {
        if (cancelled) return
        setState({ loading: false, error: null, overview, destinations, expenses, timeline, scores })
      })
      .catch(err => {
        if (cancelled) return
        setState(prev => ({ ...prev, loading: false, error: err?.message || '加载统计数据失败' }))
      })
    return () => { cancelled = true }
  }, [isPublicView, retryKey])

  if (state.loading) {
    return (
      <div className="stats-page">
        <div className="stats-hero stats-hero-skeleton" />
        <div className="chart-row">
          <div className="chart-card" style={{ height: 260 }} />
          <div className="chart-card" style={{ height: 260 }} />
        </div>
      </div>
    )
  }

  if (state.error) {
    return (
      <div className="stats-page">
        <div className="atlas-paper atlas-error-card">
          <div className="atlas-eyebrow">SOUL’S TRAVEL</div>
          <h2 className="atlas-sec-title">暂时无法加载统计数据</h2>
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

  const { overview, destinations, expenses, timeline, scores } = state
  const totalTrips = overview?.total_trips || 0
  const companionList = timeline?.by_companion || []
  const withCompany = companionList
    .filter(c => c.type !== '独行')
    .reduce((sum, c) => sum + c.count, 0)
  const companyPct = totalTrips ? `${Math.round((withCompany / totalTrips) * 100)}%` : '—'

  return (
    <div className="stats-page">
      <header className="stats-page-header">
        <div className="stats-hero-eyebrow">SOUL’S TRAVEL &nbsp;/&nbsp; 统计洞察</div>
        <div className="stats-page-title-row">
          <div>
            <h1 className="page-title">统计<span className="hl">洞察</span></h1>
            <p className="page-sub">汇总查看花销结构、出行时间与同行习惯（世界地图请到主页查看）</p>
          </div>
          <span className={`stats-mode-badge ${isPublicView ? 'pub' : 'priv'}`}>
            {isPublicView ? '公开预览：仅展示汇总数据，隐藏单次花销' : '仅自己可见：含全部花销与评分分析'}
          </span>
        </div>
      </header>

      <section className="stats-kpi-row" aria-label="宏观统计摘要">
        <div className="stats-num">
          <div className="n">{fmtWan(overview?.total_expense)}</div>
          <div className="l">总花销</div>
        </div>
        <div className="stats-num">
          <div className="n">{fmtWan(overview?.avg_expense_per_trip)}</div>
          <div className="l">每次平均花销</div>
        </div>
        <div className="stats-num">
          <div className="n">{overview?.avg_score ?? '—'}</div>
          <div className="l">平均评分（{overview?.rated_count ?? 0} 份）</div>
        </div>
        <div className="stats-num">
          <div className="n">{companyPct}</div>
          <div className="l">结伴/家庭出行占比（{withCompany}/{totalTrips}）</div>
        </div>
      </section>

      <Section title="花销与出行时间" desc={isPublicView ? '仅展示总计及至少有 2 次行程的年份' : '按年份与类别汇总'}>
        <div className="chart-row">
          <div className="chart-card">
            <h3 className="chart-card-title">年度总花销</h3>
            {expenses?.by_year?.length ? (
              <>
                <YearExpenseBar data={expenses.by_year} />
                {isPublicView && expenses.hidden_single_trip_years > 0 && (
                  <p className="stats-chart-note">
                    已隐藏 {expenses.hidden_single_trip_years} 个只有 1 次公开行程的年份，避免推算出单次花销（这些费用仍计入总计与均值）。
                  </p>
                )}
              </>
            ) : (
              <div className="stats-empty">暂无可展示的年度数据</div>
            )}
          </div>
          <div className="chart-card">
            <h3 className="chart-card-title">花销分类占比</h3>
            {expenses?.by_category?.length ? (
              <CategoryPie data={expenses.by_category} />
            ) : (
              <div className="stats-empty">暂无花销分类数据</div>
            )}
          </div>
        </div>
        <div className="chart-row">
          <div className="chart-card">
            <h3 className="chart-card-title">月份出发分布</h3>
            {timeline?.by_month?.length ? (
              <MonthDistribution data={timeline.by_month} />
            ) : (
              <div className="stats-empty">暂无月份数据</div>
            )}
          </div>
          <div className="chart-card">
            <h3 className="chart-card-title">同行方式分布</h3>
            {companionList.length ? (
              <CompanionPie data={companionList} />
            ) : (
              <div className="stats-empty">暂无同行数据</div>
            )}
          </div>
        </div>
      </Section>

      <Section title="最常去的国家" desc="不含中转与返程城市">
        <div className="chart-card">
          <h3 className="chart-card-title">国家到访排行 Top 8</h3>
          {destinations?.countries?.length ? (
            <DestinationRank data={destinations.countries} label="国家" />
          ) : (
            <div className="stats-empty">暂无目的地数据</div>
          )}
        </div>
      </Section>

      {isPrivate ? (
        <>
          <Section title="历年评分变化（仅自己可见）" desc="查看节奏、住宿、交通、景点与性价比随时间的变化">
            <div className="chart-card">
              <ScoreEvolutionChart data={scores} />
            </div>
          </Section>
          <Section title="单次花销明细（仅自己可见）" desc="公开展示时会自动隐藏这些图表">
            <div className="chart-row">
              <div className="chart-card">
                <h3 className="chart-card-title">每次旅行花销对比</h3>
                {expenses?.by_trip?.length ? (
                  <TripExpenseBar data={expenses.by_trip} />
                ) : (
                  <div className="stats-empty">暂无花销数据</div>
                )}
              </div>
              <div className="chart-card">
                <h3 className="chart-card-title">人均每天花销趋势</h3>
                {expenses?.per_day_trend?.length ? (
                  <PerDayTrend data={expenses.per_day_trend} />
                ) : (
                  <div className="stats-empty">暂无趋势数据</div>
                )}
              </div>
            </div>
            <div className="chart-card">
              <h3 className="chart-card-title">各国花销排行（按主要目的地计算）</h3>
              {expenses?.by_country?.length ? (
                <CountryExpenseBar data={expenses.by_country} />
              ) : (
                <div className="stats-empty">暂无国家花销数据</div>
              )}
            </div>
          </Section>
        </>
      ) : (
        <section className="atlas-paper stats-private-notice">
          <strong>🔒 详细花销与评分变化已隐藏</strong>
          <p>公开模式下仅展示整体汇总，单次花销、各国排行、人均每天花费和历年评分变化都不会显示。</p>
        </section>
      )}
    </div>
  )
}
