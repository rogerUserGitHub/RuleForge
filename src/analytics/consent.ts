/**
 * Google Analytics 4, loaded only after the visitor accepts the cookie banner.
 *
 * - Measurement ID comes from VITE_GA_MEASUREMENT_ID (set it in Netlify → Site configuration →
 *   Environment variables, or in a local .env). Empty or the placeholder = no banner, no tracking.
 * - Never part of the offline file (main.tsx only imports this module in the online build).
 * - GA gets page views only: page_location is sent without the #fragment or ?query, so share
 *   links (#c=…) and anything else in the URL never reach Google. Nothing typed into the app is
 *   sent; the builder keeps all its state in memory and localStorage.
 * - Plain DOM, no React: the static pages (guide, hash modes, FAQ) use it too.
 */

export const GA_PLACEHOLDER = 'G-XXXXXXXXXX'
const CONSENT_KEY = 'ruleforge:consent:v1'
type Consent = 'granted' | 'denied'

declare global {
  interface Window {
    dataLayer: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/** A real GA4 measurement ID, or null when unset / still the placeholder. */
export function measurementId(raw: string | undefined): string | null {
  const id = (raw ?? '').trim().toUpperCase()
  return /^G-[A-Z0-9]{4,}$/.test(id) && id !== GA_PLACEHOLDER ? id : null
}

/** The page address without #fragment and ?query (what we tell GA). */
export function cleanLocation(href: string): string {
  const u = new URL(href)
  return u.origin + u.pathname
}

function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

function writeConsent(v: Consent): void {
  try {
    localStorage.setItem(CONSENT_KEY, v)
  } catch {
    /* storage blocked: the banner will ask again next visit */
  }
}

let loaded = false

function loadGa(id: string): void {
  ;(window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = false
  if (loaded) return
  loaded = true
  window.dataLayer = window.dataLayer || []
  // gtag.js expects the real `arguments` object, not an array.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', id, { page_location: cleanLocation(location.href) })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
  document.head.append(s)
}

/** Stop GA and remove its cookies (after "Decline" following an earlier "Accept"). */
function stopGa(id: string): void {
  ;(window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = true
  const host = location.hostname
  const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`]
  for (const c of document.cookie.split(';')) {
    const name = c.split('=')[0]!.trim()
    if (!name.startsWith('_ga')) continue
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ''}`
    }
  }
}

function hideBanner(): void {
  document.getElementById('rf-cookie-banner')?.remove()
}

function showBanner(id: string): void {
  if (document.getElementById('rf-cookie-banner')) return
  const el = document.createElement('section')
  el.id = 'rf-cookie-banner'
  el.className = 'cookie-banner'
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-labelledby', 'rf-cookie-title')
  el.innerHTML = `
    <div class="cookie-text">
      <h2 id="rf-cookie-title">Cookies</h2>
      <p>May RuleForge use Google Analytics to count visits? It sets cookies and sends page views to Google.
      Your hashes, words and commands never leave your browser either way.</p>
    </div>
    <div class="cookie-actions">
      <button type="button" class="btn" data-consent="denied">Decline</button>
      <button type="button" class="btn btn-primary" data-consent="granted">Accept</button>
    </div>`
  el.addEventListener('click', (e) => {
    const choice = (e.target as HTMLElement).closest<HTMLElement>('[data-consent]')?.dataset.consent
    if (choice !== 'granted' && choice !== 'denied') return
    writeConsent(choice)
    if (choice === 'granted') loadGa(id)
    else stopGa(id)
    hideBanner()
  })
  document.body.append(el)
}

export function initConsent(rawId: string | undefined): void {
  const id = measurementId(rawId)
  if (!id) return
  // CSS shows the footers' "Cookie settings" buttons only when this flag is set.
  document.documentElement.dataset.analytics = 'on'
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-cookie-settings]')) showBanner(id)
  })

  const consent = readConsent()
  if (consent === 'granted') loadGa(id)
  else if (consent === null) showBanner(id)
}
