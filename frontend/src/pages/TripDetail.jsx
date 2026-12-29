import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Button, Tag, message, Tabs, Modal } from 'antd'
import { EditOutlined, ShareAltOutlined, DeleteOutlined, ExclamationCircleOutlined, ArrowLeftOutlined } from '@ant-design/icons'
import { tripApi } from '../services/api'
import { dataClient } from '../services/dataClient'
import { useViewMode } from '../context/viewMode'
import ExpenseTable from '../components/ExpenseTable'
import TripEvaluation from '../components/TripEvaluation'
import MiniRouteMap from '../components/MiniRouteMap'
import { CHART_COLORS, EXPENSE_COLORS } from '../utils/chartPalette'
import './TripDetail.css'

const CAT_ICONS = { '交通': '✈️', '住宿': '🏨', '餐饮': '🍽', '门票': '🎟', '购物': '🛍', '其他': '💳' }

function DayBlock({ day }) {
  return (
    <div className="day-block">
      <div className="day-anchor">📅 Day {day.day_number} · {day.date}</div>
      {day.highlights && (
        <div className="day-highlight-callout">
          <span className="day-highlight-kicker">高光</span>
          <span>{day.highlights}</span>
        </div>
      )}
      <div className="day-items-list">
        {(day.transport || []).map((t, i) => (
          <div key={`t${i}`} className="day-item">
            <div className="item-icon transport">✈️</div>
            <div className="item-text"><div className="item-name">{t}</div></div>
          </div>
        ))}
        {(day.activities || []).map((a, i) => (
          <div key={`a${i}`} className="day-item">
            <div className="item-icon spot">🏛</div>
            <div className="item-text"><div className="item-name">{a}</div></div>
          </div>
        ))}
        {day.accommodation && (
          <div className="day-item">
            <div className="item-icon hotel">🏨</div>
            <div className="item-text"><div className="item-name">{day.accommodation}</div></div>
          </div>
        )}
      </div>
    </div>
  )
}

function ExpenseDetail({ expenses = [], travelerCount = 1 }) {
  const sorted = [...expenses].sort((a, b) => a.date.localeCompare(b.date))
  const CURR_SYMBOL = { CNY: '¥', USD: '$', EUR: '€', JPY: '¥', KRW: '₩', HKD: 'HK$', SGD: 'S$', THB: '฿' }
  return (
    <div className="expense-detail-tab">
      <div className="expense-items-list">
        {sorted.map((e) => (
          <div key={e.id} className="expense-detail-item">
            <div className="edi-icon" style={{ background: (EXPENSE_COLORS[e.category] || CHART_COLORS.neutral) + '18' }}>
              <span>{CAT_ICONS[e.category] || '💳'}</span>
            </div>
            <div className="edi-info">
              <div className="edi-desc">{e.description || e.category}</div>
              <div className="edi-date">{e.date}</div>
            </div>
            <div className="edi-cat" style={{ color: EXPENSE_COLORS[e.category] || CHART_COLORS.neutral }}>{e.category}</div>
            <div className="edi-amount">{CURR_SYMBOL[e.currency] || e.currency || '¥'}{e.amount.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <div className="expense-summary-footer">
        <ExpenseTable expenses={expenses} travelerCount={travelerCount} />
      </div>
    </div>
  )
}

export default function TripDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isPrivate, isPublicView } = useViewMode()
  const [state, setState] = useState({ loading: true, error: null, trip: null })

  useEffect(() => {
    let cancelled = false
    dataClient.getTrip(id, { publicOnly: isPublicView })
      .then(trip => {
        if (cancelled) return
        setState({ loading: false, error: null, trip })
      })
      .catch(err => {
        if (cancelled) return
        const is404 = err?.status === 404 || err?.response?.status === 404
        setState({
          loading: false,
          error: is404 ? '该行程不存在或未公开展示' : (err?.message || '加载行程失败'),
          trip: null,
        })
      })
    return () => { cancelled = true }
  }, [id, isPublicView])

  if (state.loading) return <div className="loading">加载中...</div>

  if (state.error || !state.trip) {
    return (
      <div className="detail-page">
        <div className="atlas-paper atlas-error-card">
          <div className="atlas-eyebrow">FIELD NOTES</div>
          <h2 className="atlas-sec-title">{state.error || '未找到行程'}</h2>
          <button type="button" className="atlas-btn-primary" onClick={() => navigate('/')}>
            返回旅行地图册
          </button>
        </div>
      </div>
    )
  }

  const trip = state.trip
  const routeCities = (trip.legs || [])
    .filter(leg => leg.is_sightseeing !== false && leg.city && leg.city !== '[待确认]')
    .map(leg => leg.city)
  const uniqueRoute = routeCities.filter((c, i) => i === 0 || c !== routeCities[i - 1])

  const handleShare = async () => {
    const { share_token } = await tripApi.createShare(trip.id)
    message.success(`分享链接: ${window.location.origin}/share/${share_token}`)
  }

  const handleDelete = () => {
    Modal.confirm({
      title: '确认删除',
      icon: <ExclamationCircleOutlined />,
      content: `确定要删除行程「${trip.title}」吗？删除后将不再显示。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        await tripApi.delete(trip.id)
        message.success('行程已删除')
        navigate('/')
      },
    })
  }

  const itineraryTab = (
    <div className="detail-itinerary">
      <MiniRouteMap route={trip.route} fallbackCities={uniqueRoute} />
      {(trip.legs || []).map((leg, i) => (
        <div key={leg.id ?? i} className="leg-section card">
          <div className="leg-header">
            <div className="leg-badge">{i + 1}</div>
            <div>
              <div className="leg-title">{leg.city}</div>
              <div className="leg-dates">{leg.start_date} ~ {leg.end_date}</div>
            </div>
          </div>
          {(leg.days || []).map(day => <DayBlock key={day.id ?? day.day_number} day={day} />)}
        </div>
      ))}
    </div>
  )

  const tabItems = [
    { key: 'itinerary', label: '行程', children: itineraryTab },
    ...(isPrivate ? [{
      key: 'expenses',
      label: '开销明细',
      children: <ExpenseDetail expenses={trip.expenses || []} travelerCount={trip.traveler_count} />,
    }] : []),
    {
      key: 'evaluation',
      label: isPublicView ? '行程评价（脱敏）' : '行程评价',
      children: <TripEvaluation tripId={trip.id} trip={trip} isPublicView={isPublicView} />,
    },
  ]

  return (
    <div className="detail-page">
      <div className="detail-back-row">
        <button type="button" className="atlas-btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeftOutlined /> 返回
        </button>
      </div>
      <div className="detail-hero">
        <div className="detail-hero-main">
          <div>
            <h1 className="detail-title">{trip.title}</h1>
            {trip.tagline && <p className="detail-tagline">“{trip.tagline}”</p>}
            <div className="detail-chips">
              <Tag color="gold">📅 {trip.start_date} ~ {trip.end_date}</Tag>
              <Tag color="default">👥 {trip.traveler_count}人</Tag>
              <Tag color="green">{{ completed: '已完成', planned: '计划中' }[trip.status] || trip.status}</Tag>
              {isPrivate && trip.total_expense > 0 && (
                <Tag color="orange">总计 ¥{Math.round(trip.total_expense).toLocaleString()}</Tag>
              )}
              {(trip.tags || []).map(tg => (
                <Tag key={tg} className="detail-custom-tag">#{tg}</Tag>
              ))}
            </div>
          </div>
          {trip.evaluation_score != null && (
            <div className="detail-stamp-wrap">
              <div className="detail-score-stamp">
                <span className="atlas-num">{trip.evaluation_score}</span>
                <small>SCORE</small>
              </div>
              {trip.historical_avg_score != null && (() => {
                const diff = Math.round((trip.evaluation_score - trip.historical_avg_score) * 10) / 10
                const tone = diff > 0 ? 'up' : (diff < 0 ? 'down' : 'flat')
                const text = diff > 0 ? `较历史均分 +${diff}` : (diff < 0 ? `较历史均分 ${diff}` : '持平历史均分')
                return (
                  <div className={`detail-avg-compare ${tone}`}>
                    {text}（均 {trip.historical_avg_score}）
                  </div>
                )
              })()}
            </div>
          )}
        </div>
        {isPrivate && (
          <div className="detail-actions">
            <Button type="primary" shape="round" icon={<EditOutlined />}
                    onClick={() => navigate(`/trips/${trip.id}/edit`)}>编辑</Button>
            <Button shape="round" icon={<ShareAltOutlined />} onClick={handleShare}>分享</Button>
            <Button shape="round" danger icon={<DeleteOutlined />} onClick={handleDelete}>删除</Button>
          </div>
        )}
      </div>

      <Tabs defaultActiveKey="itinerary" items={tabItems} className="detail-tabs" />
    </div>
  )
}
