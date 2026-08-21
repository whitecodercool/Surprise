import { useEffect, useMemo, useRef, useState } from 'react'
import { useBrowser } from '../../context/BrowserContext'

type Kind = 'switch' | 'navigate' | 'search' | 'history' | 'top'
type Suggestion = { key: string; type: Kind; title: string; url: string; tabId?: string }
const isInternalUrl = (url: string): boolean =>
  !url || url === 'about:blank' || url.startsWith('ghost://newtab')

function Match({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase())
  if (!query || at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}

export default function AddressBar() {
  const { state, navigateTo, switchTab } = useBrowser()
  const [focused, setFocused] = useState(false)
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [siteOpen, setSiteOpen] = useState(false)
  const [selected, setSelected] = useState(0)
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const activeTab = state.tabs.find((tab) => tab.id === state.activeTabId)
  const url = activeTab?.url || ''

  useEffect(() => {
    if (!focused) setValue(isInternalUrl(url) ? '' : url)
  }, [focused, url])
  useEffect(() => {
    if (url === 'ghost://newtab' || url === 'about:blank' || (state.activeTabId && !url)) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 50)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [state.activeTabId, url])
  useEffect(() => {
    const close = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setSiteOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  useEffect(() => {
    window.api.onFocusAddress?.(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [])

  const suggestions = useMemo<Suggestion[]>(() => {
    const query = value.trim()
    if (!query)
      return [
        ...state.history.slice(0, 4).map((item) => ({
          key: `v-${item.visitedAt}`,
          type: 'history' as const,
          title: item.title || item.url,
          url: item.url
        })),
        ...state.recentlyClosed.slice(0, 4).map((item) => ({
          key: `h-${item.id}-${item.closedAt}`,
          type: 'history' as const,
          title: item.title || item.url,
          url: item.url
        })),
        { key: 'google', type: 'top', title: 'Google', url: 'https://google.com' },
        { key: 'github', type: 'top', title: 'GitHub', url: 'https://github.com' }
      ]
    const q = query.toLowerCase()
    const items: Suggestion[] = state.tabs
      .filter(
        (tab) =>
          tab.id !== state.activeTabId &&
          (tab.title.toLowerCase().includes(q) || tab.url.toLowerCase().includes(q))
      )
      .slice(0, 3)
      .map((tab) => ({
        key: tab.id,
        type: 'switch',
        title: tab.title || tab.url,
        url: tab.url,
        tabId: tab.id
      }))
    if (/^[^\s]+\.[^\s]+$/.test(query))
      items.push({ key: `go-${query}`, type: 'navigate', title: `Go to ${query}`, url: query })
    items.push({
      key: `search-${query}`,
      type: 'search',
      title: `Search for “${query}”`,
      url: query
    })
    ;[...state.history, ...state.recentlyClosed].forEach((item) => {
      if (
        items.length < 8 &&
        (item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q))
      )
        items.push({
          key: `h-${'visitedAt' in item ? item.visitedAt : `${item.id}-${item.closedAt}`}`,
          type: 'history',
          title: item.title || item.url,
          url: item.url
        })
    })
    return items
  }, [state.activeTabId, state.history, state.recentlyClosed, state.tabs, value])

  const activate = (item: Suggestion): void => {
    if (item.type === 'switch' && item.tabId) switchTab(item.tabId)
    else navigateTo(item.url)
    setOpen(false)
    inputRef.current?.blur()
  }
  const shownUrl = (): string => {
    if (focused) return value
    if (!url || url.startsWith('about:') || url.startsWith('ghost:')) return ''
    try {
      const parsed = new URL(url)
      return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`
    } catch {
      return url
    }
  }
  const origin = (() => {
    try {
      return new URL(url).origin
    } catch {
      return url || 'New tab'
    }
  })()
  const progress = activeTab?.isLoading ? Math.max(8, activeTab.loadProgress || 8) : 0

  return (
    <div className="address-bar-container" ref={rootRef}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const item = open ? suggestions[selected] : undefined
          if (item) activate(item)
          else if (value.trim()) navigateTo(value.trim())
        }}
        className={`address-bar flex items-center gap-2.5 px-4 ${focused ? 'focused' : ''}`}
        style={{ height: 40 }}
      >
        <div
          className="address-bar-progress"
          style={{ width: `${progress}%`, opacity: progress ? 1 : 0 }}
        />
        {activeTab && !focused && (
          <button
            type="button"
            className={`site-info-trigger ${activeTab.isSecure ? 'secure' : ''}`}
            aria-label="View site information"
            aria-expanded={siteOpen}
            onClick={() => setSiteOpen((current) => !current)}
          >
            {activeTab.isSecure ? '⌁' : '!'}
          </button>
        )}
        <div className="address-favicon" aria-hidden="true">
          {activeTab?.isLoading && !focused ? (
            <span className="address-spinner" />
          ) : activeTab?.favicon && !focused ? (
            <img src={activeTab.favicon} alt="" />
          ) : (
            <span>⌕</span>
          )}
        </div>
        <input
          ref={inputRef}
          value={shownUrl()}
          onChange={(event) => {
            setValue(event.target.value)
            setSelected(0)
            setOpen(true)
          }}
          onFocus={() => {
            setFocused(true)
            setValue(isInternalUrl(url) ? '' : url)
            setOpen(true)
            setSelected(0)
            window.setTimeout(() => inputRef.current?.select(), 0)
          }}
          onBlur={() => {
            setFocused(false)
            setValue(isInternalUrl(url) ? '' : url)
            window.setTimeout(
              () => !rootRef.current?.matches(':focus-within') && setOpen(false),
              120
            )
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setSelected((i) => Math.min(i + 1, suggestions.length - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setSelected((i) => Math.max(i - 1, 0))
            } else if (event.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            }
          }}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="omnibox-results"
          aria-activedescendant={open ? `omnibox-result-${selected}` : undefined}
          placeholder="Search or type a web address"
          className="address-input"
          spellCheck={false}
        />
        {!focused && activeTab && (
          <button
            type="button"
            className={`address-action-btn ${copied ? 'success' : ''}`}
            title="Copy address"
            onClick={async () => {
              await navigator.clipboard.writeText(url)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1600)
            }}
          >
            {copied ? '✓' : '⧉'}
          </button>
        )}
      </form>
      {siteOpen && activeTab && (
        <div className="site-info-popover" role="dialog" aria-label="Site information">
          <div className="site-info-heading">
            <span className={`status-dot ${activeTab.isSecure ? 'secure' : ''}`} />
            <div>
              <strong>
                {activeTab.isSecure ? 'Connection is secure' : 'Connection is not secure'}
              </strong>
              <span>{origin}</span>
            </div>
          </div>
          <p>
            {activeTab.isSecure
              ? 'Information sent to this site is encrypted in transit.'
              : 'Avoid entering sensitive information on this page.'}
          </p>
          <div className="site-info-row">
            <span>Privacy engine</span>
            <strong>{state.ghoststackStatus?.activeEngine || 'off'}</strong>
          </div>
        </div>
      )}
      <div
        id="omnibox-results"
        role="listbox"
        className={`address-bar-dropdown ${open ? 'open' : ''}`}
      >
        {suggestions.map((item, index) => {
          const labels: Record<Kind, string> = {
            switch: 'Open tabs',
            navigate: 'Go to',
            search: 'Search',
            history: 'Recently closed',
            top: 'Top sites'
          }
          return (
            <div key={item.key}>
              {(!suggestions[index - 1] || suggestions[index - 1].type !== item.type) && (
                <div className="omnibox-group-label">{labels[item.type]}</div>
              )}
              <button
                id={`omnibox-result-${index}`}
                type="button"
                role="option"
                aria-selected={index === selected}
                className={`dropdown-item ${index === selected ? 'selected' : ''}`}
                onMouseEnter={() => setSelected(index)}
                onMouseDown={(event) => {
                  event.preventDefault()
                  activate(item)
                }}
              >
                <span className="dropdown-icon">
                  {item.type === 'switch'
                    ? '↗'
                    : item.type === 'history'
                      ? '↶'
                      : item.type === 'search'
                        ? '⌕'
                        : '◉'}
                </span>
                <span className="dropdown-copy">
                  <strong>
                    <Match text={item.title} query={value.trim()} />
                  </strong>
                  <span>
                    <Match text={item.url} query={value.trim()} />
                  </span>
                </span>
                {item.type === 'switch' && <kbd>Switch</kbd>}
              </button>
            </div>
          )
        })}
      </div>
      {copied && (
        <div className="address-toast" role="status">
          Address copied
        </div>
      )}
    </div>
  )
}
