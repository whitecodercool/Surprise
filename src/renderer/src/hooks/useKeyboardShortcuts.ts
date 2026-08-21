import { useEffect } from 'react'
import { useBrowser } from '../context/BrowserContext'

export function useKeyboardShortcuts(): void {
  const {
    state,
    dispatch,
    createNewTab,
    closeTab,
    switchTab,
    goBack,
    goForward,
    reload,
    hardReload,
    restoreClosedTab,
    setSplitView,
    setZoom,
    printPage,
    stop,
    savePage
  } = useBrowser()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const ctrl = e.ctrlKey || e.metaKey
      const shift = e.shiftKey

      // Ctrl+T — New tab
      if (ctrl && !shift && e.key === 't') {
        e.preventDefault()
        createNewTab()
        return
      }

      // Ctrl+W — Close tab
      if (ctrl && !shift && e.key === 'w') {
        e.preventDefault()
        if (state.activeTabId) closeTab(state.activeTabId)
        return
      }

      // Ctrl+Shift+T — Reopen last closed tab
      if (ctrl && shift && e.key === 'T') {
        e.preventDefault()
        if (state.recentlyClosed.length > 0) {
          restoreClosedTab(state.recentlyClosed[0])
        }
        return
      }

      // Ctrl+Tab — Next tab
      if (ctrl && !shift && e.key === 'Tab') {
        e.preventDefault()
        const idx = state.tabs.findIndex((t) => t.id === state.activeTabId)
        if (idx >= 0 && state.tabs.length > 1) {
          const nextIdx = (idx + 1) % state.tabs.length
          switchTab(state.tabs[nextIdx].id)
        }
        return
      }

      // Ctrl+Shift+Tab — Previous tab
      if (ctrl && shift && e.key === 'Tab') {
        e.preventDefault()
        const idx = state.tabs.findIndex((t) => t.id === state.activeTabId)
        if (idx >= 0 && state.tabs.length > 1) {
          const prevIdx = (idx - 1 + state.tabs.length) % state.tabs.length
          switchTab(state.tabs[prevIdx].id)
        }
        return
      }

      // Ctrl+K — Command palette
      if (ctrl && !shift && e.key === 'k') {
        e.preventDefault()
        dispatch({ type: 'TOGGLE_COMMAND_PALETTE' })
        return
      }

      // Ctrl+L — Focus address bar
      if (ctrl && !shift && e.key === 'l') {
        e.preventDefault()
        const addressInput = document.querySelector('.address-input') as HTMLInputElement
        if (addressInput) {
          addressInput.focus()
          addressInput.select()
        }
        return
      }

      // Ctrl+B — Toggle sidebar
      if (ctrl && !shift && e.key === 'b') {
        e.preventDefault()
        dispatch({ type: 'TOGGLE_SIDEBAR' })
        return
      }

      // Ctrl+Shift+S — Split view
      if (ctrl && shift && e.key === 'S') {
        e.preventDefault()
        setSplitView(state.splitViewMode === 'none' ? 'vertical' : 'none')
        return
      }

      // Ctrl+F — Tab search (when sidebar focused)
      if (ctrl && !shift && e.key === 'f') {
        e.preventDefault()
        dispatch({ type: 'SET_FIND_OPEN', payload: true })
        return
      }

      // Alt+Left — Back
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        goBack()
        return
      }

      // Alt+Right — Forward
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        goForward()
        return
      }

      // F5 or Ctrl+R — Reload
      if (ctrl && shift && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        hardReload()
        return
      }
      if (e.key === 'F5' || (ctrl && !shift && e.key.toLowerCase() === 'r')) {
        e.preventDefault()
        reload()
        return
      }

      if (ctrl && !shift && (e.key === '+' || e.key === '=')) {
        e.preventDefault()
        setZoom(state.zoomPercent + 10)
        return
      }
      if (ctrl && !shift && e.key === '-') {
        e.preventDefault()
        setZoom(state.zoomPercent - 10)
        return
      }
      if (ctrl && !shift && e.key === '0') {
        e.preventDefault()
        setZoom(100)
        return
      }
      if (ctrl && !shift && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        printPage()
        return
      }
      if (ctrl && !shift && e.key.toLowerCase() === 's') {
        e.preventDefault()
        savePage()
        return
      }
      if (ctrl && !shift && e.key === ',') {
        e.preventDefault()
        dispatch({ type: 'SET_SETTINGS_OPEN', payload: true })
        return
      }
      if (e.key === 'Escape' && state.tabs.find((tab) => tab.id === state.activeTabId)?.isLoading) {
        e.preventDefault()
        stop()
        return
      }

      // Ctrl+1-9 — Switch to tab by index
      if (ctrl && !shift && e.key >= '1' && e.key <= '9') {
        e.preventDefault()
        const idx = parseInt(e.key) - 1
        if (idx < state.tabs.length) {
          switchTab(state.tabs[idx].id)
        }
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    state,
    dispatch,
    createNewTab,
    closeTab,
    switchTab,
    goBack,
    goForward,
    reload,
    hardReload,
    restoreClosedTab,
    setSplitView,
    setZoom,
    printPage,
    stop,
    savePage
  ])
}
