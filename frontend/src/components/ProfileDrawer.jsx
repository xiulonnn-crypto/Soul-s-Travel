import { useEffect, useState } from 'react'
import { Drawer, Form, Input, InputNumber, Button, Tag, Spin, Divider, message } from 'antd'
import { profileApi } from '../services/api'
import './ProfileDrawer.css'

function VisitedPlaces({ visited = {} }) {
  const countries = Object.keys(visited)
  if (!countries.length) return <div className="profile-empty">暂无旅行记录</div>

  return (
    <div className="profile-visited">
      {countries.map(country => {
        const raw = visited[country]
        const trips = (Array.isArray(raw) ? [...raw] : []).sort((a, b) => a.date.localeCompare(b.date))
        return (
          <div key={country} className="visited-country">
            <div className="visited-country-name">🌏 {country}</div>
            <div className="visited-cities">
              {trips.map((trip, i) => {
                const [y, m] = trip.date.split('-')
                return (
                  <Tag key={`${trip.date}-${i}`} className="visited-tag">
                    {y}年{parseInt(m, 10)}月 {trip.cities.join('/')}
                  </Tag>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function ProfileDrawer({ open, onClose }) {
  const [form] = Form.useForm()
  const [loadedKey, setLoadedKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [visited, setVisited] = useState({})
  const [errorMsg, setErrorMsg] = useState(null)

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    profileApi.get()
      .then(data => {
        if (cancelled) return
        form.setFieldsValue({
          display_name: data.display_name || 'Soul',
          bio: data.bio || '记录每一次远行，把世界翻成自己的书',
          home_city: data.home_city || '北京',
          family_description: data.family_description,
          household_income: data.household_income ? data.household_income / 10000 : undefined,
          annual_travel_budget: data.annual_travel_budget ? data.annual_travel_budget / 10000 : undefined,
        })
        setVisited(data.visited_countries_cities || {})
        setErrorMsg(null)
        setLoadedKey(true)
      })
      .catch(() => {
        if (cancelled) return
        setErrorMsg('加载个人背景失败')
        setLoadedKey(true)
        message.error('加载个人背景失败')
      })
    return () => {
      cancelled = true
    }
  }, [open, form])

  const handleClose = () => {
    setLoadedKey(false)
    onClose?.()
  }

  const handleSave = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      await profileApi.update({
        display_name: values.display_name,
        bio: values.bio,
        home_city: values.home_city,
        family_description: values.family_description,
        household_income: values.household_income ? values.household_income * 10000 : 0,
        annual_travel_budget: values.annual_travel_budget ? values.annual_travel_budget * 10000 : 0,
      })
      message.success('已保存')
      handleClose()
    } catch {
      message.error('保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      title="👤 个人名片与背景"
      open={open}
      onClose={handleClose}
      width={400}
      className="profile-drawer"
      destroyOnHidden
      footer={
        <Button type="primary" block shape="round" loading={saving} onClick={handleSave}>
          保存设置
        </Button>
      }
    >
      <Spin spinning={open && !loadedKey}>
        {errorMsg && <div style={{ color: '#a65e43', marginBottom: 12, fontSize: 12 }}>{errorMsg}</div>}
        <div className="profile-section-title">🌍 公开名片（会显示在公开主页）</div>
        <Form form={form} layout="vertical" className="profile-form">
          <Form.Item label="公开昵称" name="display_name">
            <Input placeholder="例如：Soul" maxLength={24} />
          </Form.Item>
          <Form.Item label="常住城市" name="home_city">
            <Input placeholder="例如：北京" maxLength={16} />
          </Form.Item>
          <Form.Item label="个人简介" name="bio">
            <Input.TextArea rows={2} placeholder="一句话介绍你的旅行方式" maxLength={80} />
          </Form.Item>

          <Divider />
          <div className="profile-section-title" style={{ marginBottom: 12 }}>
            🔒 个人预算背景（仅自己可见，不会公开）
          </div>

          <Form.Item label="家庭情况" name="family_description">
            <Input placeholder="例如：夫妻两人" />
          </Form.Item>
          <Form.Item label="税后年收入（万元）" name="household_income">
            <InputNumber min={0} placeholder="例如：160" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="年度旅行预算（万元）" name="annual_travel_budget">
            <InputNumber min={0} placeholder="例如：5" style={{ width: '100%' }} />
          </Form.Item>
        </Form>

        <Divider />

        <div className="profile-section-title">🗺 到访记录</div>
        <VisitedPlaces visited={visited} />
      </Spin>
    </Drawer>
  )
}
