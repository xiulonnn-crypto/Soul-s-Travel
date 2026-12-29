import { useMemo, useState } from 'react'
import { Drawer, Button, Input, Switch, message, Progress } from 'antd'
import { ThunderboltOutlined } from '@ant-design/icons'
import { tripApi } from '../services/api'

function toRow(t) {
  return {
    id: t.id,
    title: t.title,
    start_date: t.start_date,
    destination_label: t.destination_label,
    tagline: t.tagline || '',
    tagsText: Array.isArray(t.tags) ? t.tags.join(', ') : '',
    is_featured: Boolean(t.is_featured),
    is_public: t.is_public !== false,
  }
}

export default function BatchMetaDrawer({ open, trips = [], onClose, onSaved }) {
  const completed = useMemo(
    () => trips.filter(t => t.status === 'completed').sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [trips]
  )
  const [rows, setRows] = useState([])
  const [wasOpen, setWasOpen] = useState(false)
  const [seededFromData, setSeededFromData] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [saving, setSaving] = useState(false)

  // Seed when opening, and allow one-time re-seed on cold-start deep links once trips arrive.
  if (open && !wasOpen) {
    setRows(completed.map(toRow))
    setWasOpen(true)
    setSeededFromData(completed.length > 0)
  } else if (open && wasOpen && !seededFromData && completed.length > 0) {
    setRows(completed.map(toRow))
    setSeededFromData(true)
  }
  if (!open && wasOpen) {
    setWasOpen(false)
    setSeededFromData(false)
  }

  const updateRow = (id, patch) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)))
  }

  const handleDraft = async (onlyEmpty) => {
    setDrafting(true)
    try {
      const res = await tripApi.draftMeta({ only_empty: onlyEmpty })
      const draftMap = new Map((res.drafts || []).map(d => [d.id, d]))
      let applied = 0
      setRows(prev => prev.map(row => {
        const d = draftMap.get(row.id)
        if (!d) return row
        applied += 1
        return {
          ...row,
          tagline: onlyEmpty && row.tagline.trim() ? row.tagline : d.tagline,
          tagsText: onlyEmpty && row.tagsText.trim() ? row.tagsText : (d.tags || []).join(', '),
        }
      }))
      message.success(applied ? `已生成 ${applied} 条简介和标签，确认无误后点击保存` : '所有行程都已填写简介')
    } catch {
      message.error('生成失败，请稍后重试')
    } finally {
      setDrafting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const items = rows.map(r => ({
        id: r.id,
        tagline: r.tagline.trim(),
        tags: r.tagsText.split(/[,，]/).map(s => s.trim()).filter(Boolean),
        is_featured: r.is_featured,
        is_public: r.is_public,
      }))
      await tripApi.batchMeta(items)
      message.success(`已保存 ${items.length} 条行程设置`)
      onSaved?.()
      onClose?.()
    } catch {
      message.error('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const filledCount = rows.filter(r => r.tagline.trim()).length
  const pct = rows.length ? Math.round((filledCount / rows.length) * 100) : 0

  return (
    <Drawer
      title="整理简介、标签与公开权限"
      open={open}
      onClose={onClose}
      width={620}
      destroyOnHidden
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: '#81796d' }}>
            已填写 {filledCount}/{rows.length} 条简介（保存不会影响已有评分）
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" loading={saving} onClick={handleSave}>保存全部修改</Button>
          </div>
        </div>
      }
    >
      <div style={{ marginBottom: 16, padding: 12, borderRadius: 12, background: '#f7f2e9', border: '1px solid #e4dbcd' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: 12, color: '#5b5347' }}>根据行程自动生成简介与标签（无需联网），多个标签用逗号隔开</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <Button size="small" icon={<ThunderboltOutlined />} loading={drafting} onClick={() => handleDraft(true)}>
              补全空白简介
            </Button>
            <Button size="small" loading={drafting} onClick={() => handleDraft(false)}>
              全部重新生成
            </Button>
          </div>
        </div>
        <Progress percent={pct} strokeColor="#a4773d" size="small" />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map(row => (
          <div
            key={row.id}
            style={{
              padding: 14,
              borderRadius: 14,
              background: '#fffdf9',
              border: '1px solid #e4dbcd',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <strong style={{ fontSize: 14, color: '#29251f' }}>{row.title}</strong>
                <span style={{ marginLeft: 8, fontSize: 11, color: '#81796d' }}>
                  {row.start_date} · {row.destination_label}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span>精选</span>
                  <Switch size="small" checked={row.is_featured} onChange={v => updateRow(row.id, { is_featured: v })} />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span>公开</span>
                  <Switch size="small" checked={row.is_public} onChange={v => updateRow(row.id, { is_public: v })} />
                </label>
              </div>
            </div>
            <Input
              size="small"
              value={row.tagline}
              maxLength={60}
              placeholder="一句话回忆（建议 ≤ 40 字）"
              onChange={e => updateRow(row.id, { tagline: e.target.value })}
            />
            <Input
              size="small"
              value={row.tagsText}
              placeholder="标签，如：人文, 美食, 长线"
              onChange={e => updateRow(row.id, { tagsText: e.target.value })}
            />
          </div>
        ))}
      </div>
    </Drawer>
  )
}
