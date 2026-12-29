import { useLocation, useNavigate } from 'react-router-dom'
import {
  HomeOutlined,
  SendOutlined,
  BarChartOutlined,
  PlusOutlined,
  EyeOutlined,
  LockOutlined,
} from '@ant-design/icons'
import { useViewMode } from '../context/viewMode'
import './Layout.css'

export default function Layout({ children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { isPublicBuild, isPrivate, isPublicView, togglePreview } = useViewMode()

  const seg = location.pathname.split('/')[1] || ''
  const current = seg === 'timeline' ? '/trips' : '/' + seg
  const isNew = location.pathname === '/trips/new'

  const navItems = [
    { key: '/', icon: <HomeOutlined />, label: '主页' },
    { key: '/trips', icon: <SendOutlined />, label: '档案' },
    { key: '/stats', icon: <BarChartOutlined />, label: '统计' },
  ]
  if (isPrivate) {
    navItems.push({ key: '/trips/new', icon: <PlusOutlined />, label: '新建' })
  }

  return (
    <div className="app-shell">
      <nav className="sidebar" aria-label="主导航">
        <button
          type="button"
          className="sidebar-logo"
          onClick={() => navigate('/')}
          aria-label="返回旅行地图册首页"
        >
          S
        </button>
        <div className="sidebar-nav-group">
          {navItems.map(item => {
            const active = item.key === '/trips/new'
              ? isNew
              : (!isNew && current === item.key)
            return (
              <button
                type="button"
                key={item.key}
                className={`nav-btn ${active ? 'active' : ''}`}
                onClick={() => navigate(item.key)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </button>
            )
          })}
        </div>
        {!isPublicBuild && (
          <button
            type="button"
            className={`nav-btn mode-toggle-btn ${isPublicView ? 'preview-on' : ''}`}
            onClick={togglePreview}
            title={isPublicView ? '当前为展示预览模式，点击切回本地私有' : '点击预览公开展示效果'}
          >
            <span className="nav-icon">{isPublicView ? <EyeOutlined /> : <LockOutlined />}</span>
            <span className="nav-label">{isPublicView ? '预览中' : '私有'}</span>
          </button>
        )}
      </nav>
      <main className="main-content">
        {!isPublicBuild && isPublicView && (
          <div className="preview-banner" role="status">
            <span>正在预览「公开展示模式」：已隐藏单程金额、私有账单与编辑入口，且过滤非公开行程。</span>
            <button type="button" onClick={togglePreview}>退出预览</button>
          </div>
        )}
        {children}
      </main>
    </div>
  )
}
