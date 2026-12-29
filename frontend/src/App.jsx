import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ConfigProvider, App as AntApp } from 'antd'
import { ViewModeProvider } from './context/ViewModeContext'
import { IS_PUBLIC_BUILD } from './context/viewMode'
import Layout from './components/Layout'
import Home from './pages/Home'
import TripList from './pages/TripList'
import TripDetail from './pages/TripDetail'
import TripEditor from './pages/TripEditor'
import Timeline from './pages/Timeline'
import Stats from './pages/Stats'
import ShareView from './pages/ShareView'

export default function App() {
  return (
    <ConfigProvider theme={{ token: { colorPrimary: '#a4773d', colorText: '#28251f', colorTextSecondary: '#81796d', colorBgContainer: '#fffdf9', colorBorder: '#ded5c7', borderRadius: 12, fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', sans-serif" } }}>
    <AntApp>
    <ViewModeProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/share/:token" element={<ShareView />} />
        <Route path="*" element={
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/trips" element={<TripList />} />
              {!IS_PUBLIC_BUILD && <Route path="/trips/new" element={<TripEditor />} />}
              <Route path="/trips/:id" element={<TripDetail />} />
              {!IS_PUBLIC_BUILD && <Route path="/trips/:id/edit" element={<TripEditor />} />}
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        } />
      </Routes>
    </BrowserRouter>
    </ViewModeProvider>
    </AntApp>
    </ConfigProvider>
  )
}
