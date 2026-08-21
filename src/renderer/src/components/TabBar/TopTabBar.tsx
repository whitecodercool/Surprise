import { useRef, useEffect, useState } from 'react'
import { useBrowser } from '../../context/BrowserContext'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'

// Ghost Browser logo icon — a stylized eye outline
function GhostLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
        stroke="var(--color-accent)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.2" fill="var(--color-accent)" />
    </svg>
  )
}

export default function TopTabBar() {
  const {
    state,
    dispatch,
    createNewTab,
    closeTab,
    switchTab,
    pinTab,
    unpinTab,
    muteTab,
    unmuteTab
  } = useBrowser()
  const { tabs, activeTabId } = state
  const reduceMotion = useReducedMotion()
  const preferredTabStripWidth = tabs.reduce(
    (width, tab) => width + (tab.isPinned ? 52 : 240) + 2,
    0
  )

  const tabListRef = useRef<HTMLDivElement>(null)
  const [tabsOverflow, setTabsOverflow] = useState(false)
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{
    tabId: string
    edge: 'before' | 'after'
  } | null>(null)
  const [preview, setPreview] = useState<{
    tabId: string
    left: number
    image: string | null
  } | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    tabId: string
    x: number
    y: number
  } | null>(null)
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const previewCacheRef = useRef(new Map<string, { url: string; image: string | null }>())

  const clearPreview = (): void => {
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current)
    previewTimerRef.current = null
    setPreview(null)
  }

  const schedulePreview = (event: React.MouseEvent, tabId: string): void => {
    if (draggedTabId) return
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current)
    const bounds = event.currentTarget.getBoundingClientRect()
    const left = Math.max(10, Math.min(bounds.left, window.innerWidth - 310))
    previewTimerRef.current = setTimeout(async () => {
      const tabUrl = tabs.find((tab) => tab.id === tabId)?.url || ''
      const cached = previewCacheRef.current.get(tabId)
      if (cached?.url === tabUrl) {
        setPreview({ tabId, left, image: cached.image })
        return
      }
      setPreview({ tabId, left, image: null })
      const image = await window.api?.getTabPreview?.(tabId)
      previewCacheRef.current.set(tabId, { url: tabUrl, image: image || null })
      setPreview((current) =>
        current?.tabId === tabId ? { ...current, image: image || null } : current
      )
    }, 420)
  }

  useEffect(() => () => clearPreview(), [])

  useEffect(() => {
    if (!contextMenu) return
    const close = (): void => setContextMenu(null)
    window.addEventListener('pointerdown', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('blur', close)
    }
  }, [contextMenu])

  const runContextAction = (action: () => void): void => {
    action()
    setContextMenu(null)
  }

  const handleDragStart = (event: React.DragEvent, tabId: string): void => {
    clearPreview()
    setDraggedTabId(tabId)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-ghost-tab', tabId)
    event.dataTransfer.setData('text/plain', tabId)
  }

  const handleDragOver = (event: React.DragEvent, tabId: string): void => {
    if (!draggedTabId || draggedTabId === tabId) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const bounds = event.currentTarget.getBoundingClientRect()
    const edge = event.clientX < bounds.left + bounds.width / 2 ? 'before' : 'after'
    setDropTarget({ tabId, edge })
    const fromIndex = tabs.findIndex((tab) => tab.id === draggedTabId)
    const hoverIndex = tabs.findIndex((tab) => tab.id === tabId)
    const insertionIndex = hoverIndex + (edge === 'after' ? 1 : 0)
    const toIndex = insertionIndex > fromIndex ? insertionIndex - 1 : insertionIndex
    if (fromIndex >= 0 && hoverIndex >= 0 && toIndex !== fromIndex) {
      dispatch({ type: 'REORDER_TABS', payload: { fromIndex, toIndex } })
      window.api?.reorderTabs?.(fromIndex, toIndex)
    }
  }

  const handleDrop = (event: React.DragEvent): void => {
    event.preventDefault()
    setDraggedTabId(null)
    setDropTarget(null)
  }

  const handleDragEnd = (): void => {
    setDraggedTabId(null)
    setDropTarget(null)
  }

  useEffect(() => {
    const list = tabListRef.current
    if (!list) return
    const updateOverflow = (): void => setTabsOverflow(list.scrollWidth > list.clientWidth + 2)
    updateOverflow()
    const observer = new ResizeObserver(updateOverflow)
    observer.observe(list)
    return () => observer.disconnect()
  }, [tabs])

  // Scroll tab list horizontally when scrolling vertically with mouse wheel
  const handleWheel = (e: React.WheelEvent) => {
    if (tabListRef.current) {
      tabListRef.current.scrollLeft += e.deltaY
    }
  }

  // Keep the active tab scrolled into view
  useEffect(() => {
    const list = tabListRef.current
    if (!activeTabId || !list) return
    const activeEl = list.querySelector<HTMLElement>('.top-tab-item.active')
    if (!activeEl) return
    const left = activeEl.offsetLeft
    const right = left + activeEl.offsetWidth
    if (left < list.scrollLeft) list.scrollTo({ left, behavior: 'smooth' })
    else if (right > list.scrollLeft + list.clientWidth)
      list.scrollTo({ left: right - list.clientWidth, behavior: 'smooth' })
  }, [activeTabId])

  const isMac =
    typeof window !== 'undefined' &&
    (/Mac/.test(window.navigator.platform) || /Macintosh/.test(window.navigator.userAgent))

  return (
    <div
      className="top-tab-bar flex items-center gap-0"
      style={{
        height: 44,
        paddingLeft: isMac ? 80 : 12,
        paddingRight: isMac ? 8 : 0
      }}
    >
      {/* Ghost Browser Logo + Brand */}
      <div
        className="browser-brand no-drag flex items-center gap-2 mr-3 cursor-default select-none"
        style={{ flexShrink: 0 }}
      >
        <GhostLogo />
        <span
          style={{
            fontSize: 14,
            fontWeight: 700,
            color: 'var(--color-accent)',
            letterSpacing: '0.02em',
            lineHeight: 1
          }}
        >
          GHOST <span className="browser-brand-edition">NEXUS</span>
        </span>
      </div>
      {/* Vertical Separator for spacing/aesthetic gap */}
      <div
        className="brand-divider"
        style={{
          width: 1,
          height: 16,
          backgroundColor: 'var(--color-border-strong)',
          marginRight: 10,
          flexShrink: 0
        }}
      />
      {/* Tab list */}
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Open tabs"
        onWheel={handleWheel}
        className={`top-tab-bar-list flex items-end gap-[2px] ${tabsOverflow ? 'has-overflow' : ''}`}
        style={{
          minWidth: 0,
          width: preferredTabStripWidth,
          flex: `0 1 ${preferredTabStripWidth}px`,
          overflowX: 'auto',
          overflowY: 'hidden'
        }}
      >
        <AnimatePresence initial={false}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId
            const displayTitle = tab.title || 'New Tab'
            const dropEdge = dropTarget?.tabId === tab.id ? dropTarget.edge : null

            return (
              <motion.div
                key={tab.id}
                onClick={() => switchTab(tab.id)}
                className={`top-tab-item ${isActive ? 'active' : ''} ${tab.isPinned ? 'pinned' : ''} ${draggedTabId === tab.id ? 'dragging' : ''} ${dropEdge ? `drop-${dropEdge}` : ''}`}
                aria-label={displayTitle}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                draggable
                onDragStartCapture={(event) => handleDragStart(event, tab.id)}
                onDragOver={(event) => handleDragOver(event, tab.id)}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
                onMouseEnter={(event) => schedulePreview(event, tab.id)}
                onMouseLeave={clearPreview}
                onContextMenu={(event) => {
                  event.preventDefault()
                  clearPreview()
                  setContextMenu({
                    tabId: tab.id,
                    x: Math.min(event.clientX, window.innerWidth - 210),
                    y: Math.min(event.clientY, window.innerHeight - 250)
                  })
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    switchTab(tab.id)
                  }
                }}
                layout="position"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.94, x: 10 }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 4 }}
                whileHover={reduceMotion ? undefined : { y: -1, scale: 1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                transition={{
                  layout: { type: 'spring', stiffness: 430, damping: 38 },
                  opacity: { duration: reduceMotion ? 0 : 0.16, ease: 'easeOut' },
                  scale: { type: 'spring', stiffness: 420, damping: 32 },
                  x: { type: 'spring', stiffness: 420, damping: 36 },
                  y: { type: 'spring', stiffness: 420, damping: 32 }
                }}
                style={{ whiteSpace: 'nowrap', display: 'flex' }}
              >
                {/* Red dot / favicon */}
                <div
                  className="flex-shrink-0 flex items-center justify-center"
                  style={{ width: 14, height: 14 }}
                >
                  {tab.isLoading ? (
                    <div
                      className="animate-spin"
                      style={{
                        width: 12,
                        height: 12,
                        border: '1.5px solid var(--color-text-faint)',
                        borderTopColor: 'var(--color-accent)',
                        borderRadius: '50%'
                      }}
                    />
                  ) : tab.loadError ? (
                    <span className="tab-error-indicator" title={tab.loadError.description}>
                      !
                    </span>
                  ) : tab.isSuspended ? (
                    <span className="tab-suspended-indicator" title="Sleeping tab">
                      ◌
                    </span>
                  ) : tab.favicon ? (
                    <img
                      src={tab.favicon}
                      alt=""
                      style={{ width: 14, height: 14, borderRadius: 3 }}
                      onError={(e) => {
                        ;(e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--color-accent)',
                        boxShadow: '0 0 6px var(--color-accent)'
                      }}
                    />
                  )}
                </div>

                {/* Title */}
                <span
                  className="truncate"
                  style={{
                    fontSize: 12,
                    fontWeight: isActive ? 500 : 400,
                    color: isActive ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                    flex: 1,
                    minWidth: 0
                  }}
                >
                  {displayTitle}
                </span>

                {/* Close button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTab(tab.id)
                  }}
                  className="tab-close-btn"
                  title="Close tab"
                  aria-label={`Close ${displayTitle}`}
                >
                  <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
                    <path
                      d="M2 2l5 5M7 2l-5 5"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
                {isActive && (
                  <motion.span
                    layoutId="active-top-tab-glow"
                    className="top-tab-active-glow"
                    transition={{ type: 'spring', stiffness: 500, damping: 42 }}
                  />
                )}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {preview &&
          !draggedTabId &&
          (() => {
            const tab = tabs.find((item) => item.id === preview.tabId)
            if (!tab) return null
            let host = tab.url
            try {
              host = new URL(tab.url).hostname || tab.url
            } catch {}
            return (
              <motion.div
                className="top-tab-preview no-drag"
                style={{ left: preview.left, top: 50 }}
                initial={reduceMotion ? false : { opacity: 0, y: -5, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: reduceMotion ? 0 : 0.14 }}
              >
                <div className="top-tab-preview-header">
                  {tab.favicon ? (
                    <img src={tab.favicon} alt="" />
                  ) : (
                    <span className="top-tab-preview-fallback" />
                  )}
                  <div>
                    <strong>{tab.title || 'New Tab'}</strong>
                    <span>{host || 'New tab'}</span>
                  </div>
                </div>
                <div className="top-tab-preview-surface">
                  {preview.image ? (
                    <img src={preview.image} alt="" />
                  ) : (
                    <span>{tab.isLoading ? 'Loading page…' : 'Preparing preview…'}</span>
                  )}
                </div>
              </motion.div>
            )
          })()}
      </AnimatePresence>

      <AnimatePresence>
        {contextMenu &&
          (() => {
            const tab = tabs.find((item) => item.id === contextMenu.tabId)
            if (!tab) return null
            return (
              <motion.div
                className="tab-context-menu no-drag"
                role="menu"
                aria-label="Tab actions"
                style={{ left: contextMenu.x, top: contextMenu.y }}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -3 }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <button onClick={() => runContextAction(() => createNewTab(tab.url))}>
                  Duplicate tab
                </button>
                <button
                  onClick={() =>
                    runContextAction(() => (tab.isPinned ? unpinTab(tab.id) : pinTab(tab.id)))
                  }
                >
                  {tab.isPinned ? 'Unpin tab' : 'Pin tab'}
                </button>
                <button
                  onClick={() =>
                    runContextAction(() => (tab.isMuted ? unmuteTab(tab.id) : muteTab(tab.id)))
                  }
                >
                  {tab.isMuted ? 'Unmute site' : 'Mute site'}
                </button>
                <div className="tab-context-separator" />
                <button onClick={() => runContextAction(() => closeTab(tab.id))}>Close tab</button>
                <button
                  disabled={tabs.length <= 1}
                  onClick={() =>
                    runContextAction(() =>
                      tabs.filter((item) => item.id !== tab.id).forEach((item) => closeTab(item.id))
                    )
                  }
                >
                  Close other tabs
                </button>
              </motion.div>
            )
          })()}
      </AnimatePresence>

      {/* New tab button */}
      <button
        onClick={() => createNewTab()}
        className="top-tab-new-btn no-drag"
        title="New tab (Ctrl+T)"
        aria-label="New tab"
        style={{ marginLeft: 6, flexShrink: 0 }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Spacer for drag region */}
      <div className="drag-region" style={{ flex: '1 1 8px', minWidth: 8, height: '100%' }} />

      {/* Window controls for non-macOS */}
      {!isMac && (
        <div className="window-controls flex items-center no-drag">
          <button
            onClick={() => window.api?.minimizeWindow()}
            className="win-btn minimize"
            title="Minimize"
            aria-label="Minimize window"
          >
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M2 5.5h7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>

          <button
            onClick={() => window.api?.maximizeWindow()}
            className="win-btn maximize"
            title="Maximize"
            aria-label="Maximize window"
          >
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <rect
                x="2"
                y="2"
                width="7"
                height="7"
                rx="1.5"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </svg>
          </button>

          <button
            onClick={() => window.api?.closeWindow()}
            className="win-btn close"
            title="Close"
            aria-label="Close window"
          >
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path
                d="M3 3l5 5M8 3l-5 5"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
