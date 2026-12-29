import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Input, Segmented, Select } from 'antd'
import { PlusOutlined, SearchOutlined, UserOutlined, EditOutlined } from '@ant-design/icons'
import { dataClient } from '../services/dataClient'
import { useViewMode } from '../context/viewMode'
import TripCard from '../components/TripCard'
import TimelineNode from '../components/TimelineNode'
import ProfileDrawer from '../components/ProfileDrawer'
import BatchMetaDrawer from '../components/BatchMetaDrawer'
import './TripList.css'
import './Timeline.css'

export default function TripList() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { isPrivate, isPublicView } = useViewMode()

  const [allTrips, setAllTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [view, setView] = useState('cards')
  const [status, setStatus] = useState('')
  const [year, setYear] = useState('all')
  const [continent, setContinent] = useState('all')
  const [country, setCountry] = useState('all')
  const [tag, setTag] = useState('all')
  const [scoreRange, setScoreRange] = useState('all')
  const [search, setSearch] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [metaOpen, setMetaOpen] = useState(() => searchParams.get('open') === 'meta')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadTrips = useCallback(() => {
    setRefreshKey(k => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    dataClient.listTrips({ publicOnly: isPublicView })
      .then(data => {
        if (cancelled) return
        setAllTrips(Array.isArray(data) ? data : [])
        setError(null)
        setLoading(false)
      })
      .catch(err => {
        if (cancelled) return
        setError(err?.message || '加载旅程档案失败')
        setLoading(false)
      })
    return () => { cancelled = true }
  }, [isPublicView, refreshKey])

  const options = useMemo(() => {
    const years = new Set()
    const continents = new Set()
    const countries = new Set()
    const tags = new Set()
    for (const t of allTrips) {
      if (t.start_date) years.add(t.start_date.slice(0, 4))
      for (const c of (t.valid_continents || [])) continents.add(c)
      for (const c of (t.valid_countries || [])) countries.add(c)
      for (const tg of (t.tags || [])) tags.add(tg)
    }
    return {
      years: [...years].sort((a, b) => b.localeCompare(a)),
      continents: [...continents].sort(),
      countries: [...countries].sort(),
      tags: [...tags].sort(),
    }
  }, [allTrips])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allTrips.filter(t => {
      if (isPrivate && status && t.status !== status) return false
      if (year !== 'all' && t.start_date?.slice(0, 4) !== year) return false
      if (continent !== 'all' && !(t.valid_continents || []).includes(continent)) return false
      if (country !== 'all' && !(t.valid_countries || []).includes(country)) return false
      if (tag !== 'all' && !(t.tags || []).includes(tag)) return false
      if (scoreRange !== 'all') {
        const sc = t.evaluation_score
        if (sc == null) return false
        if (scoreRange === '90+' && sc < 90) return false
        if (scoreRange === '80-89' && (sc < 80 || sc >= 90)) return false
        if (scoreRange === '<80' && sc >= 80) return false
      }
      if (q) {
        const hay = [
          t.title, t.destination_label, t.tagline,
          ...(t.tags || []),
          ...(t.valid_cities || []),
          ...(t.valid_countries || []),
        ].filter(Boolean).join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allTrips, isPrivate, status, year, continent, country, tag, scoreRange, search])

  const groupedByYear = useMemo(() => {
    const map = new Map()
    for (const t of filtered) {
      const y = t.start_date?.slice(0, 4) || '未知'
      if (!map.has(y)) map.set(y, [])
      map.get(y).push(t)
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  const closeMeta = () => {
    setMetaOpen(false)
    if (searchParams.get('open') === 'meta') {
      const next = new URLSearchParams(searchParams)
      next.delete('open')
      setSearchParams(next, { replace: true })
    }
  }

  return (
    <div className="triplist-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">旅程<span className="hl">档案</span></h1>
          <p className="page-sub">
            共 {filtered.length} 次旅行 · 可切换卡片或时间线查看
          </p>
        </div>
        {isPrivate && (
          <div className="triplist-actions">
            <Button shape="round" icon={<UserOutlined />} onClick={() => setProfileOpen(true)}>名片与背景</Button>
            <Button shape="round" icon={<EditOutlined />} onClick={() => setMetaOpen(true)}>整理简介与标签</Button>
            <Button type="primary" shape="round" icon={<PlusOutlined />} onClick={() => navigate('/trips/new')}>
              新建行程
            </Button>
          </div>
        )}
      </div>

      {isPrivate && (
        <>
          <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
          <BatchMetaDrawer open={metaOpen} trips={allTrips} onClose={closeMeta} onSaved={loadTrips} />
        </>
      )}

      <div className="filter-bar triplist-filter-bar">
        <div className="filter-group">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { label: '卡片', value: 'cards' },
              { label: '时间线', value: 'timeline' },
            ]}
          />
          {isPrivate && (
            <Segmented
              value={status || '全部'}
              onChange={v => setStatus(v === '全部' ? '' : v)}
              options={[
                { label: '全部', value: '全部' },
                { label: '已完成', value: 'completed' },
                { label: '计划中', value: 'planned' },
              ]}
            />
          )}
        </div>
        <Input
          prefix={<SearchOutlined />}
          placeholder="搜索国家、城市或标签..."
          className="filter-search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          allowClear
        />
      </div>

      <div className="filter-chips-row">
        <Select
          size="small"
          value={year}
          onChange={setYear}
          style={{ width: 100 }}
          options={[{ label: '全部年份', value: 'all' }, ...options.years.map(y => ({ label: y, value: y }))]}
        />
        <Select
          size="small"
          value={continent}
          onChange={setContinent}
          style={{ width: 108 }}
          options={[{ label: '全部大洲', value: 'all' }, ...options.continents.map(c => ({ label: c, value: c }))]}
        />
        <Select
          size="small"
          value={country}
          onChange={setCountry}
          showSearch
          style={{ width: 120 }}
          options={[{ label: '全部国家', value: 'all' }, ...options.countries.map(c => ({ label: c, value: c }))]}
        />
        <Select
          size="small"
          value={tag}
          onChange={setTag}
          style={{ width: 112 }}
          options={[{ label: '全部标签', value: 'all' }, ...options.tags.map(t => ({ label: t, value: t }))]}
        />
        <Select
          size="small"
          value={scoreRange}
          onChange={setScoreRange}
          style={{ width: 112 }}
          options={[
            { label: '全部评分', value: 'all' },
            { label: '90 分及以上', value: '90+' },
            { label: '80–89 分', value: '80-89' },
            { label: '80 分以下', value: '<80' },
          ]}
        />
      </div>

      {loading ? (
        <div className="empty-state">加载旅程档案中...</div>
      ) : error ? (
        <div className="atlas-paper atlas-error-card">
          <div className="atlas-eyebrow">SOUL’S TRAVEL</div>
          <h2 className="atlas-sec-title">暂时无法加载旅程档案</h2>
          <p>{error}</p>
          <button
            type="button"
            className="atlas-btn-primary"
            onClick={() => {
              setLoading(true)
              setError(null)
              loadTrips()
            }}
          >
            重试加载
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">没有符合条件的行程，试试放宽筛选或更换关键词</div>
      ) : view === 'cards' ? (
        <div className="trip-list">
          {filtered.map((trip, i) => (
            <TripCard key={trip.id} trip={trip} index={i} />
          ))}
        </div>
      ) : (
        <div className="archive-timeline">
          {groupedByYear.map(([yr, items]) => (
            <div key={yr}>
              <div className="tl-year">{yr} <span className="yr-badge">{items.length}次</span></div>
              <div className="tl-track">
                {items.map(trip => <TimelineNode key={trip.id} trip={trip} />)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
