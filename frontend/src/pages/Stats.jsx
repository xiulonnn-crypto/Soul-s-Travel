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
  if (num >= 10000) return `¥${(num / 10000).toFixed(1)}w`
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
          <div className="atlas-eyebrow">INSIGHTS</div>
          <h2 className="atlas-sec-title">暂时无法加载统计洞察</h2>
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
        <div className="stats-hero-eyebrow">SOUL’S TRAVEL &nbsp;/&nbsp; INSIGHTS</div>
        <div className="stats-page-title-row">
          <div>
            <h1 className="page-title">统计<span className="hl">洞察</span></h1>
            <p className="page-sub">聚焦宏观消费结构、出行时间节律与同行偏好（世界足迹地图已移至主页）</p>
          </div>
          <span className={`stats-mode-badge ${isPublicView ? 'pub' : 'priv'}`}>
            {isPublicView ? '公开态：展示宏观汇总，隐藏单程金额' : '私有工作台：展示全部财务分析'}
          </span>
        </div>
      </header>

      <section className="stats-kpi-row" aria-label="宏观统计摘要">
        <div className="stats-num">
          <div className="n">{fmtWan(overview?.total_expense)}</div>
          <div className="l">已完成行程总花费（汇总）</div>
        </div>
        <div className="stats-num">
          <div className="n">{fmtWan(overview?.avg_expense_per_trip)}</div>
          <div className="l">次均花费（汇总）</div>
        </div>
        <div className="stats-num">
          <div className="n">{overview?.avg_score ?? '—'}</div>
          <div className="l">平均评价分（{overview?.rated_count ?? 0} 份）</div>
        </div>
        <div className="stats-num">
          <div className="n">{companyPct}</div>
          <div className="l">结伴/家庭出行占比（{withCompany}/{totalTrips}）</div>
        </div>
      </section>

      <Section title="宏观消费与时间" desc={isPublicView ? '公开态仅展示汇总数据及行程数 ≥ 2 的年份' : '年度汇总与类别占比'}>
        <div className="chart-row">
          <div className="chart-card">
            <h3 className="chart-card-title">年度汇总花费</h3>
            {expenses?.by_year?.length ? (
              <>
                <YearExpenseBar data={expenses.by_year} />
                {isPublicView && expenses.hidden_single_trip_years > 0 && (
                  <p className="stats-chart-note">
                    注：为防止反推单程金额，已合并隐藏 {expenses.hidden_single_trip_years} 个仅含 1 次公开行程的年份（仍计入总计与次均）。
                  </p>
                )}
              </>
            ) : (
              <div className="stats-empty">暂无可展示的年度汇总</div>
            )}
          </div>
          <div className="chart-card">
            <h3 className="chart-card-title">开销类别占比（汇总）</h3>
            {expenses?.by_category?.length ? (
              <CategoryPie data={expenses.by_category} />
            ) : (
              <div className="stats-empty">暂无开销类别数据</div>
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

      <Section title="目的地频次" desc="按有效游览段统计">
        <div className="chart-card">
          <h3 className="chart-card-title">国家访问排行 Top 8</h3>
          {destinations?.countries?.length ? (
            <DestinationRank data={destinations.countries} label="国家" />
          ) : (
            <div className="stats-empty">暂无目的地数据</div>
          )}
        </div>
      </Section>

      {isPrivate ? (
        <>
          <Section title="历年五维评分进化（仅本地私有）" desc="追踪行程节奏、住宿、交通、景点与性价比随时间的变化">
            <div className="chart-card">
              <ScoreEvolutionChart data={scores} />
            </div>
          </Section>
          <Section title="单程财务洞察（仅本地私有）" desc="展示预览与 Pages 公开模式自动隐藏且不导出">
            <div className="chart-row">
              <div className="chart-card">
                <h3 className="chart-card-title">各旅行花费对比</h3>
                {expenses?.by_trip?.length ? (
                  <TripExpenseBar data={expenses.by_trip} />
                ) : (
                  <div className="stats-empty">暂无单程花费数据</div>
                )}
              </div>
              <div className="chart-card">
                <h3 className="chart-card-title">人均日消费趋势</h3>
                {expenses?.per_day_trend?.length ? (
                  <PerDayTrend data={expenses.per_day_trend} />
                ) : (
                  <div className="stats-empty">暂无趋势数据</div>
                )}
              </div>
            </div>
            <div className="chart-card">
              <h3 className="chart-card-title">各国花费 Top（按主目的地归属）</h3>
              {expenses?.by_country?.length ? (
                <CountryExpenseBar data={expenses.by_country} />
              ) : (
                <div className="stats-empty">暂无国家花费数据</div>
              )}
            </div>
          </Section>
        </>
      ) : (
        <section className="atlas-paper stats-private-notice">
          <strong>🔒 单程金额对比、各国花费榜、评分进化与人均日趋势已隐藏</strong>
          <p>当前处于「展示预览 / Pages 公开页」模式，上述敏感明细图表不会渲染，也不会写入静态导出文件。</p>
        </section>
      )}
    </div>
  )
}
