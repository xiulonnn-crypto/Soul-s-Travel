import { createContext, useContext } from 'react'

export const IS_PUBLIC_BUILD = import.meta.env.VITE_PUBLIC_MODE === 'true'
export const STORAGE_KEY = 'travel_atlas_view_mode'

export const ViewModeContext = createContext({
  mode: IS_PUBLIC_BUILD ? 'public_pages' : 'workspace_private',
  isPublicBuild: IS_PUBLIC_BUILD,
  isPrivate: !IS_PUBLIC_BUILD,
  isPublicView: IS_PUBLIC_BUILD,
  setMode: () => {},
  togglePreview: () => {},
})

export function useViewMode() {
  return useContext(ViewModeContext)
}
