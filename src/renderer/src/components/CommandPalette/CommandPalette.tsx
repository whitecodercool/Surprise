import { useEffect, useMemo, useRef, useState } from 'react'
import { useBrowser } from '../../context/BrowserContext'
import { listRooms, type StoredRoom } from '../DarkRoom/DarkRoomStore'
import type { CommandAction } from '../../types'

type Scope = 'all' | 'tabs' | 'bookmarks' | 'actions'
type CenterAction = CommandAction & { description?: string; keywords?: string[] }
const scopes: Array<{ id: Scope; label: string }> = [
  { id: 'all', label: 'Everything' },
  { id: 'tabs', label: 'Tabs' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'actions', label: 'Actions' }
]

function score(value: string, query: string): number {
  const source = value.toLowerCase(),
    target = query.toLowerCase().trim()
  if (!target) return 1
  const exact = source.indexOf(target)
  if (exact >= 0) return 1000 - exact * 2
  let cursor = 0,
    total = 0,
    previous = -2
  for (const character of target) {
    const index = source.indexOf(character, cursor)
    if (index < 0) return 0
    total += index === previous + 1 ? 18 : 5
    previous = index
    cursor = index + 1
  }
  return total
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export default function CommandPalette() {
  const browser = useBrowser()
  const { state, dispatch } = browser
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [selected, setSelected] = useState(0)
  const [rooms, setRooms] = useState<StoredRoom[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const active = state.tabs.find((tab) => tab.id === state.activeTabId)
  const close = (): void => dispatch({ type: 'SET_COMMAND_PALETTE', payload: false })

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
    listRooms()
      .then(setRooms)
      .catch(() => setRooms([]))
    return () => window.clearTimeout(timer)
  }, [])

  const actions = useMemo<CenterAction[]>(() => {
    const item = (
      id: string,
      label: string,
      description: string,
      category: string,
      icon: string,
      action: () => void,
      shortcut?: string,
      keywords: string[] = []
    ): CenterAction => ({ id, label, description, category, icon, action, shortcut, keywords })
    const results: CenterAction[] = [
      item(
        'new-tab',
        'Open a new tab',
        'Start from the Ghost Nexus workspace',
        'Quick actions',
        '+',
        () => browser.createNewTab(),
        'Ctrl T',
        ['create page']
      ),
      item(
        'reopen',
        'Reopen last closed tab',
        state.recentlyClosed[0]?.title || 'No recently closed tabs',
        'Quick actions',
        '↶',
        () => {
          if (state.recentlyClosed[0]) browser.restoreClosedTab(state.recentlyClosed[0])
        },
        'Ctrl Shift T',
        ['undo restore history']
      ),
      item(
        'dark-room',
        'Open Dark Room',
        `${rooms.length} saved ${rooms.length === 1 ? 'room' : 'rooms'} · encrypted chat`,
        'Quick actions',
        '◇',
        () => {
          if (!state.darkRoomOpen) dispatch({ type: 'TOGGLE_DARK_ROOM' })
        },
        undefined,
        ['chat tor private messages']
      ),
      item(
        'split',
        state.splitViewMode === 'none' ? 'Open vertical split view' : 'Close split view',
        'Browse two tabs side by side',
        'Window & layout',
        '◫',
        () => browser.setSplitView(state.splitViewMode === 'none' ? 'vertical' : 'none'),
        'Ctrl Shift S',
        ['side by side multitask']
      ),
      item(
        'split-horizontal',
        'Open horizontal split view',
        'Stack two open tabs',
        'Window & layout',
        '⬒',
        () => browser.setSplitView('horizontal'),
        undefined,
        ['top bottom multitask']
      ),
      item(
        'theme',
        `Switch to ${state.uiSettings.theme === 'light' ? 'dark' : 'light'} theme`,
        'Change the browser appearance',
        'Window & layout',
        '◐',
        () =>
          dispatch({
            type: 'SET_UI_SETTINGS',
            payload: { theme: state.uiSettings.theme === 'light' ? 'dark' : 'light' }
          }),
        undefined,
        ['appearance mode']
      ),
      item(
        'find-page',
        'Find in current page',
        'Search visible page content',
        'Quick actions',
        '⌕',
        () => dispatch({ type: 'SET_FIND_OPEN', payload: true }),
        'Ctrl F',
        ['search text match']
      ),
      item(
        'save-page',
        'Save page as…',
        'Download a complete offline copy',
        'Current tab',
        '⇩',
        browser.savePage,
        'Ctrl S',
        ['download offline html']
      ),
      item(
        'print-page',
        'Print current page',
        'Open the system print dialog',
        'Current tab',
        '▣',
        browser.printPage,
        'Ctrl P',
        ['printer pdf']
      )
    ]
    ;(['ghoststack', 'privacy', 'blocking', 'dns', 'security'] as const).forEach((tab) =>
      results.push(
        item(
          `settings-${tab}`,
          `${tab === 'ghoststack' ? 'GhostStack' : tab[0].toUpperCase() + tab.slice(1)} settings`,
          'Open this settings section',
          'Settings',
          '⚙',
          () => browser.openSettings(tab),
          undefined,
          ['preferences configuration']
        )
      )
    )
    if (active)
      results.push(
        item(
          'close-tab',
          'Close current tab',
          active.title || host(active.url),
          'Current tab',
          '×',
          () => browser.closeTab(active.id),
          'Ctrl W',
          ['remove']
        ),
        item(
          'duplicate',
          'Duplicate current tab',
          host(active.url),
          'Current tab',
          '⧉',
          () => browser.createNewTab(active.url),
          undefined,
          ['copy clone']
        ),
        item(
          'pin',
          active.isPinned ? 'Unpin current tab' : 'Pin current tab',
          'Keep important tabs compact',
          'Current tab',
          '⌖',
          () => (active.isPinned ? browser.unpinTab(active.id) : browser.pinTab(active.id)),
          undefined,
          ['favorite lock']
        ),
        item(
          'mute',
          active.isMuted ? 'Unmute current tab' : 'Mute current tab',
          'Control audio from this page',
          'Current tab',
          active.isMuted ? '♩' : '♪',
          () => (active.isMuted ? browser.unmuteTab(active.id) : browser.muteTab(active.id)),
          undefined,
          ['sound audio']
        )
      )
    state.tabs.forEach((tab) =>
      results.push(
        item(
          `tab-${tab.id}`,
          tab.title || 'New Tab',
          tab.url.startsWith('ghost:') ? 'Ghost Nexus' : host(tab.url),
          'Open tabs',
          tab.favicon || '↗',
          () => browser.switchTab(tab.id),
          undefined,
          [tab.url, 'switch tab']
        )
      )
    )
    state.shortcuts.forEach((mark) =>
      results.push(
        item(
          `bookmark-${mark.url}`,
          mark.name,
          host(mark.url),
          'Bookmarks',
          mark.icon || '★',
          () => browser.navigateTo(mark.url),
          undefined,
          [mark.url, 'saved favorite shortcut']
        )
      )
    )
    state.recentlyClosed.forEach((tab) =>
      results.push(
        item(
          `history-${tab.id}-${tab.closedAt}`,
          tab.title || host(tab.url),
          `${host(tab.url)} · recently closed`,
          'Recent history',
          '↶',
          () => browser.restoreClosedTab(tab),
          undefined,
          [tab.url, 'restore reopen']
        )
      )
    )
    state.history
      .slice(0, 50)
      .forEach((entry) =>
        results.push(
          item(
            `visit-${entry.visitedAt}`,
            entry.title || host(entry.url),
            `${host(entry.url)} · browsing history`,
            'History',
            entry.favicon || '◷',
            () => browser.navigateTo(entry.url),
            undefined,
            [entry.url, 'visited browsing history']
          )
        )
      )
    rooms.forEach((room) =>
      results.push(
        item(
          `room-${room.code}`,
          `Dark Room ${room.code}`,
          `Last active ${new Date(room.lastActiveAt).toLocaleDateString()}`,
          'Dark Room',
          '◇',
          () => {
            if (!state.darkRoomOpen) dispatch({ type: 'TOGGLE_DARK_ROOM' })
          },
          undefined,
          [room.code, room.handle, 'chat room message']
        )
      )
    )
    return results
  }, [active, browser, dispatch, rooms, state])

  const results = useMemo(
    () =>
      actions
        .filter(
          (entry) =>
            scope === 'all' ||
            (scope === 'tabs' && ['Open tabs', 'Recent history'].includes(entry.category)) ||
            (scope === 'bookmarks' && entry.category === 'Bookmarks') ||
            (scope === 'actions' &&
              !['Open tabs', 'Recent history', 'Bookmarks', 'Dark Room'].includes(entry.category))
        )
        .map((entry, order) => ({
          entry,
          order,
          score: score(
            [entry.label, entry.description, entry.category, ...(entry.keywords || [])].join(' '),
            query
          )
        }))
        .filter((result) => result.score > 0)
        .sort((a, b) => (query.trim() ? b.score - a.score : a.order - b.order))
        .slice(0, 32)
        .map(({ entry }) => entry),
    [actions, query, scope]
  )

  useEffect(() => setSelected(0), [query, scope])
  useEffect(() => {
    if (selected >= results.length) setSelected(Math.max(0, results.length - 1))
    listRef.current
      ?.querySelector<HTMLElement>(`[data-command-index="${selected}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [results.length, selected])

  const activate = (entry?: CenterAction): void => {
    if (entry) entry.action()
    else if (query.trim()) browser.navigateTo(query.trim())
    close()
  }

  return (
    <div
      className="cmd-backdrop command-center-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="command-center-title"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section className="cmd-panel command-center-panel animate-cmd-enter">
        <header className="command-center-header">
          <div className="command-center-mark">⌘</div>
          <div>
            <strong id="command-center-title">Command Center</strong>
            <span>Move through Ghost without breaking focus</span>
          </div>
          <kbd className="kbd">ESC</kbd>
        </header>
        <div className="command-center-search">
          <span>⌕</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tabs, bookmarks, rooms, settings, or run a command…"
            aria-label="Search Command Center"
            aria-controls="command-center-results"
            aria-activedescendant={results.length ? `command-result-${selected}` : undefined}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                if (results.length) setSelected((value) => (value + 1) % results.length)
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                if (results.length)
                  setSelected((value) => (value - 1 + results.length) % results.length)
              } else if (event.key === 'Enter') {
                event.preventDefault()
                activate(results[selected])
              } else if (event.key === 'Escape') {
                event.preventDefault()
                close()
              } else if (event.key === 'Tab') {
                event.preventDefault()
                const current = scopes.findIndex((entry) => entry.id === scope),
                  direction = event.shiftKey ? -1 : 1
                setScope(scopes[(current + direction + scopes.length) % scopes.length].id)
              }
            }}
          />
          <kbd className="kbd command-center-enter">↵ Run</kbd>
        </div>
        <nav className="command-center-scopes" aria-label="Command filters">
          {scopes.map((entry) => (
            <button
              key={entry.id}
              className={scope === entry.id ? 'active' : ''}
              onClick={() => setScope(entry.id)}
            >
              {entry.label}
            </button>
          ))}
          <span>{results.length} results</span>
        </nav>
        <div
          id="command-center-results"
          ref={listRef}
          className="command-center-results"
          role="listbox"
        >
          {results.map((entry, index) => {
            const image = entry.icon?.startsWith('data:') || entry.icon?.startsWith('http')
            return (
              <div key={entry.id}>
                {(index === 0 || results[index - 1].category !== entry.category) && (
                  <div className="command-center-category">{entry.category}</div>
                )}
                <button
                  id={`command-result-${index}`}
                  data-command-index={index}
                  role="option"
                  aria-selected={index === selected}
                  className={`cmd-item command-center-item ${index === selected ? 'selected' : ''}`}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => activate(entry)}
                >
                  <span className="command-center-icon">
                    {image ? <img src={entry.icon} alt="" /> : entry.icon}
                  </span>
                  <span className="command-center-copy">
                    <strong>{entry.label}</strong>
                    {entry.description && <span>{entry.description}</span>}
                  </span>
                  {entry.shortcut && <kbd className="kbd">{entry.shortcut}</kbd>}
                  <span className="command-center-arrow">↵</span>
                </button>
              </div>
            )
          })}
          {!results.length && (
            <button className="command-center-empty" onClick={() => activate()}>
              <span>⌕</span>
              <strong>Search the web for “{query}”</strong>
              <small>Press Enter to open the result in the current tab</small>
            </button>
          )}
        </div>
        <footer className="command-center-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>Tab</kbd> Filter
          </span>
          <span>
            <kbd>Enter</kbd> Open
          </span>
          <span className="command-center-status">
            <i /> SYSTEM READY
          </span>
        </footer>
      </section>
    </div>
  )
}
