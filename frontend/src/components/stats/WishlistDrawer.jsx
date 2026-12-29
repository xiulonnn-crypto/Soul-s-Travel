import { useEffect, useState } from 'react'
import { App as AntApp } from 'antd'
import { wishlistApi } from '../../services/api'
import { CONTINENT_COLORS } from '../../utils/chartPalette'
import './CountryFootprintDrawer.css'
import './WishlistDrawer.css'

export default function WishlistDrawer({
  open,
  items = [],
  visitedCountries = new Set(),
  isYearFiltered = false,
  isPrivate = false,
  onClose,
  onChanged,
}) {
  const { message } = AntApp.useApp()
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [targetYear, setTargetYear] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleAdd = async (e) => {
    e.preventDefault()
    const cleanCountry = country.trim()
    if (!cleanCountry) {
      message.warning('请填写想去国家名称')
      return
    }
    const payload = {
      country: cleanCountry,
      city: city.trim(),
      note: note.trim(),
    }
    if (targetYear.trim()) {
      const y = Number(targetYear.trim())
      if (!Number.isInteger(y) || y < 2000 || y > 2100) {
        message.warning('目标年份请输入 2000–2100 之间的整数')
        return
      }
      payload.target_year = y
    }
    setSubmitting(true)
    try {
      await wishlistApi.create(payload)
      setCountry('')
      setCity('')
      setTargetYear('')
      setNote('')
      message.success('已加入想去清单')
      onChanged?.()
    } catch (err) {
      message.error(err?.response?.data?.error || err?.message || '添加失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await wishlistApi.remove(id)
      message.success('已移除')
      onChanged?.()
    } catch (err) {
      message.error(err?.response?.data?.error || err?.message || '删除失败')
    }
  }

  return (
    <div
      className="atlas-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="想去清单"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.() }}
    >
      <aside className="atlas-drawer-panel wishlist-drawer">
        <div className="atlas-drawer-head">
          <div>
            <div className="atlas-eyebrow">WISHLIST · NEXT HORIZONS</div>
            <h3 className="atlas-drawer-title">想去清单</h3>
            <p className="atlas-drawer-sub">
              {isYearFiltered
                ? '当前处于年份筛选视图，地图待解锁点位已隐藏；状态按全生涯足迹计算'
                : '地图上的空心虚线圆点标注尚未解锁的计划目的地'}
            </p>
          </div>
          <button type="button" className="atlas-btn-ghost" onClick={onClose} aria-label="关闭想去清单">
            关闭<span className="drawer-esc-hint"> (Esc)</span>
          </button>
        </div>

        {isPrivate && (
          <form className="wishlist-form" onSubmit={handleAdd}>
            <div className="wishlist-form-grid">
              <input
                type="text"
                placeholder="国家 *"
                value={country}
                onChange={e => setCountry(e.target.value)}
                maxLength={40}
              />
              <input
                type="text"
                placeholder="城市（选填）"
                value={city}
                onChange={e => setCity(e.target.value)}
                maxLength={40}
              />
              <input
                type="number"
                placeholder="计划年份"
                value={targetYear}
                onChange={e => setTargetYear(e.target.value)}
                min={2000}
                max={2100}
              />
            </div>
            <input
              type="text"
              placeholder="备注（仅本地保留，不导出到公开页）"
              value={note}
              onChange={e => setNote(e.target.value)}
              maxLength={200}
            />
            <button type="submit" className="atlas-btn-primary wishlist-submit" disabled={submitting}>
              {submitting ? '保存中...' : '+ 添加目标'}
            </button>
          </form>
        )}

        <div className="wishlist-items">
          {items.map(item => {
            const unlocked = visitedCountries.has(item.country)
            const dotColor = CONTINENT_COLORS[item.continent] || CONTINENT_COLORS['其他']
            return (
              <div key={item.id} className={`wishlist-item ${unlocked ? 'unlocked' : ''}`}>
                <div className="wishlist-item-top">
                  <div className="wishlist-item-name">
                    <i style={{ backgroundColor: dotColor }} />
                    <strong>{item.country}</strong>
                    {item.city && <span>· {item.city}</span>}
                  </div>
                  <div className="wishlist-item-meta">
                    {item.target_year && <span className="wishlist-year atlas-num">{item.target_year}</span>}
                    <span className={`wishlist-badge ${unlocked ? 'done' : 'todo'}`}>
                      {unlocked ? '已到访' : '待解锁'}
                    </span>
                  </div>
                </div>
                {isPrivate && item.note && (
                  <p className="wishlist-note">{item.note}</p>
                )}
                <div className="wishlist-item-foot">
                  <span className="wishlist-continent">
                    {item.continent || '其他'}
                    {item.lat == null && ' · 暂缺坐标'}
                    {item.lat != null && item.coord_estimated && ' · 国家中心坐标'}
                  </span>
                  {isPrivate && (
                    <button
                      type="button"
                      className="wishlist-del-btn"
                      onClick={() => handleDelete(item.id)}
                    >
                      移除
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          {items.length === 0 && (
            <div className="wishlist-empty">
              {isPrivate ? '还没有添加想去的目的地，在上方写下下一站吧。' : '暂未设置公开想去清单。'}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
