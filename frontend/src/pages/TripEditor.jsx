import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { message } from 'antd'
import ChatPanel from '../components/ChatPanel'
import TripForm from '../components/TripForm'
import { tripApi } from '../services/api'
import { useViewMode } from '../context/viewMode'
import { applyAction } from '../utils/applyAction'
import './TripEditor.css'

const PARSE_STORAGE_PREFIX = 'parse_ref_'

function readInitialParsed(loadTripId, parseRef) {
  if (loadTripId || !parseRef) return null
  try {
    const saved = sessionStorage.getItem(PARSE_STORAGE_PREFIX + parseRef)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

export default function TripEditor() {
  const { id } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { isPublicView } = useViewMode()
  const isEdit = Boolean(id)
  const loadTripId = isEdit ? id : searchParams.get('trip_id')
  const parseRef = searchParams.get('ref')
  const [parsedData, setParsedData] = useState(() => readInitialParsed(loadTripId, parseRef))
  const tripDataRef = useRef(parsedData)
  const navigate = useNavigate()

  useEffect(() => {
    if (!loadTripId) return undefined
    let cancelled = false
    tripApi.get(loadTripId).then(trip => {
      if (cancelled) return
      const { legs, expenses, ...rest } = trip
      const formatted = { trip: rest, legs: legs || [], expenses: expenses || [] }
      setParsedData(formatted)
      tripDataRef.current = formatted
    }).catch(() => {
      if (cancelled) return
      message.error(isEdit ? '加载行程失败' : '加载行程数据失败')
    })
    return () => { cancelled = true }
  }, [loadTripId, isEdit])

  if (isPublicView) {
    return (
      <div className="atlas-paper atlas-error-card" style={{ marginTop: 24 }}>
        <div className="atlas-eyebrow">SOUL’S TRAVEL</div>
        <h2 className="atlas-sec-title">公开预览模式下无法编辑</h2>
        <p>请先退出预览，切回「仅自己可见」后再新建或编辑行程。</p>
        <button type="button" className="atlas-btn-primary" onClick={() => navigate('/')}>返回主页</button>
      </div>
    )
  }

  const saveParsedToUrl = (data) => {
    const refKey = Date.now().toString(36)
    sessionStorage.setItem(PARSE_STORAGE_PREFIX + refKey, JSON.stringify(data))
    setSearchParams({ ref: refKey }, { replace: true })
  }

  const handleParsed = (result) => {
    if (result.type === 'compound' && result.actions) {
      for (const action of result.actions) {
        tripDataRef.current = applyAction(tripDataRef.current, action)
      }
    } else {
      tripDataRef.current = applyAction(tripDataRef.current, result)
    }
    setParsedData({ ...tripDataRef.current })
    if (!isEdit) saveParsedToUrl(tripDataRef.current)
  }

  const handleSave = async (payload) => {
    try {
      if (isEdit) {
        await tripApi.update(id, payload)
        message.success('行程已更新')
        navigate(`/trips/${id}`)
      } else {
        const created = await tripApi.create(payload)
        message.success('行程已保存')
        navigate(`/trips/${created.id}`)
      }
    } catch (e) {
      message.error('保存失败: ' + (e.response?.data?.error || e.message))
    }
  }

  const getContextYear = () => {
    const base = tripDataRef.current
    const startDate = base?.trip?.start_date
    if (!startDate) return null
    const year = parseInt(startDate.slice(0, 4), 10)
    return Number.isFinite(year) ? year : null
  }

  return (
    <div className="editor-layout">
      <div className="editor-chat">
        <ChatPanel onParsed={handleParsed} getContextYear={getContextYear} />
      </div>
      <div className="editor-form">
        <TripForm data={parsedData} onSave={handleSave} />
      </div>
    </div>
  )
}
