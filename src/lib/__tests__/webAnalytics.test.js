/**
 * Page views are counted with Cloudflare Web Analytics. The counter works only
 * when the page carries its script, the Content-Security-Policy lets it load
 * and report, and the privacy policy says that it is there.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '../../..')
const read = (file) => readFileSync(join(ROOT, file), 'utf8')

const html = read('index.html')
const csp = JSON.parse(read('vercel.json'))
  .headers.flatMap((h) => h.headers)
  .find((h) => h.key === 'Content-Security-Policy').value
const sources = (name) =>
  (
    csp
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith(`${name} `)) || ''
  ).split(/\s+/)

describe('page view counter', () => {
  it('is on the page once, with a readable token', () => {
    const tags = html.match(/<script\b[^>]*data-cf-beacon[^>]*>/gi) || []
    expect(tags).toHaveLength(1)
    expect(tags[0]).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"')
    const config = JSON.parse(tags[0].match(/data-cf-beacon='([^']+)'/)[1])
    expect(config.token).toMatch(/^[0-9a-f]{32}$/)
    // One report per page load: section links would otherwise count as views
    expect(config.spa).toBe(false)
  })

  it('may load and report under the security policy', () => {
    expect(sources('script-src')).toContain('https://static.cloudflareinsights.com')
    expect(sources('connect-src')).toContain('https://cloudflareinsights.com')
  })

  it('is named in the privacy policy', () => {
    expect(read('src/pages/Privacy.jsx')).toContain('Cloudflare Web Analytics')
  })
})
