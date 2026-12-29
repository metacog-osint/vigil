// @vitest-environment node
/**
 * Request guards on the server side: which origins get credentialed CORS, which /api/feed parameters
 * are accepted, and that unknown /api paths are not rewritten to the page.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { getCorsHeaders } from '../../../api/_lib/cors.js'
import handler from '../../../api/feed.js'

describe('CORS origins', () => {
  it('echoes the production site and Vigil preview deployments', () => {
    for (const o of [
      'https://vigil.theintelligence.company',
      'https://vigil-hchb15sc3-metacog-7922s-projects.vercel.app',
      'https://vigil-git-fix-a-metacog-7922s-projects.vercel.app',
    ])
      expect(getCorsHeaders(o)['Access-Control-Allow-Origin']).toBe(o)
  })
  it('does not echo other vercel.app origins', () => {
    for (const o of [
      'https://evil-demo.vercel.app',
      'https://vigil-x-someone-elses-projects.vercel.app',
      'https://vigil-a-metacog-7922s-projects.vercel.app.evil.test',
      'https://evil.test/?.vercel.app',
    ])
      expect(getCorsHeaders(o)['Access-Control-Allow-Origin']).toBe(
        'https://vigil.theintelligence.company'
      )
  })
})

describe('/api/feed parameters', () => {
  it('refuses parameters outside format and days before reading the database', async () => {
    process.env.SUPABASE_URL ||= 'https://db.example'
    process.env.SUPABASE_ANON_KEY ||= 'anon'
    const res = await handler(new Request('https://vigil.example/api/feed?review=1207'))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/unknown parameter: review/)
  })
})

describe('rewrites', () => {
  it('sends only non-API paths to the page', () => {
    const cfg = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'))
    const pages = cfg.rewrites
      .filter((r) => r.destination === '/index.html')
      .map((r) => new RegExp('^' + r.source + '$'))
    const toPage = (path) => pages.some((re) => re.test(path))
    expect(toPage('/dashboard')).toBe(true)
    expect(toPage('/api/nope')).toBe(false)
    expect(toPage('/api')).toBe(false)
  })
})
