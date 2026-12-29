import { profileApi, tripApi, statsApi, evaluationApi, wishlistApi } from './api'
import { IS_PUBLIC_BUILD } from '../context/viewMode'
import {
  aggregateOverview,
  aggregateDestinations,
  aggregateExpenses,
  aggregateHighlights,
  aggregateTimeline,
  aggregateRhythm,
  aggregateRoutes,
  aggregateScores,
  listPublicTrips,
  getPublicTripById,
} from './atlasAggregates'

let cachedAtlas = null
let pendingAtlas = null

export async function loadStaticAtlas() {
  if (cachedAtlas) return cachedAtlas
  if (!pendingAtlas) {
    const atlasUrl = `${import.meta.env.BASE_URL}atlas-data.json`
    pendingAtlas = fetch(atlasUrl, { cache: 'no-cache' })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then(data => {
        cachedAtlas = data
        return data
      })
      .catch(err => {
        pendingAtlas = null
        throw err
      })
  }
  return pendingAtlas
}

export function clearStaticAtlasCache() {
  cachedAtlas = null
  pendingAtlas = null
}

function buildParams({ year, status, search, publicOnly } = {}) {
  const p = {}
  if (year != null && year !== '' && year !== 'all') p.year = year
  if (status) p.status = status
  if (search) p.search = search
  if (publicOnly) p.public_only = 1
  return p
}

export const dataClient = {
  isStaticPublic: IS_PUBLIC_BUILD,

  async getProfilePublic() {
    if (IS_PUBLIC_BUILD) {
      const atlas = await loadStaticAtlas()
      return atlas.profile || { display_name: 'Soul', bio: '记录每一次远行，把世界翻成自己的书', home_city: '北京' }
    }
    return profileApi.getPublic()
  },

  async listTrips(opts = {}) {
    if (IS_PUBLIC_BUILD) {
      const atlas = await loadStaticAtlas()
      return listPublicTrips(atlas, opts)
    }
    return tripApi.list(buildParams(opts))
  },

  async getTrip(id, opts = {}) {
    if (IS_PUBLIC_BUILD) {
      const atlas = await loadStaticAtlas()
      const found = getPublicTripById(atlas, id)
      if (!found) {
        const err = new Error('Trip not found')
        err.status = 404
        throw err
      }
      return found
    }
    return tripApi.get(id, buildParams({ publicOnly: opts.publicOnly }))
  },

  async getEvaluation(tripId, opts = {}) {
    if (IS_PUBLIC_BUILD) {
      const atlas = await loadStaticAtlas()
      const found = getPublicTripById(atlas, tripId)
      if (!found?.public_evaluation) return null
      return {
        trip_id: found.id,
        overall_score: found.public_evaluation.overall_score,
        created_at: atlas.generated_at,
        evaluation_data: found.public_evaluation,
      }
    }
    return evaluationApi.get(tripId, buildParams({ publicOnly: opts.publicOnly }))
  },

  async getOverview(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateOverview(await loadStaticAtlas(), opts.year)
    return statsApi.overview(buildParams(opts))
  },

  async getDestinations(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateDestinations(await loadStaticAtlas(), opts.year)
    return statsApi.destinations(buildParams(opts))
  },

  async getExpenses(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateExpenses(await loadStaticAtlas())
    return statsApi.expenses(buildParams(opts))
  },

  async getHighlights(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateHighlights(await loadStaticAtlas(), opts.year)
    return statsApi.highlights(buildParams(opts))
  },

  async getTimeline(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateTimeline(await loadStaticAtlas(), opts.year)
    return statsApi.timeline(buildParams(opts))
  },

  async getRhythm(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateRhythm(await loadStaticAtlas())
    return statsApi.rhythm(buildParams({ publicOnly: opts.publicOnly }))
  },

  async getRoutes(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateRoutes(await loadStaticAtlas(), opts.year)
    return statsApi.routes(buildParams(opts))
  },

  async getScores(opts = {}) {
    if (IS_PUBLIC_BUILD) return aggregateScores(await loadStaticAtlas())
    return statsApi.scores(buildParams(opts))
  },

  async getWishlist(opts = {}) {
    if (IS_PUBLIC_BUILD) {
      const atlas = await loadStaticAtlas()
      return Array.isArray(atlas.wishlist) ? atlas.wishlist : []
    }
    return wishlistApi.list(buildParams({ publicOnly: opts.publicOnly }))
  },
}
