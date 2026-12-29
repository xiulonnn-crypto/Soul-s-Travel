import { useMemo, useState } from 'react'
import { Modal, Button, App as AntApp } from 'antd'
import { DownloadOutlined, PictureOutlined } from '@ant-design/icons'
import { buildAtlasPosterSvg, downloadPosterPng, downloadPosterSvg } from '../utils/posterSvg'
import './AtlasPosterModal.css'

export default function AtlasPosterModal({
  open,
  onClose,
  profile,
  overview,
  destinations,
  routes,
  rhythm,
  trips,
  selectedYear = 'all',
}) {
  const { message } = AntApp.useApp()
  const [exporting, setExporting] = useState(false)

  const svgString = useMemo(() => {
    if (!open) return ''
    return buildAtlasPosterSvg({ profile, overview, destinations, routes, rhythm, trips, selectedYear })
  }, [open, profile, overview, destinations, routes, rhythm, trips, selectedYear])

  const previewUrl = useMemo(() => {
    if (!svgString) return ''
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`
  }, [svgString])

  const fileBase = selectedYear === 'all' ? 'souls-travel-atlas-career' : `souls-travel-atlas-${selectedYear}`

  const handleSvg = () => {
    if (!svgString) return
    downloadPosterSvg(svgString, `${fileBase}.svg`)
    message.success('已下载 SVG 海报')
  }

  const handlePng = async () => {
    if (!svgString) return
    setExporting(true)
    try {
      await downloadPosterPng(svgString, `${fileBase}.png`, 1080, 1440)
      message.success('已下载 PNG 高清海报')
    } catch {
      message.error('PNG 生成失败，请先下载 SVG 文件')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={selectedYear === 'all' ? '导出旅行总结海报（3:4）' : `导出 ${selectedYear} 年度旅行海报（3:4）`}
      width={560}
      centered
      destroyOnHidden
      footer={
        <div className="poster-footer">
          <span className="poster-note">已自动隐藏花销、预算等隐私信息</span>
          <div className="poster-actions">
            <Button icon={<DownloadOutlined />} onClick={handleSvg}>下载 SVG</Button>
            <Button type="primary" icon={<PictureOutlined />} loading={exporting} onClick={handlePng}>
              导出 PNG
            </Button>
          </div>
        </div>
      }
    >
      <div className="poster-preview-wrap">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="旅行总结海报预览"
            className="poster-preview-img"
          />
        )}
      </div>
    </Modal>
  )
}
