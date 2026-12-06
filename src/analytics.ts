/**
 * Privacy-preserving Vercel Web Analytics (anonymous page views only).
 *  - Cookieless page views of public pages; the URL is reduced to origin + path.
 *  - On by default where that is generally permitted. Off by default (opt-in on the privacy
 *    page) for visitors whose time zone is in Europe, where prior consent is commonly
 *    required. The time zone is read locally and never sent anywhere.
 *  - Browser opt-out signals (Global Privacy Control, Do Not Track) always turn it off.
 *  - While a statement is being imported, analysed or shown, every event is dropped.
 *  - No custom events are ever sent, so no financial data can enter analytics.
 * Only an explicit choice made on the privacy page is stored in localStorage.
 */
import { inject } from '@vercel/analytics'

const KEY = 'owowrapped.analytics-consent'
let suspended = false
let injected = false

export type Consent = 'granted' | 'denied' | null

/** The visitor's explicit choice, if they made one on the privacy page. */
export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

export function setConsent(c: 'granted' | 'denied') {
  try {
    localStorage.setItem(KEY, c)
  } catch {
    /* storage unavailable: choice lasts for this visit only */
  }
  if (c === 'granted') startAnalytics()
}

/** Global Privacy Control or Do Not Track is switched on in the browser. */
export function hasOptOutSignal(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1'
}

/** Europe (EU/EEA, UK, Switzerland): analytics is opt-in. Read from the local time zone only. */
export function consentRequired(timeZone = localTimeZone()): boolean {
  return /^Europe\//.test(timeZone) || /^Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)$/.test(timeZone)
}

function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
  } catch {
    return ''
  }
}

export type AnalyticsReason = 'chosen-on' | 'chosen-off' | 'browser-signal' | 'opt-in-region' | 'default-on'

/** Whether anonymous page views may be counted right now, and why. */
export function analyticsStatus(): { on: boolean; reason: AnalyticsReason } {
  const c = getConsent()
  if (c === 'denied') return { on: false, reason: 'chosen-off' }
  if (hasOptOutSignal()) return { on: false, reason: 'browser-signal' }
  if (c === 'granted') return { on: true, reason: 'chosen-on' }
  if (consentRequired()) return { on: false, reason: 'opt-in-region' }
  return { on: true, reason: 'default-on' }
}

/** Called by the app whenever it enters or leaves statement processing / results. */
export function setAnalyticsSuspended(v: boolean) {
  suspended = v
}

const PUBLIC_PATHS = ['/', '/privacy', '/methodology']

/**
 * Pure filter applied to every analytics event (exported for tests).
 * Drops everything unless analytics is allowed, the app is not showing financial
 * views, the event is a page view, and the path is a public page. Query strings
 * and hashes are always removed.
 */
export function filterAnalyticsEvent<E extends { type: string; url: string }>(event: E, state: { suspended: boolean; consent: Consent }): E | null {
  if (state.consent !== 'granted' || state.suspended || event.type !== 'pageview') return null
  let url: URL
  try {
    url = new URL(event.url)
  } catch {
    return null
  }
  if (!PUBLIC_PATHS.includes(url.pathname)) return null
  return { ...event, url: url.origin + url.pathname }
}

export function startAnalytics() {
  if (injected || !import.meta.env.PROD || !analyticsStatus().on) return
  injected = true
  inject({
    mode: 'production',
    // Re-checks the status on every event, so turning analytics off stops sending immediately.
    beforeSend: (event) => filterAnalyticsEvent(event, { suspended, consent: analyticsStatus().on ? 'granted' : 'denied' }),
  })
}
