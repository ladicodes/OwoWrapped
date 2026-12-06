/**
 * Optional, consent-based Vercel Web Analytics.
 *  - Nothing loads until the visitor accepts.
 *  - Only page views of public pages are sent; the URL is reduced to origin + path.
 *  - While a statement is being imported, analysed or shown, every event is dropped.
 *  - No custom events are ever sent, so no financial data can enter analytics.
 * The consent choice itself (not financial data) is stored in localStorage.
 */
import { inject } from '@vercel/analytics'

const KEY = 'owowrapped.analytics-consent'
let suspended = false
let injected = false

export type Consent = 'granted' | 'denied' | null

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

/** Called by the app whenever it enters or leaves statement processing / results. */
export function setAnalyticsSuspended(v: boolean) {
  suspended = v
}

const PUBLIC_PATHS = ['/', '/privacy', '/methodology']

/**
 * Pure filter applied to every analytics event (exported for tests).
 * Drops everything unless consent is granted, the app is not showing financial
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
  if (injected || !import.meta.env.PROD || getConsent() !== 'granted') return
  injected = true
  inject({
    mode: 'production',
    // Re-reads consent on every event, so withdrawing consent stops sending immediately.
    beforeSend: (event) => filterAnalyticsEvent(event, { suspended, consent: getConsent() }),
  })
}
