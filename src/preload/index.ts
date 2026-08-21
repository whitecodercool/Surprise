import { contextBridge, ipcRenderer } from 'electron'

const api = {
  // Tab management
  createTab: (url: string): Promise<string> => ipcRenderer.invoke('tab:create', url),
  getTabs: (): Promise<{ tabs: any[]; activeTabId: string | null }> =>
    ipcRenderer.invoke('tabs:get'),
  getTabPreview: (id: string): Promise<string | null> => ipcRenderer.invoke('tab:preview', id),
  closeTab: (id: string): void => ipcRenderer.send('tab:close', id),
  switchTab: (id: string): void => ipcRenderer.send('tab:switch', id),
  reorderTabs: (fromIndex: number, toIndex: number): void =>
    ipcRenderer.send('tabs:reorder', fromIndex, toIndex),
  navigateTo: (id: string, url: string): void => ipcRenderer.send('tab:navigate', id, url),
  goBack: (id: string): void => ipcRenderer.send('tab:back', id),
  goForward: (id: string): void => ipcRenderer.send('tab:forward', id),
  reload: (id: string): void => ipcRenderer.send('tab:reload', id),
  stop: (id: string): void => ipcRenderer.send('tab:stop', id),
  hardReload: (id: string): void => ipcRenderer.send('tab:hard-reload', id),
  findInPage: (id: string, text: string, forward = true, findNext = false): void =>
    ipcRenderer.send('tab:find', id, text, forward, findNext),
  stopFindInPage: (id: string, action = 'clearSelection'): void =>
    ipcRenderer.send('tab:stop-find', id, action),
  setZoom: (id: string, percent: number): void => ipcRenderer.send('tab:set-zoom', id, percent),
  printPage: (id: string): void => ipcRenderer.send('tab:print', id),
  savePage: (id: string): void => ipcRenderer.send('tab:save-page', id),
  muteTab: (id: string): void => ipcRenderer.send('tab:mute', id),
  unmuteTab: (id: string): void => ipcRenderer.send('tab:unmute', id),
  pinTab: (id: string): void => ipcRenderer.send('tab:pin', id),
  unpinTab: (id: string): void => ipcRenderer.send('tab:unpin', id),

  // Split view
  toggleSplitView: (mode: string, primaryId: string, secondaryId: string | null): void =>
    ipcRenderer.send('split:toggle', mode, primaryId, secondaryId),

  // Sidebar
  updateSidebarWidth: (width: number): void => ipcRenderer.send('sidebar:width', width),

  // Overlay
  setOverlayActive: (mode: 'none' | 'full' | 'darkroom' | boolean): void =>
    ipcRenderer.send('overlay:active', mode),

  // Tab events from main process
  onTabCreated: (callback: (_tab: unknown) => void): void => {
    ipcRenderer.removeAllListeners('tab:created')
    ipcRenderer.on('tab:created', (_event, tab) => callback(tab))
  },
  onTabUpdated: (callback: (_id: string, _updates: unknown) => void): void => {
    ipcRenderer.removeAllListeners('tab:updated')
    ipcRenderer.on('tab:updated', (_event, id, updates) => callback(id, updates))
  },
  onTabClosed: (callback: (_id: string) => void): void => {
    ipcRenderer.removeAllListeners('tab:closed')
    ipcRenderer.on('tab:closed', (_event, id) => callback(id))
  },
  onTabsState: (callback: (_state: unknown) => void): void => {
    ipcRenderer.removeAllListeners('tabs:state')
    ipcRenderer.on('tabs:state', (_event, state) => callback(state))
  },
  onFocusAddress: (callback: () => void): void => {
    ipcRenderer.removeAllListeners('address:focus')
    ipcRenderer.on('address:focus', callback)
  },
  onFindOpen: (callback: () => void): void => {
    ipcRenderer.removeAllListeners('find:open')
    ipcRenderer.on('find:open', callback)
  },
  onFindResult: (callback: (_result: unknown) => void): void => {
    ipcRenderer.removeAllListeners('find:result')
    ipcRenderer.on('find:result', (_event, result) => callback(result))
  },
  onZoomChanged: (callback: (_percent: number) => void): void => {
    ipcRenderer.removeAllListeners('zoom:changed')
    ipcRenderer.on('zoom:changed', (_event, percent) => callback(percent))
  },

  // Window controls
  minimizeWindow: (): void => ipcRenderer.send('window:minimize'),
  maximizeWindow: (): void => ipcRenderer.send('window:maximize'),
  closeWindow: (): void => ipcRenderer.send('window:close'),

  // Performance
  getStartupMetrics: (): Promise<number> => ipcRenderer.invoke('app:get-startup-metrics'),
  getGhostId: (): Promise<string> => ipcRenderer.invoke('app:get-ghost-id'),
  onMemoryMetrics: (callback: (_memory: unknown) => void): void => {
    ipcRenderer.removeAllListeners('app:memory-metrics')
    ipcRenderer.on('app:memory-metrics', (_event, memory) => callback(memory))
  },

  // ─── GhostStack API ───
  ghoststackGetStatus: (): Promise<any> => ipcRenderer.invoke('ghoststack:get-status'),
  ghoststackGetSettings: (): Promise<any> => ipcRenderer.invoke('ghoststack:get-settings'),
  ghoststackUpdateSettings: (settings: any): void =>
    ipcRenderer.send('ghoststack:update-settings', settings),
  ghoststackRescanNetwork: (): Promise<any> => ipcRenderer.invoke('ghoststack:rescan-network'),
  ghoststackGetNetworkEnv: (): Promise<any> => ipcRenderer.invoke('ghoststack:get-network-env'),
  onGhoststackStatusChanged: (callback: (_status: any) => void): void => {
    ipcRenderer.removeAllListeners('ghoststack:status-changed')
    ipcRenderer.on('ghoststack:status-changed', (_event, status) => callback(status))
  },
  onGhoststackToast: (callback: (_data: any) => void): void => {
    ipcRenderer.removeAllListeners('ghoststack:toast')
    ipcRenderer.on('ghoststack:toast', (_event, data) => callback(data))
  },
  onGhoststackLogEntry: (callback: (_log: any) => void): void => {
    ipcRenderer.on('ghoststack:log-entry', (_event, log) => callback(log))
  },

  // GhostStack Privacy
  ghoststackGetPrivacySettings: (): Promise<any> =>
    ipcRenderer.invoke('ghoststack:get-privacy-settings'),
  ghoststackUpdatePrivacySettings: (settings: any): void =>
    ipcRenderer.send('ghoststack:update-privacy-settings', settings),
  ghoststackSetPrivacyLevel: (level: string): void =>
    ipcRenderer.send('ghoststack:set-privacy-level', level),
  ghoststackTestFingerprint: (): Promise<any> => ipcRenderer.invoke('ghoststack:test-fingerprint'),
  ghoststackClearAllData: (): void => ipcRenderer.send('ghoststack:clear-all-data'),

  // GhostStack Blocking
  ghoststackGetBlockingStats: (): Promise<any> =>
    ipcRenderer.invoke('ghoststack:get-blocking-stats'),
  ghoststackGetBlockingSettings: (): Promise<any> =>
    ipcRenderer.invoke('ghoststack:get-blocking-settings'),
  ghoststackUpdateBlockingSettings: (settings: any): void =>
    ipcRenderer.send('ghoststack:update-blocking-settings', settings),
  ghoststackAddAllowlist: (domain: string): void =>
    ipcRenderer.send('ghoststack:add-allowlist', domain),
  ghoststackRemoveAllowlist: (domain: string): void =>
    ipcRenderer.send('ghoststack:remove-allowlist', domain),
  ghoststackGetAllowlist: (): Promise<string[]> => ipcRenderer.invoke('ghoststack:get-allowlist'),

  // GhostStack DNS
  ghoststackGetDNSSettings: (): Promise<any> => ipcRenderer.invoke('ghoststack:get-dns-settings'),
  ghoststackUpdateDNSSettings: (settings: any): void =>
    ipcRenderer.send('ghoststack:update-dns-settings', settings),
  ghoststackFlushDNSCache: (): Promise<boolean> => ipcRenderer.invoke('ghoststack:flush-dns-cache'),
  ghoststackDNSLeakTest: (): Promise<any> => ipcRenderer.invoke('ghoststack:dns-leak-test'),

  // ── Dark Room ──
  darkroomGetConfig: (): Promise<any> => ipcRenderer.invoke('darkroom:get-config'),
  darkroomStart: (): Promise<any> => ipcRenderer.invoke('darkroom:start'),
  darkroomStop: (): Promise<boolean> => ipcRenderer.invoke('darkroom:stop'),
  darkroomFocusUI: (): void => ipcRenderer.send('darkroom:focus-ui'),
  onDarkroomTorStatus: (cb: (_data: any) => void): void => {
    ipcRenderer.removeAllListeners('darkroom:tor-status')
    ipcRenderer.on('darkroom:tor-status', (_e, data) => cb(data))
  },

  // ── Context Menus ──
  showKebabMenu: (currentTheme: string): void => ipcRenderer.send('menu:kebab:show', currentTheme),
  onMenuAction: (callback: (action: string) => void): void => {
    ipcRenderer.removeAllListeners('menu:action')
    ipcRenderer.on('menu:action', (_event, action) => callback(action))
  },
  onThemeChange: (callback: (theme: string) => void): void => {
    ipcRenderer.removeAllListeners('menu:theme-change')
    ipcRenderer.on('menu:theme-change', (_event, theme) => callback(theme))
  },

  // Auto Updater
  onUpdaterAvailable: (callback: (info: any) => void): void => {
    ipcRenderer.removeAllListeners('updater:available')
    ipcRenderer.on('updater:available', (_event, info) => callback(info))
  },
  onUpdaterProgress: (callback: (data: any) => void): void => {
    ipcRenderer.removeAllListeners('updater:progress')
    ipcRenderer.on('updater:progress', (_event, data) => callback(data))
  },
  onUpdaterDownloaded: (callback: () => void): void => {
    ipcRenderer.removeAllListeners('updater:downloaded')
    ipcRenderer.on('updater:downloaded', () => callback())
  },
  onUpdaterError: (callback: (err: string) => void): void => {
    ipcRenderer.removeAllListeners('updater:error')
    ipcRenderer.on('updater:error', (_event, err) => callback(err))
  },
  checkUpdates: (): void => ipcRenderer.send('updater:check')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore -- fallback for non-isolated development renderers
  window.api = api
}
