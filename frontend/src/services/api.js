import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const tripApi = {
  list: (params) => api.get('/trips', { params }).then(r => r.data),
  get: (id, params) => api.get(`/trips/${id}`, { params }).then(r => r.data),
  create: (data) => api.post('/trips', data).then(r => r.data),
  update: (id, data) => api.put(`/trips/${id}`, data).then(r => r.data),
  patchMeta: (id, data) => api.patch(`/trips/${id}/meta`, data).then(r => r.data),
  batchMeta: (items) => api.post('/trips/batch-meta', { items }).then(r => r.data),
  draftMeta: (opts = {}) => api.post('/trips/draft-meta', opts).then(r => r.data),
  delete: (id) => api.delete(`/trips/${id}`).then(r => r.data),
  createShare: (id) => api.post(`/trips/${id}/share`).then(r => r.data),
  revokeShare: (id) => api.delete(`/trips/${id}/share`).then(r => r.data),
}

export const statsApi = {
  overview: (params) => api.get('/stats/overview', { params }).then(r => r.data),
  destinations: (params) => api.get('/stats/destinations', { params }).then(r => r.data),
  expenses: (params) => api.get('/stats/expenses', { params }).then(r => r.data),
  highlights: (params) => api.get('/stats/highlights', { params }).then(r => r.data),
  timeline: (params) => api.get('/stats/timeline', { params }).then(r => r.data),
  rhythm: (params) => api.get('/stats/rhythm', { params }).then(r => r.data),
  routes: (params) => api.get('/stats/routes', { params }).then(r => r.data),
  scores: (params) => api.get('/stats/scores', { params }).then(r => r.data),
}

export const shareApi = {
  get: (token) => api.get(`/share/${token}`).then(r => r.data),
}

export const evaluationApi = {
  get: (tripId, params) => api.get(`/trips/${tripId}/evaluation`, { params }).then(r => r.data),
  regenerate: (tripId) => api.post(`/trips/${tripId}/evaluation`).then(r => r.data),
}

export const profileApi = {
  get: () => api.get('/profile').then(r => r.data),
  getPublic: () => api.get('/profile/public').then(r => r.data),
  update: (data) => api.put('/profile', data).then(r => r.data),
}

export const wishlistApi = {
  list: (params) => api.get('/wishlist', { params }).then(r => r.data),
  create: (data) => api.post('/wishlist', data).then(r => r.data),
  remove: (id) => api.delete(`/wishlist/${id}`).then(r => r.data),
}

export const tripDayApi = {
  addActivity: (dayId, activity) => api.patch(`/trip-days/${dayId}/activities`, { activity }).then(r => r.data),
}

export const parseApi = {
  text: (text) => api.post('/parse', { text }).then(r => r.data),
  file: (file, opts = {}) => {
    const form = new FormData()
    form.append('file', file)
    if (opts.contextYear) form.append('context_year', String(opts.contextYear))
    return api.post('/parse', form).then(r => r.data)
  },
  url: (url) => api.post('/parse/url', { url }).then(r => r.data),
}

export default api
