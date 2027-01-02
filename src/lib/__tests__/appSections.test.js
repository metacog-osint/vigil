/**
 * APP_SECTIONS must name the first segment of every signed-in route in
 * App.jsx, or a logged-out visitor on that page gets Not found instead of
 * the landing page (ideas#300).
 *
 * The same lists decide which addresses vercel.json rewrites to the app.
 * Every other address is answered with a 404 status, so a route missing
 * from vercel.json would break on reload and on a shared link.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  APP_SECTIONS,
  EXACT_SECTIONS,
  OPEN_SECTIONS,
  PUBLIC_SECTIONS,
  isAppSection,
  routeRewriteSources,
} from '../appSections'
import { notFoundHtml } from '../../../scripts/lib/notFoundPage.mjs'

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8')
const app = read('src/App.jsx')
const start = app.indexOf('function ProtectedApp')
const protectedSrc = app.slice(start, app.indexOf('function AppContent', start))
const publicStart = app.indexOf('function PublicLayout')
const publicSrc = app.slice(publicStart, start)
// Public routes also exist in the signed-in layout, and the sign-in paths redirect there.
const NOT_SECTIONS = new Set([
  '',
  'auth',
  'login',
  'register',
  'sources',
  'coverage',
  'surge-evaluation',
])
const sectionsIn = (src) => new Set([...src.matchAll(/path="\/([^/"?]*)/g)].map((m) => m[1]))

describe('APP_SECTIONS', () => {
  it('lists every signed-in route section', () => {
    expect(start).toBeGreaterThan(-1)
    const sections = new Set([...sectionsIn(protectedSrc)].filter((s) => !NOT_SECTIONS.has(s)))
    expect(sections.size).toBeGreaterThan(30)
    expect([...sections].filter((s) => !APP_SECTIONS.has(s))).toEqual([])
    expect([...APP_SECTIONS].filter((s) => !sections.has(s))).toEqual([])
  })

  it('matches on the first segment only', () => {
    expect(isAppSection('/techniques')).toBe(true)
    expect(isAppSection('/review/reading')).toBe(true)
    expect(isAppSection('/no-such-page')).toBe(false)
    expect(isAppSection('/')).toBe(false)
    expect(isAppSection('')).toBe(false)
  })

  it('sends the address sign-in lands on to the dashboard', () => {
    expect(read('src/pages/Auth.jsx')).toContain('/dashboard')
    expect(protectedSrc).toMatch(/path="\/dashboard" element=\{<Navigate to="\/" replace \/>\}/)
    expect(isAppSection('/dashboard')).toBe(true)
  })
})

describe('OPEN_SECTIONS', () => {
  it('are signed-in sections too, and open without an account', () => {
    for (const section of OPEN_SECTIONS) {
      expect(APP_SECTIONS.has(section), section).toBe(true)
      expect(PUBLIC_SECTIONS.has(section), section).toBe(true)
    }
    expect([...OPEN_SECTIONS].sort()).toEqual([
      'actors',
      'events',
      'incidents',
      'iocs',
      'ransomware',
      'trends',
      'vulnerabilities',
    ])
  })

  it('do not send a visitor to the landing page', () => {
    expect(isAppSection('/actors')).toBe(false)
    expect(isAppSection('/actors/lockbit')).toBe(false)
    expect(isAppSection('/events')).toBe(false)
    expect(isAppSection('/watchlists')).toBe(true)
  })
})

describe('PUBLIC_SECTIONS', () => {
  it('lists every public route section', () => {
    expect(publicStart).toBeGreaterThan(-1)
    expect(publicStart).toBeLessThan(start)
    const sections = [...sectionsIn(publicSrc)].filter((s) => s !== '')
    expect(sections.sort()).toEqual([...PUBLIC_SECTIONS].sort())
  })
})

describe('page rewrites in vercel.json', () => {
  const rewrites = JSON.parse(read('vercel.json')).rewrites
  // Vercel reads a source as a whole-path pattern; these sources use only groups a RegExp reads the same way.
  const patterns = rewrites.map((r) => new RegExp(`^${r.source}$`))
  const servesApp = (path) => patterns.some((re) => re.test(path))

  it('are the ones the route lists give, and nothing else', () => {
    expect(rewrites.map((r) => r.source)).toEqual(routeRewriteSources())
    expect(rewrites.every((r) => r.destination === '/index.html')).toBe(true)
  })

  it('name every route in App.jsx', () => {
    const routed = [...sectionsIn(app)].filter((s) => s !== '')
    expect(routed.length).toBeGreaterThan(40)
    for (const section of routed) expect(servesApp(`/${section}`), section).toBe(true)
    for (const m of app.matchAll(/path="(\/[^"*:]+)"/g)) expect(servesApp(m[1]), m[1]).toBe(true)
  })

  it('serve the app for a route, with or without a path below it', () => {
    for (const path of [
      '/actors',
      '/actors/',
      '/actors/qilin',
      '/actors/785a7c44-ceff-4550-9d57-a2802bfc1835',
      '/review/reading',
      '/auth',
      '/dashboard',
      '/api-docs',
      '/assets',
      '/assets/',
    ])
      expect(servesApp(path), path).toBe(true)
  })

  it('leave every other address to the 404 page', () => {
    for (const path of [
      '/no-such-page',
      '/actorsx',
      '/x/actors',
      '/Actors',
      '/wp-login.php',
      '/.env',
      '/api',
      '/api/nope',
      '/api/v1/nope',
      '/assets/index-00000000.js',
      '/assets/a/b.css',
    ])
      expect(servesApp(path), path).toBe(false)
  })

  it('keep a built-file folder out of the open list', () => {
    expect([...EXACT_SECTIONS]).toEqual(['assets'])
    expect(read('vite.config.js')).not.toMatch(/assetsDir/)
  })
})

describe('the 404 page', () => {
  it('is the built page with a noindex tag', () => {
    const index =
      '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>Vigil</title>\n  </head>\n</html>'
    const html = notFoundHtml(index)
    expect(html).toContain('<head>\n    <meta name="robots" content="noindex" />')
    expect(html.replace('\n    <meta name="robots" content="noindex" />', '')).toBe(index)
    expect(() => notFoundHtml('<p>no head</p>')).toThrow(/no <head>/)
  })

  it('is written by the production build', () => {
    expect(read('vite.config.js')).toMatch(
      /plugins = \[react\(\), notFoundPage\(\), sectionPages\(\)\]/
    )
  })

  it('loads its files from the site root, so it works at any depth', () => {
    const html = read('index.html')
    const files = [
      ...html.matchAll(/<(?:script|link)\b(?! rel="canonical")[^>]*?\b(?:src|href)="([^"]+)"/g),
    ]
    expect(files.length).toBeGreaterThan(5)
    // The page view counter is the one file from another site; its full address works at any depth too
    const counter = 'https://static.cloudflareinsights.com/beacon.min.js'
    for (const m of files) if (m[1] !== counter) expect(m[1]).toMatch(/^(\/|#)/)
  })

  it('carries readable text in the page, before any script runs', () => {
    const doc = new DOMParser().parseFromString(read('index.html'), 'text/html')
    const root = doc.getElementById('root')
    expect(root.querySelector('h1').textContent).toMatch(/Vigil/)
    const text = root.textContent.replace(/\s+/g, ' ')
    expect(text).toMatch(/not a confirmed attack/)
    expect(text).toMatch(/RansomLook \(CC BY 4\.0\)/)
    const links = [...root.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    for (const path of [
      '/actors',
      '/events',
      '/vulnerabilities',
      '/iocs',
      '/trends',
      '/sources',
      '/coverage',
    ])
      expect(links).toContain(path)
  })
})
