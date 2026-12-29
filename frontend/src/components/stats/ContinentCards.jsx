import { CONTINENT_COLORS } from './WorldFootprintMap'

const ORDER = ['亚洲', '欧洲', '非洲', '北美洲', '南美洲', '大洋洲', '其他']

export default function ContinentCards({ data = [] }) {
  const entries = [...data].sort((a, b) => ORDER.indexOf(a.continent) - ORDER.indexOf(b.continent))
  const max = Math.max(1, ...entries.map(item => item.country_count))
  if (!entries.length) return <div className="stats-empty">尚无足迹，完成行程后这里会出现洲分布。</div>

  return (
    <div className="continent-distribution">
      <div className="footprint-kicker">洲际分布 <span>· DISTRIBUTION</span></div>
      {entries.map(item => (
        <div className="continent-row" key={item.continent} title={item.countries.join(' · ')}>
          <span className="continent-swatch" style={{ backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} />
          <span className="continent-name">{item.continent}</span>
          <span className="continent-track"><span style={{ width: `${item.country_count / max * 100}%`, backgroundColor: CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他'] }} /></span>
          <span className="continent-count">{item.country_count}</span>
        </div>
      ))}
    </div>
  )
}
