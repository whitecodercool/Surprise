import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBrowser } from '../../context/BrowserContext'
import type { SettingsTab } from '../../types'
import { trapFocus } from '../../utils/focusTrap'
import BlockingSettings from './BlockingSettings'
import DNSSettings from './DNSSettings'
import GhostStackSettings from './GhostStackSettings'
import PrivacySettings from './PrivacySettings'
import SecuritySettings from './SecuritySettings'

type SettingsDestination = {
  id: SettingsTab
  label: string
  description: string
  icon: string
  keywords: string
}

const destinations: SettingsDestination[] = [
  {
    id: 'ghoststack',
    label: 'GhostStack',
    description: 'Network engines & routing',
    icon: '⌁',
    keywords: 'network bypass ipraw quic ech splitcast temporal diagnostics latency manual override'
  },
  {
    id: 'privacy',
    label: 'Privacy',
    description: 'Fingerprint & site data',
    icon: '◉',
    keywords:
      'canvas webgl audio fonts screen user agent webrtc battery hardware timezone cookies storage clear'
  },
  {
    id: 'blocking',
    label: 'Blocking',
    description: 'Ads, trackers & allowlist',
    icon: '◇',
    keywords:
      'ads trackers widgets cookie consent miners malware analytics domain allowlist bandwidth'
  },
  {
    id: 'dns',
    label: 'Secure DNS',
    description: 'Resolvers & leak testing',
    icon: '⌘',
    keywords: 'dns cloudflare google nextdns dnssec resolver provider cache leak temporal'
  },
  {
    id: 'security',
    label: 'Security',
    description: 'HTTPS, certificates & access',
    icon: '△',
    keywords:
      'https ssl certificate transparency hsts camera microphone location notifications permissions'
  }
]

export default function SettingsPage() {
  const { state, dispatch } = useBrowser()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const close = useCallback(
    (): void => dispatch({ type: 'SET_SETTINGS_OPEN', payload: false }),
    [dispatch]
  )

  useEffect(() => {
    if (!state.settingsOpen) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [close, state.settingsOpen])

  const matches = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return destinations
    return destinations.filter((item) =>
      `${item.label} ${item.description} ${item.keywords}`.toLowerCase().includes(value)
    )
  }, [query])

  if (!state.settingsOpen) return null
  const active = destinations.find((item) => item.id === state.settingsTab) || destinations[0]

  return (
    <div
      className="settings-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onKeyDown={trapFocus}
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <div className="settings-dialog">
        <aside className="settings-sidebar">
          <div className="settings-brand">
            <div className="settings-brand-mark">G</div>
            <div>
              <h2 id="settings-title">Ghost Settings</h2>
              <span>CONTROL MATRIX</span>
            </div>
          </div>
          <label className="settings-search-wrap">
            <span aria-hidden="true">⌕</span>
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a setting…"
              aria-label="Search settings"
            />
            {query ? (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                ×
              </button>
            ) : (
              <kbd>Ctrl F</kbd>
            )}
          </label>
          <nav className="settings-tabs" role="tablist" aria-label="Settings sections">
            {matches.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  dispatch({ type: 'SET_SETTINGS_TAB', payload: item.id })
                  setQuery('')
                }}
                role="tab"
                aria-selected={active.id === item.id}
                className={active.id === item.id ? 'active' : ''}
              >
                <span className="settings-tab-icon">{item.icon}</span>
                <span className="settings-tab-copy">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                <span className="settings-tab-arrow">›</span>
              </button>
            ))}
            {!matches.length && (
              <div className="settings-no-results">
                <span>⌕</span>
                <strong>No matching settings</strong>
                <small>Try “DNS,” “WebRTC,” or “permissions”</small>
              </div>
            )}
          </nav>
          <div className="settings-sidebar-footer">
            <span>
              <i /> PROTECTION ACTIVE
            </span>
            <small>Ghost Browser 1.0.1</small>
          </div>
        </aside>

        <main className="settings-main">
          <header className="settings-content-header">
            <div className="settings-content-icon">{active.icon}</div>
            <div>
              <span>SETTINGS / {active.label.toUpperCase()}</span>
              <h1>{active.label}</h1>
              <p>{active.description}</p>
            </div>
            <button
              ref={closeButtonRef}
              onClick={close}
              className="settings-close"
              aria-label="Close settings"
            >
              ×
            </button>
          </header>
          <div className="settings-content-scroll custom-scrollbar" role="tabpanel">
            {active.id === 'ghoststack' && <GhostStackSettings />}
            {active.id === 'privacy' && <PrivacySettings />}
            {active.id === 'blocking' && <BlockingSettings />}
            {active.id === 'dns' && <DNSSettings />}
            {active.id === 'security' && <SecuritySettings />}
          </div>
        </main>
      </div>
    </div>
  )
}
