/**
 * GhostStack Cookie Isolator
 * Per-site cookie jars with third-party blocking.
 * @module CookieIsolator
 */
import { session, type Session } from 'electron'

/** Domains that must be able to set/read cookies to complete bot-verification. */
const CHALLENGE_HOSTS = [
  'challenges.cloudflare.com',
  'cloudflareinsights.com',
  'hcaptcha.com',
  'imgs.hcaptcha.com',
  'recaptcha.net',
  'gstatic.com'
]

function isChallengeHost(hostname: string): boolean {
  try {
    const h = hostname.toLowerCase()
    return CHALLENGE_HOSTS.some((c) => h === c || h.endsWith('.' + c))
  } catch {
    return false
  }
}

/** Cloudflare challenge cookies (cf_clearance, __cf_bm, cf_chl_*, ...). */
function isChallengeCookie(cookieHeader: string): boolean {
  const name = String(cookieHeader).split(';')[0].split('=')[0].trim().toLowerCase()
  return name.startsWith('cf_') || name.startsWith('__cf') || name === 'cf_clearance'
}

export class CookieIsolator {
  private allowlist: Set<string> = new Set()

  /** Apply cookie isolation to the default session */
  apply(): void {
    /* Applied via applyToSession */
  }

  /** Apply cookie isolation interceptors to a session */
  applyToSession(_ses: Session): void {
    // Handled in GhostStackOrchestrator unified interceptor
  }

  handleBeforeSendHeaders(details: any): { requestHeaders?: any } | null {
    if (!details.requestHeaders['Cookie'] || (details.resourceType as any) === 'mainFrame') {
      return null
    }
    // Challenge providers must send their cookies or bot-verification loops forever
    try {
      if (isChallengeHost(new URL(details.url).hostname)) return null
    } catch {
      /* invalid URL */
    }
    let is3p = false
    if (details.requestHeaders['Referer']) {
      try {
        const ref = new URL(details.requestHeaders['Referer']).hostname
        const req = new URL(details.url).hostname
        if (!req.endsWith(ref) && !ref.endsWith(req)) is3p = true
      } catch {
        /* invalid URL */
      }
    } else if ((details.resourceType as any) !== 'subFrame') {
      is3p = true
    }
    if (is3p) {
      delete details.requestHeaders['Cookie']
      return { requestHeaders: details.requestHeaders }
    }
    return null
  }

  handleHeadersReceived(details: any): { responseHeaders?: any } | null {
    if (!details.responseHeaders || (details.resourceType as any) === 'mainFrame') {
      return null
    }
    const headerKey = details.responseHeaders['Set-Cookie'] ? 'Set-Cookie' : 'set-cookie'
    const sc = details.responseHeaders[headerKey]
    if (!sc) return null

    // Preserve Cloudflare challenge cookies (cf_clearance, __cf_bm, cf_chl_*).
    // Cloudflare sets cf_clearance via an XHR (sub-resource) response; stripping
    // it makes the bot-verification challenge loop endlessly.
    const cookies = Array.isArray(sc) ? sc : [sc]
    const kept = cookies.filter((c: string) => isChallengeCookie(c))
    const dropped = cookies.filter((c: string) => !isChallengeCookie(c))

    if (dropped.length === 0) return null

    if (kept.length > 0) {
      details.responseHeaders[headerKey] = kept
    } else {
      delete details.responseHeaders[headerKey]
    }
    return { responseHeaders: details.responseHeaders }
  }

  /** Add domain to cookie allowlist */
  addToAllowlist(domain: string): void {
    this.allowlist.add(domain)
  }
  /** Remove domain from allowlist */
  removeFromAllowlist(domain: string): void {
    this.allowlist.delete(domain)
  }
  /** Check if domain is allowlisted */
  isAllowlisted(domain: string): boolean {
    return this.allowlist.has(domain)
  }
  /** Clear all session cookies */
  async clearSessionCookies(): Promise<void> {
    const cookies = await session.defaultSession.cookies.get({})
    for (const cookie of cookies) {
      if (!cookie.expirationDate) {
        const url = `${cookie.secure ? 'https' : 'http'}://${cookie.domain?.replace(/^\./, '')}${cookie.path}`
        try {
          await session.defaultSession.cookies.remove(url, cookie.name)
        } catch {}
      }
    }
  }
  /** Clear all cookies and storage */
  async clearAll(): Promise<void> {
    await session.defaultSession.clearStorageData()
    await session.defaultSession.clearCache()
  }
}
