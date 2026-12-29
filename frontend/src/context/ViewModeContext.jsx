import { useState, useCallback, useMemo } from 'react'
import { IS_PUBLIC_BUILD, STORAGE_KEY, ViewModeContext } from './viewMode'

function readInitialMode() {
  if (IS_PUBLIC_BUILD) return 'public_pages'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'workspace_preview' || saved === 'workspace_private') return saved
  } catch { /* ignore storage errors */ }
  return 'workspace_private'
}

export function ViewModeProvider({ children }) {
  const [mode, setModeState] = useState(readInitialMode)

  const setMode = useCallback((next) => {
    if (IS_PUBLIC_BUILD) return
    const valid = next === 'workspace_preview' ? 'workspace_preview' : 'workspace_private'
    setModeState(valid)
    try {
      window.localStorage.setItem(STORAGE_KEY, valid)
    } catch { /* ignore storage errors */ }
  }, [])

  const togglePreview = useCallback(() => {
    if (IS_PUBLIC_BUILD) return
    setModeState(prev => {
      const next = prev === 'workspace_private' ? 'workspace_preview' : 'workspace_private'
      try {
        window.localStorage.setItem(STORAGE_KEY, next)
      } catch { /* ignore storage errors */ }
      return next
    })
  }, [])

  const value = useMemo(() => ({
    mode: IS_PUBLIC_BUILD ? 'public_pages' : mode,
    isPublicBuild: IS_PUBLIC_BUILD,
    isPrivate: !IS_PUBLIC_BUILD && mode === 'workspace_private',
    isPublicView: IS_PUBLIC_BUILD || mode !== 'workspace_private',
    setMode,
    togglePreview,
  }), [mode, setMode, togglePreview])

  return (
    <ViewModeContext.Provider value={value}>
      {children}
    </ViewModeContext.Provider>
  )
}
