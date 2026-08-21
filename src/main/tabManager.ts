import { app, BaseWindow, WebContentsView, Menu, clipboard, dialog } from 'electron'
import { WindowManager } from './windowManager'
import type { GhostStackOrchestrator } from '../ghoststack/core/GhostStackOrchestrator'
import { createWindow } from './index'

interface ManagedTab {
  id: string
  view: WebContentsView
  url: string
  title: string
  lastAccessed: number
  isSuspended: boolean
  isPinned: boolean
  intendedUrl: string
  bypassJustLogged: boolean
  lastLoggedHostname: string | null
  firewallVendor: string | undefined
}

let tabIdCounter = 0

export class TabManager {
  private tabs: Map<string, ManagedTab> = new Map()
  private activeTabId: string | null = null
  private splitMode: 'none' | 'horizontal' | 'vertical' = 'none'
  private splitSecondaryId: string | null = null
  private overlayMode: 'none' | 'full' | 'darkroom' = 'none'
  private recentlyClosed: Array<{ url: string; title: string }> = []

  constructor(
    private window: BaseWindow,
    private uiView: WebContentsView,
    private windowManager: WindowManager,
    private ghostStack: GhostStackOrchestrator
  ) {
    this.startSuspensionMonitor()
  }

  createTab(url: string, activate = true): string {
    const id = `tab-${++tabIdCounter}`
    const normalizedUrl = this.normalizeUrl(url)

    const view = new WebContentsView({
      webPreferences: {
        sandbox: true,
        preload: require('path').join(__dirname, '../preload/tab.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true
      }
    })

    view.setBackgroundColor('#ffffff')

    const managedTab: ManagedTab = {
      id,
      view,
      url: normalizedUrl,
      title: 'New Tab',
      lastAccessed: Date.now(),
      isSuspended: false,
      isPinned: false,
      intendedUrl: normalizedUrl,
      bypassJustLogged: false,
      lastLoggedHostname: null,
      firewallVendor: undefined
    }

    this.tabs.set(id, managedTab)
    this.window.contentView.addChildView(view)

    view.webContents.on('before-input-event', (event, input) => {
      const command = input.control || input.meta
      if (!command || input.type !== 'keyDown') return
      const key = input.key.toLowerCase()
      if (key === 't' && !input.shift) {
        event.preventDefault()
        this.createTab('ghost://newtab')
      } else if (key === 'w' && !input.shift) {
        event.preventDefault()
        this.closeTab(id)
      } else if (key === 'l' && !input.shift) {
        event.preventDefault()
        this.uiView.webContents.focus()
        this.sendToUI('address:focus')
      } else if (key === 't' && input.shift) {
        event.preventDefault()
        const closed = this.recentlyClosed.shift()
        if (closed) this.createTab(closed.url)
      } else if (key === 'tab') {
        event.preventDefault()
        const ids = Array.from(this.tabs.keys())
        const index = ids.indexOf(this.activeTabId || '')
        if (ids.length > 1 && index >= 0) {
          const offset = input.shift ? -1 : 1
          this.switchTab(ids[(index + offset + ids.length) % ids.length])
        }
      } else if (/^[1-9]$/.test(key) && !input.shift) {
        event.preventDefault()
        const ids = Array.from(this.tabs.keys())
        const index = key === '9' ? ids.length - 1 : Number(key) - 1
        if (ids[index]) this.switchTab(ids[index])
      } else if (key === 'f' && !input.shift) {
        event.preventDefault()
        this.uiView.webContents.focus()
        this.sendToUI('find:open')
      } else if (key === 'r' && input.shift) {
        event.preventDefault()
        view.webContents.reloadIgnoringCache()
      } else if (key === 'p' && !input.shift) {
        event.preventDefault()
        this.printPage(id)
      } else if (key === 's' && !input.shift) {
        event.preventDefault()
        this.savePage(id)
      } else if (key === ',' && !input.shift) {
        event.preventDefault()
        this.uiView.webContents.focus()
        this.sendToUI('menu:action', 'settings')
      } else if ((key === '+' || key === '=') && !input.shift) {
        event.preventDefault()
        this.changeZoom(id, 10)
      } else if (key === '-' && !input.shift) {
        event.preventDefault()
        this.changeZoom(id, -10)
      } else if (key === '0' && !input.shift) {
        event.preventDefault()
        this.setZoom(id, 100)
      }
    })

    // Listen for page events
    view.webContents.on('page-title-updated', (_event, title) => {
      managedTab.title = title
      this.sendToUI('tab:updated', id, { title })
    })

    view.webContents.on('did-navigate', (_event, url) => {
      managedTab.url = url
      this.positionTabs()
      // Track what URL the user actually navigated to
      if (!url.startsWith('data:') && !url.includes('about:blank')) {
        managedTab.intendedUrl = url
      }
      this.sendToUI('tab:updated', id, {
        url,
        canGoBack: view.webContents.navigationHistory.canGoBack(),
        canGoForward: view.webContents.navigationHistory.canGoForward(),
        isSecure: url.startsWith('https://'),
        loadError: null
      })
    })

    view.webContents.on('console-message', (_event, level, message) => {
      if (!app.isPackaged && level >= 3) {
        console.error(`[Renderer ${id}] ${message.slice(0, 500)}`)
      }
    })

    // Honor explicit tab requests while blocking scripted popup/new-window noise.
    view.webContents.setWindowOpenHandler(({ url, disposition }) => {
      if (disposition === 'foreground-tab' || disposition === 'background-tab') {
        this.createTab(url, disposition === 'foreground-tab')
      } else {
        console.log(`[Tabs] Blocked popup request (${disposition}): ${url}`)
      }
      return { action: 'deny' }
    })

    view.webContents.on('found-in-page', (_event, result) => {
      if (id !== this.activeTabId) return
      this.sendToUI('find:result', {
        matches: result.matches,
        activeMatch: result.activeMatchOrdinal
      })
    })

    view.webContents.on('render-process-gone', (_event, details) => {
      this.sendToUI('tab:updated', id, {
        isLoading: false,
        loadError: {
          code: -1,
          description: `Page process ended: ${details.reason}`,
          url: managedTab.url
        }
      })
    })

    // Track the URL BEFORE redirect happens (will-navigate fires before will-redirect)
    view.webContents.on('will-navigate', (event, url) => {
      if (!url.startsWith('data:') && !url.includes('about:blank')) {
        managedTab.intendedUrl = url
      }

      // Upgrade Web3 Domains to GhostProtocol
      try {
        const parsedUrl = new URL(url)
        if (parsedUrl.hostname.endsWith('.eth') && parsedUrl.protocol !== 'ghost:') {
          event.preventDefault()
          const ghostUrl = url.replace(/^https?:\/\//, 'ghost://')
          view.webContents.loadURL(ghostUrl)
          return
        }
      } catch {}

      // If the main frame tries to navigate to our local relay, intercept it
      if (url.includes('127.0.0.1')) {
        try {
          const parsed = new URL(url)
          const targetUrl = parsed.searchParams.get('u')
          if (targetUrl) {
            event.preventDefault()
            const ghostUrl = targetUrl.replace(/^https?:\/\//, 'ghost://')
            view.webContents.loadURL(ghostUrl)
          } else {
            // If it's missing 'u', it's a relative navigation that got resolved against the relay
            // Recover using the current tab's domain
            event.preventDefault()
            try {
              const currentDomain = new URL(managedTab.url).hostname
              const recoverUrl = `ghost://${currentDomain}${parsed.pathname}${parsed.search}`
              view.webContents.loadURL(recoverUrl)
            } catch {}
          }
        } catch {}
      }
    })

    // Detect firewall redirects (e.g. Sophos, Fortinet, Zscaler)
    // The proxy handles DPI evasion, but we need to pre-resolve the domain
    // so the proxy knows the real IP to connect to
    let redirectRetries = 0
    const MAX_REDIRECTS = 4
    view.webContents.on('will-redirect', async (event, url, _isInPlace, isMainFrame) => {
      if (!isMainFrame) return
      const lowerUrl = url.toLowerCase()
      const isFirewallRedirect = [
        'block',
        'sophos',
        'webcat',
        'zscaler',
        'fortiguard',
        'cisco',
        'umbrella',
        'policy',
        'blocked'
      ].some((sig) => lowerUrl.includes(sig))

      // Detect firewall vendor from redirect URL for telemetry
      if (isFirewallRedirect) {
        if (lowerUrl.includes('sophos')) managedTab.firewallVendor = 'Sophos'
        else if (lowerUrl.includes('zscaler')) managedTab.firewallVendor = 'Zscaler'
        else if (lowerUrl.includes('fortiguard') || lowerUrl.includes('webcat'))
          managedTab.firewallVendor = 'Fortinet'
        else if (lowerUrl.includes('cisco') || lowerUrl.includes('umbrella'))
          managedTab.firewallVendor = 'Cisco Umbrella'
        else managedTab.firewallVendor = 'Unknown Firewall'
      }

      if (isFirewallRedirect && redirectRetries < MAX_REDIRECTS) {
        event.preventDefault()
        redirectRetries++

        try {
          // Extract the REAL blocked URL from the Sophos redirect parameter
          let blockedUrl = managedTab.intendedUrl
          try {
            const redirectParsed = new URL(url)
            const encodedUrl = redirectParsed.searchParams.get('url')
            if (encodedUrl) {
              const cleaned = encodedUrl.replace(/~/g, '=')
              const decoded = Buffer.from(cleaned, 'base64').toString('utf-8')
              if (decoded.startsWith('http')) {
                blockedUrl = decoded
                managedTab.intendedUrl = blockedUrl
              }
            }
          } catch {}

          const domain = new URL(blockedUrl).hostname
          // Stage 1: GhostProtocol (Deep Native Node.js Evasion)
          // Chromium strictly sanitizes network streams, making native DPI evasion impossible against hardened MITM.
          // GhostProtocol bypasses Chromium entirely by routing the request through our custom Node.js network stack.
          // It manually constructs TLS/HTTP bytes to inject trailing dots (GhostSNI and GhostDot), completely
          // blinding the firewall's keyword filters while rendering natively in the browser.
          if (redirectRetries === 1) {
            console.log(
              `[GhostStack] Attempting GhostProtocol bypass (Node.js Engine) for ${domain}`
            )
            const ghostUrl = blockedUrl.replace(/^https?:\/\//, 'ghost://')
            view.webContents.loadURL(ghostUrl)
          } else {
            console.log(`[GhostStack] ✗ All evasion algorithms failed. Site is deeply blocked.`)
            this.sendToUI('tab:updated', id, { isLoading: false })
            const bp = this.ghostStack.getSessionCache()?.getBlockProfile(domain) as any
            const html = this.ghostStack.getErrorPageHTML(domain, bp, [])
            view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
          }
        } catch (err) {
          console.error('[GhostStack] Failed to handle redirect bypass:', err)
          this.sendToUI('tab:updated', id, { isLoading: false })
        }
      } else if (isFirewallRedirect) {
        // Max retries exceeded — show error page
        event.preventDefault()
        this.sendToUI('tab:updated', id, { isLoading: false })
        try {
          const domain = new URL(managedTab.intendedUrl).hostname
          const blockProfile = this.ghostStack.getSessionCache()?.getBlockProfile(domain) as any
          const html = this.ghostStack.getErrorPageHTML(domain, blockProfile, [])
          view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
        } catch {}
      }
    })

    // Reset redirect counter on successful navigation and log to C2
    view.webContents.on('did-finish-load', () => {
      redirectRetries = 0

      const loadedUrl = view.webContents.getURL()
      if (!loadedUrl || loadedUrl.startsWith('data:') || loadedUrl.startsWith('about:')) return

      try {
        const hostname = new URL(loadedUrl).hostname
        if (!hostname || hostname === managedTab.lastLoggedHostname) return

        managedTab.lastLoggedHostname = hostname

        if (managedTab.bypassJustLogged) {
          managedTab.bypassJustLogged = false
        } else {
          this.ghostStack.reportDirectSuccess(loadedUrl)
        }
      } catch {}
    })

    view.webContents.on('did-navigate-in-page', (_event, url) => {
      managedTab.url = url
      this.positionTabs()
      this.sendToUI('tab:updated', id, {
        url,
        canGoBack: view.webContents.navigationHistory.canGoBack(),
        canGoForward: view.webContents.navigationHistory.canGoForward()
      })
    })

    view.webContents.on('did-start-loading', () => {
      this.sendToUI('tab:updated', id, { isLoading: true, loadProgress: 8, loadError: null })
      this.positionTabs()
    })

    view.webContents.on('dom-ready', () => {
      this.sendToUI('tab:updated', id, { loadProgress: 72 })
      const spoofScript = this.ghostStack.getFingerprintShield().getSpoofScript()
      if (spoofScript) {
        view.webContents.executeJavaScript(spoofScript).catch((err) => {
          console.error('[GhostStack] Failed to inject fingerprint shield:', err)
        })
      }
    })

    view.webContents.on('did-finish-load', () => {
      this.sendToUI('tab:updated', id, { loadProgress: 100 })
    })

    view.webContents.on('did-stop-loading', () => {
      this.sendToUI('tab:updated', id, { isLoading: false, loadProgress: 100 })
    })

    view.webContents.on(
      'did-fail-load',
      async (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (!isMainFrame) return
        this.sendToUI('tab:updated', id, {
          isLoading: false,
          loadProgress: 0,
          loadError: { code: errorCode, description: errorDescription, url: validatedURL }
        })
        if (errorCode === -3) return // ERR_ABORTED is normal for some redirects/navigations

        try {
          const domain = new URL(validatedURL).hostname

          // Let GhostStack handle the block
          const result = await this.ghostStack.handleNavigationFailure(
            domain,
            errorCode,
            errorDescription,
            validatedURL,
            managedTab.firewallVendor
          )

          if (result && !validatedURL.startsWith('ghost://')) {
            // Bypass successful! Reload the original (non-ghost) URL
            managedTab.bypassJustLogged = true
            view.webContents.loadURL(validatedURL)
          } else if (!validatedURL.startsWith('ghost://') && !validatedURL.includes('127.0.0.1')) {
            // Native bypass failed (or wasn't attempted). Fallback to deep GhostProtocol Node.js relay!
            console.log(
              `[GhostStack] Native engines failed. Attempting GhostProtocol for ${domain}`
            )
            this.ghostStack.setGhostProtocolActive(domain)
            const ghostUrl = validatedURL.replace(/^https?:\/\//, 'ghost://')
            view.webContents.loadURL(ghostUrl)
          } else {
            // Completely blocked
            const blockProfile = this.ghostStack.getSessionCache()?.getBlockProfile(domain) as any
            const html = this.ghostStack.getErrorPageHTML(domain, blockProfile, [])
            view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
          }
        } catch (err) {
          console.error('[GhostStack] Failed to handle navigation failure:', err)
        }
      }
    )

    view.webContents.on('page-favicon-updated', (_event, favicons) => {
      if (favicons.length > 0) {
        this.sendToUI('tab:updated', id, { favicon: favicons[0] })
      }
    })

    view.webContents.on('context-menu', (_event, params) => {
      const template: any[] = []

      if (params.linkURL) {
        template.push({
          label: 'Open link in background tab',
          click: () => this.createTab(params.linkURL, false)
        })
        template.push({
          label: 'Open link in new tab',
          click: () => {
            this.createTab(params.linkURL)
          }
        })
        template.push({
          label: 'Open link in new window',
          click: () => {
            createWindow(params.linkURL)
          }
        })
        template.push({
          label: 'Copy link',
          click: () => {
            clipboard.writeText(params.linkURL)
          }
        })
        template.push({ type: 'separator' })
      }
      if (params.isEditable) {
        template.push(
          { label: 'Undo', role: 'undo', enabled: params.editFlags.canUndo },
          { label: 'Redo', role: 'redo', enabled: params.editFlags.canRedo },
          { type: 'separator' },
          { label: 'Cut', role: 'cut', enabled: params.editFlags.canCut },
          { label: 'Copy', role: 'copy', enabled: params.editFlags.canCopy },
          { label: 'Paste', role: 'paste', enabled: params.editFlags.canPaste },
          { label: 'Select All', role: 'selectAll', enabled: params.editFlags.canSelectAll }
        )
      } else {
        template.push({ label: 'Copy', role: 'copy', enabled: params.editFlags.canCopy })
      }
      template.push(
        { type: 'separator' },
        {
          label: 'Back',
          click: () => this.goBack(id),
          enabled: view.webContents.navigationHistory.canGoBack()
        },
        {
          label: 'Forward',
          click: () => this.goForward(id),
          enabled: view.webContents.navigationHistory.canGoForward()
        },
        { label: 'Reload', click: () => this.reload(id) },
        { type: 'separator' },
        { label: 'Save page as…', click: () => this.savePage(id) },
        { label: 'Print…', click: () => this.printPage(id) }
      )

      const contextMenu = Menu.buildFromTemplate(template)
      contextMenu.popup({ window: this.window })
    })

    // Load the URL
    if (normalizedUrl === 'ghost://newtab') {
      view.webContents.loadURL('about:blank').catch(() => {})
    } else {
      view.webContents.loadURL(normalizedUrl).catch((e) => {
        if (e?.errno === -3 || e?.code === 'ERR_ABORTED') return
      })
    }

    // Notify UI
    this.sendToUI('tab:created', {
      id,
      title: 'New Tab',
      url: normalizedUrl,
      favicon: '',
      isLoading: true,
      canGoBack: false,
      canGoForward: false,
      isSecure: normalizedUrl.startsWith('https://'),
      loadProgress: 8,
      loadError: null,
      isSuspended: false
    })

    if (activate) this.switchTab(id)
    else {
      view.setVisible(false)
      this.window.contentView.removeChildView(view)
      this.sendToUI('tabs:state', this.getTabsState())
    }
    return id
  }

  getTab(id: string): ManagedTab | undefined {
    return this.tabs.get(id)
  }

  reorderTabs(fromIndex: number, toIndex: number): void {
    const entries = Array.from(this.tabs.entries())
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= entries.length ||
      toIndex >= entries.length ||
      fromIndex === toIndex
    )
      return
    const [moved] = entries.splice(fromIndex, 1)
    entries.splice(toIndex, 0, moved)
    this.tabs = new Map(entries)
  }

  getTabsState(): { tabs: any[]; activeTabId: string | null } {
    const serializedTabs = Array.from(this.tabs.values()).map((tab) => ({
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favicon: '',
      isLoading: tab.view.webContents.isLoading(),
      canGoBack: tab.view.webContents.navigationHistory.canGoBack(),
      canGoForward: tab.view.webContents.navigationHistory.canGoForward(),
      isSecure: tab.url.startsWith('https://'),
      isPinned: tab.isPinned,
      isMuted: tab.view.webContents.isAudioMuted(),
      lastAccessed: tab.lastAccessed,
      isSuspended: tab.isSuspended,
      loadProgress: tab.view.webContents.isLoading() ? 8 : 100,
      loadError: null
    }))
    return {
      tabs: serializedTabs,
      activeTabId: this.activeTabId
    }
  }

  hasWebContents(sender: any): boolean {
    if (!sender || typeof sender.id !== 'number') return false
    for (const tab of this.tabs.values()) {
      if (tab.view.webContents.id === sender.id) {
        return true
      }
    }
    return false
  }

  getTabByWebContentsId(wcId: number): ManagedTab | undefined {
    for (const tab of this.tabs.values()) {
      if (tab.view.webContents.id === wcId) return tab
    }
    return undefined
  }

  getActiveTab(): ManagedTab | undefined {
    return this.tabs.get(this.activeTabId || '')
  }

  closeTab(id: string): void {
    const tab = this.tabs.get(id)
    if (!tab) return

    this.recentlyClosed.unshift({ url: tab.url, title: tab.title })
    this.recentlyClosed = this.recentlyClosed.slice(0, 10)

    this.window.contentView.removeChildView(tab.view)
    tab.view.webContents.close()
    this.tabs.delete(id)

    if (this.activeTabId === id) {
      const remaining = Array.from(this.tabs.keys())
      if (remaining.length > 0) {
        this.switchTab(remaining[remaining.length - 1])
      } else {
        this.activeTabId = null
        this.createTab('ghost://newtab')
      }
    }

    if (this.splitSecondaryId === id) {
      this.splitMode = 'none'
      this.splitSecondaryId = null
      this.windowManager.handleResize()
    }

    this.sendToUI('tab:closed', id)
  }

  getTabIdFromWebContents(sender: Electron.WebContents): string | null {
    for (const [id, tab] of this.tabs.entries()) {
      if (tab.view.webContents === sender) {
        return id
      }
    }
    return null
  }

  switchTab(id: string): void {
    const tab = this.tabs.get(id)
    if (!tab) return

    this.activeTabId = id
    tab.lastAccessed = Date.now()

    if (tab.isSuspended) {
      tab.isSuspended = false
      tab.view.webContents.loadURL(tab.url)
      this.sendToUI('tab:updated', id, { isSuspended: false })
    }

    for (const [tabId, t] of this.tabs) {
      if (tabId === id || (this.splitMode !== 'none' && tabId === this.splitSecondaryId)) {
        if (!this.window.contentView.children.includes(t.view)) {
          this.window.contentView.addChildView(t.view)
        }
        t.view.setVisible(true)
      } else {
        t.view.setVisible(false)
        if (this.window.contentView.children.includes(t.view)) {
          this.window.contentView.removeChildView(t.view)
        }
      }
    }

    this.positionTabs()
    if (tab.url === 'ghost://newtab' || tab.url === 'about:blank') {
      this.uiView.webContents.focus()
    } else {
      tab.view.webContents.focus()
    }
  }

  navigateTo(id: string, url: string): void {
    const tab = this.tabs.get(id)
    if (!tab) return

    const normalizedUrl = this.normalizeUrl(url)
    tab.url = normalizedUrl
    tab.intendedUrl = normalizedUrl
    this.positionTabs()

    // Shift focus to the web page view immediately
    try {
      tab.view.webContents.focus()
    } catch {}

    // Notify UI immediately that the tab is navigating, which hides the new tab overlay
    this.sendToUI('tab:updated', id, {
      url: normalizedUrl,
      isLoading: true,
      loadProgress: 8,
      loadError: null
    })

    if (normalizedUrl === 'ghost://newtab') {
      tab.view.webContents.loadURL('about:blank')
    } else {
      tab.view.webContents.loadURL(normalizedUrl).catch((e) => {
        if (e?.errno === -3 || e?.code === 'ERR_ABORTED') return
      })
    }
  }

  goBack(id: string): void {
    const tab = this.tabs.get(id)
    if (tab && tab.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.goBack()
    }
  }

  goForward(id: string): void {
    const tab = this.tabs.get(id)
    if (tab && tab.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.goForward()
    }
  }

  reload(id: string): void {
    const tab = this.tabs.get(id)
    if (tab) {
      tab.view.webContents.reload()
    }
  }

  stop(id: string): void {
    const tab = this.tabs.get(id)
    if (!tab) return
    tab.view.webContents.stop()
  }

  hardReload(id: string): void {
    this.tabs.get(id)?.view.webContents.reloadIgnoringCache()
  }

  findInPage(id: string, text: string, forward = true, findNext = false): void {
    const tab = this.tabs.get(id)
    if (!tab || !text) return
    tab.view.webContents.findInPage(text, { forward, findNext })
  }

  stopFindInPage(
    id: string,
    action: 'clearSelection' | 'keepSelection' | 'activateSelection' = 'clearSelection'
  ): void {
    this.tabs.get(id)?.view.webContents.stopFindInPage(action)
  }

  setZoom(id: string, percent: number): void {
    const tab = this.tabs.get(id)
    if (!tab) return
    const clamped = Math.max(25, Math.min(500, Math.round(percent)))
    tab.view.webContents.setZoomFactor(clamped / 100)
    this.sendToUI('zoom:changed', clamped)
  }

  changeZoom(id: string, delta: number): void {
    const tab = this.tabs.get(id)
    if (!tab) return
    this.setZoom(id, Math.round(tab.view.webContents.getZoomFactor() * 100) + delta)
  }

  printPage(id: string): void {
    const tab = this.tabs.get(id)
    if (!tab) return
    tab.view.webContents.print({ printBackground: true }, () => {})
  }

  async savePage(id: string): Promise<void> {
    const tab = this.tabs.get(id)
    if (!tab) return
    const safeTitle = (tab.title || 'page').replace(/[<>:"/\\|?*]+/g, '_')
    const result = await dialog.showSaveDialog({
      title: 'Save page',
      defaultPath: `${safeTitle}.html`,
      filters: [{ name: 'Web page, complete', extensions: ['html'] }]
    })
    if (!result.canceled && result.filePath) {
      await tab.view.webContents.savePage(result.filePath, 'HTMLComplete')
    }
  }

  muteTab(id: string, mute: boolean): void {
    const tab = this.tabs.get(id)
    if (tab) {
      tab.view.webContents.setAudioMuted(mute)
    }
  }

  setPinned(id: string, pinned: boolean): void {
    const tab = this.tabs.get(id)
    if (!tab) return
    tab.isPinned = pinned
    const entries = Array.from(this.tabs.entries()).filter(([tabId]) => tabId !== id)
    const firstUnpinned = entries.findIndex(([, item]) => !item.isPinned)
    const index = pinned ? (firstUnpinned < 0 ? entries.length : firstUnpinned) : entries.length
    entries.splice(index, 0, [id, tab])
    this.tabs = new Map(entries)
    this.sendToUI('tabs:state', this.getTabsState())
  }

  setSplitView(
    mode: 'none' | 'horizontal' | 'vertical',
    _primaryId: string,
    secondaryId: string | null
  ): void {
    this.splitMode = mode
    this.splitSecondaryId = secondaryId

    if (this.activeTabId) {
      this.switchTab(this.activeTabId)
    }
  }

  positionTabs(): void {
    const sidebarWidth = this.windowManager.getSidebarWidth()
    const toolbarHeight = 96 // TopTabBar (44px) + Toolbar (52px)
    const bounds = this.window.getContentBounds()

    const contentX = sidebarWidth
    const contentY = toolbarHeight
    const darkRoomWidth =
      this.overlayMode === 'darkroom' ? Math.min(620, Math.floor(bounds.width * 0.46)) : 0
    const contentWidth = bounds.width - sidebarWidth - darkRoomWidth
    const contentHeight = bounds.height - toolbarHeight

    if (this.overlayMode === 'full') {
      // Hide active tabs by moving them off-screen when a UI overlay is open
      this.tabs.forEach((tab) => {
        tab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
      })
      return
    }

    if (this.splitMode === 'none' || !this.splitSecondaryId) {
      if (this.activeTabId) {
        const tab = this.tabs.get(this.activeTabId)
        if (tab) {
          if (tab.url === 'ghost://newtab' || tab.url === 'about:blank') {
            tab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
          } else {
            // Ensure the tab view is at the top of window contentView children stack
            if (
              this.window.contentView.children.indexOf(tab.view) !==
              this.window.contentView.children.length - 1
            ) {
              this.window.contentView.addChildView(tab.view)
            }
            tab.view.setBounds({
              x: contentX,
              y: contentY,
              width: Math.max(contentWidth, 100),
              height: Math.max(contentHeight, 100)
            })
          }
        }
      }
    } else {
      const primaryTab = this.activeTabId ? this.tabs.get(this.activeTabId) : null
      const secondaryTab = this.tabs.get(this.splitSecondaryId)

      if (this.splitMode === 'vertical') {
        const halfWidth = Math.floor(contentWidth / 2)
        if (primaryTab) {
          if (primaryTab.url === 'ghost://newtab' || primaryTab.url === 'about:blank') {
            primaryTab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
          } else {
            if (
              this.window.contentView.children.indexOf(primaryTab.view) !==
              this.window.contentView.children.length - 1
            ) {
              this.window.contentView.addChildView(primaryTab.view)
            }
            primaryTab.view.setBounds({
              x: contentX,
              y: contentY,
              width: halfWidth - 1,
              height: Math.max(contentHeight, 100)
            })
          }
        }
        if (secondaryTab) {
          if (secondaryTab.url === 'ghost://newtab' || secondaryTab.url === 'about:blank') {
            secondaryTab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
          } else {
            if (
              this.window.contentView.children.indexOf(secondaryTab.view) !==
              this.window.contentView.children.length - 1
            ) {
              this.window.contentView.addChildView(secondaryTab.view)
            }
            secondaryTab.view.setBounds({
              x: contentX + halfWidth + 1,
              y: contentY,
              width: contentWidth - halfWidth - 1,
              height: Math.max(contentHeight, 100)
            })
          }
        }
      } else {
        const halfHeight = Math.floor(contentHeight / 2)
        if (primaryTab) {
          if (primaryTab.url === 'ghost://newtab' || primaryTab.url === 'about:blank') {
            primaryTab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
          } else {
            if (
              this.window.contentView.children.indexOf(primaryTab.view) !==
              this.window.contentView.children.length - 1
            ) {
              this.window.contentView.addChildView(primaryTab.view)
            }
            primaryTab.view.setBounds({
              x: contentX,
              y: contentY,
              width: Math.max(contentWidth, 100),
              height: halfHeight - 1
            })
          }
        }
        if (secondaryTab) {
          if (secondaryTab.url === 'ghost://newtab' || secondaryTab.url === 'about:blank') {
            secondaryTab.view.setBounds({ x: -9999, y: -9999, width: 0, height: 0 })
          } else {
            if (
              this.window.contentView.children.indexOf(secondaryTab.view) !==
              this.window.contentView.children.length - 1
            ) {
              this.window.contentView.addChildView(secondaryTab.view)
            }
            secondaryTab.view.setBounds({
              x: contentX,
              y: contentY + halfHeight + 1,
              width: Math.max(contentWidth, 100),
              height: contentHeight - halfHeight - 1
            })
          }
        }
      }
    }
  }

  setOverlayActive(mode: 'none' | 'full' | 'darkroom'): void {
    if (this.overlayMode === mode) return
    this.overlayMode = mode
    this.positionTabs()
  }

  private normalizeUrl(url: string): string {
    if (url === 'ghost://newtab' || url === 'about:blank') return url
    if (/^(https?|ghost|data|blob):/i.test(url)) return url
    if (/^[^\s]+\.[^\s]+$/.test(url) && !url.includes(' ')) {
      // Automatically use GhostProtocol for Web3 domains
      if (url.endsWith('.eth') || url.includes('.eth/')) {
        return `ghost://${url}`
      }
      return `https://${url}`
    }
    return `https://www.google.com/search?q=${encodeURIComponent(url)}`
  }

  private sendToUI(channel: string, ...args: unknown[]): void {
    try {
      this.uiView.webContents.send(channel, ...args)
    } catch {}
  }

  private startSuspensionMonitor(): void {
    setInterval(() => {
      const now = Date.now()
      const SUSPEND_THRESHOLD = 5 * 60 * 1000

      for (const [id, tab] of this.tabs) {
        if (
          id === this.activeTabId ||
          id === this.splitSecondaryId ||
          tab.isSuspended ||
          tab.isPinned ||
          tab.view.webContents.isCurrentlyAudible()
        )
          continue

        if (now - tab.lastAccessed > SUSPEND_THRESHOLD) {
          this.suspendTab(id)
        }
      }
    }, 60000)
  }

  private suspendTab(id: string): void {
    const tab = this.tabs.get(id)
    if (!tab || tab.isSuspended) return

    tab.isSuspended = true
    tab.view.webContents.loadURL('about:blank')
    this.sendToUI('tab:updated', id, { isSuspended: true })
  }
}
