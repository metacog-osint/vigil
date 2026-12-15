/**
 * The first path segment of every signed-in route in App.jsx (ideas#300).
 *
 * A visitor who has not signed in and opens one of these (a shared link,
 * or a reload that drops demo mode) goes to the landing page, as before.
 * Any other unknown address shows the Not found page. A test checks this
 * list against the routes in App.jsx, so add a section here with its route.
 */
export const APP_SECTIONS = new Set([
  'actors',
  'advanced-search',
  'advisories',
  'alerts',
  'api-docs',
  'assets',
  'attack-chains',
  'audit-logs',
  'benchmarks',
  'bulk-search',
  'chat',
  'compare',
  'contested-claims',
  'custom-iocs',
  'dashboard',
  'disclosures',
  'events',
  'financial-crime',
  'geographic-analysis',
  'help',
  'incidents',
  'investigations',
  'iocs',
  'ops',
  'patterns',
  'ransom-payments',
  'ransomware',
  'reports',
  'research',
  'review',
  'sanctions',
  'settings',
  'status',
  'techniques',
  'threat-hunts',
  'trends',
  'upper-midwest',
  'vendors',
  'vulnerabilities',
  'watchlists',
  'webhooks',
])

/**
 * Sections that open without an account. Each is also a signed-in section,
 * where it shows the full page.
 */
export const OPEN_SECTIONS = new Set([
  'actors',
  'events',
  'incidents',
  'iocs',
  'ransomware',
  'trends',
  'vulnerabilities',
])

/**
 * The first path segment of every public route in App.jsx, other than the
 * landing page at "/". A test checks this list against App.jsx too.
 */
export const PUBLIC_SECTIONS = new Set([
  'auth',
  'coverage',
  'login',
  'privacy',
  'register',
  'sources',
  'terms',
  ...OPEN_SECTIONS,
])

/**
 * Sections whose route has nothing below it and whose folder also holds
 * built files: Vite writes the bundle to /assets/, so only the Assets page
 * itself is a route, and a missing file under it is a 404, not the app.
 */
export const EXACT_SECTIONS = new Set(['assets'])

/**
 * The `source` of each page rewrite in vercel.json: only an address whose
 * first segment is a route gets the app with a 200. Any other address falls
 * through to dist/404.html, which Vercel serves with a 404 status. A test
 * holds vercel.json to these strings, so a new route cannot be left out.
 */
export function routeRewriteSources() {
  const sections = [...new Set([...PUBLIC_SECTIONS, ...APP_SECTIONS])].sort()
  const open = sections.filter((s) => !EXACT_SECTIONS.has(s))
  const exact = sections.filter((s) => EXACT_SECTIONS.has(s))
  return [`/(${exact.join('|')})(/)?`, `/(${open.join('|')})(/.*)?`]
}

/** True when a logged-out visitor on this path should go to the landing page. */
export function isAppSection(pathname) {
  const section = (pathname || '').split('/')[1] || ''
  return APP_SECTIONS.has(section) && !OPEN_SECTIONS.has(section)
}
