import { useMemo } from 'react'
import { CONTINENT_COLORS } from '../../utils/chartPalette'
import './PassportStamps.css'

const CONTINENT_CODE = {
  亚洲: 'ASIA',
  欧洲: 'EUROPE',
  非洲: 'AFRICA',
  北美洲: 'N. AM.',
  南美洲: 'S. AM.',
  大洋洲: 'OCEANIA',
  其他: 'WORLD',
}

function stampTilt(index) {
  const angles = [-3.2, 2.1, -1.5, 3.0, -2.4, 1.4, -0.9, 2.6]
  return angles[index % angles.length]
}

export default function PassportStamps({
  countryDetails = [],
  activeYear = 'all',
  selectedCountry = null,
  onSelectCountry,
}) {
  const stamps = useMemo(() => {
    const list = [...countryDetails]
    list.sort((a, b) => {
      const da = a.first_visit_date || '9999-12-31'
      const db = b.first_visit_date || '9999-12-31'
      if (da !== db) return da.localeCompare(db)
      return a.country.localeCompare(b.country, 'zh-CN')
    })
    return list
  }, [countryDetails])

  if (!stamps.length) {
    return (
      <section className="atlas-paper passport-card" aria-label="数字旅行护照">
        <div className="passport-head">
          <h2 className="atlas-sec-title">数字护照 <span>PASSPORT STAMPS</span></h2>
        </div>
        <div className="stats-empty">当前筛选下暂无国家印章</div>
      </section>
    )
  }

  const isSingleYear = activeYear !== 'all'

  return (
    <section className="atlas-paper passport-card" aria-label="数字旅行护照印章墙">
      <div className="passport-head">
        <div>
          <h2 className="atlas-sec-title">
            数字护照 <span>PASSPORT STAMPS</span>
          </h2>
          <p className="passport-sub">
            {isSingleYear
              ? `${activeYear} 年加盖 ${stamps.length} 枚国家印章 · 按首访顺序排列，点击查看该国足迹`
              : `累计解锁 ${stamps.length} 枚国家印章 · 按首次有效到访时间升序排列，点击直达国家抽屉`}
          </p>
        </div>
        <span className="passport-count atlas-num">NO. 01 — {String(stamps.length).padStart(2, '0')}</span>
      </div>

      <div className="passport-grid">
        {stamps.map((item, idx) => {
          const color = CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他']
          const isCircle = idx % 3 === 1
          const isSelected = selectedCountry === item.country
          const ym = item.first_visit_ym || (item.first_visit_date ? item.first_visit_date.slice(0, 7).replace('-', '.') : '—')
          const label = `${item.country}，${item.continent}，首访 ${ym}，累计 ${item.visit_count} 次，点击查看足迹`
          return (
            <button
              type="button"
              key={item.country}
              className={`passport-stamp ${isCircle ? 'is-circle' : 'is-rect'} ${isSelected ? 'selected' : ''}`}
              style={{
                '--stamp-color': color,
                '--stamp-tilt': `${stampTilt(idx)}deg`,
              }}
              aria-label={label}
              aria-pressed={isSelected}
              onClick={() => onSelectCountry?.(item.country)}
            >
              <span className="stamp-code">{CONTINENT_CODE[item.continent] || 'WORLD'}</span>
              <span className="stamp-country">{item.country}</span>
              <span className="stamp-date atlas-num">{ym}</span>
              {item.visit_count > 1 && (
                <span className="stamp-visits atlas-num">×{item.visit_count}</span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
