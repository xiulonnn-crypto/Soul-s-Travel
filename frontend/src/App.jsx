import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ConfigProvider } from 'antd'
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
    <BrowserRouter>
      <Routes>
        <Route path="/share/:token" element={<ShareView />} />
        <Route path="*" element={
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/trips" element={<TripList />} />
              <Route path="/trips/new" element={<TripEditor />} />
              <Route path="/trips/:id" element={<TripDetail />} />
              <Route path="/trips/:id/edit" element={<TripEditor />} />
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/stats" element={<Stats />} />
            </Routes>
          </Layout>
        } />
      </Routes>
    </BrowserRouter>
    </ConfigProvider>
  )
}
