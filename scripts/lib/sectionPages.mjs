// dist/<section>/index.html: the page Vercel serves for each section that is
// open without an account.
//
// It is the built index.html with the section's own title, description and
// address in its head, so a link to the section shows what that section is and
// a search engine lists it at its own address. The app loads as usual.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PUBLIC_TITLES } from '../../src/lib/routeTitles.js'

export const SITE = 'https://vigil.theintelligence.company'

/** What each open section's page says about itself. */
export const SECTION_DESCRIPTIONS = {
  '/actors':
    'Ransomware, extortion and state-linked groups, with each group’s leak-site claims this week against its own usual week.',
  '/events':
    'Leak-site claims as RansomLook recorded them, searchable by victim, group and period. A claim is not a confirmed attack.',
  '/vulnerabilities':
    'CISA’s Known Exploited Vulnerabilities catalog, with FIRST’s EPSS score and vendors’ own notes on exploitation.',
  '/iocs':
    'Search IP addresses, domains, URLs and file hashes reported as malicious by open threat feeds.',
  '/trends': 'Ransomware leak-site claims per day, and each week against the week before.',
  '/sources': 'Every source Vigil reads, with its licence and when it was last read.',
  '/coverage':
    'What Vigil does not record, and which other public sources record an attack that Vigil misses.',
  '/surge-evaluation':
    'The rule that marks a ransomware group as unusual raised 1.01 flags a day in its backtest and 3.41 a day from 10 to 31 December 2026. Its accuracy has not been measured.',
  '/terms': 'The terms for using Vigil and its data.',
  '/privacy': 'What Vigil stores about its visitors and account holders.',
}

const attr = (text) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function put(html, pattern, value, what) {
  if (!pattern.test(html)) throw new Error(`index.html has no ${what}`)
  return html.replace(pattern, (_, before, after) => `${before}${attr(value)}${after}`)
}

/** The section's HTML, given the built index.html. */
export function sectionHtml(indexHtml, path) {
  const title = PUBLIC_TITLES[path]
  const description = SECTION_DESCRIPTIONS[path]
  if (!title || !description) throw new Error(`${path} has no title or description`)
  const meta = (name) => new RegExp(`(<meta\\s+(?:name|property)="${name}"\\s+content=")[^"]*(")`)
  let html = put(indexHtml, /(<title>)[^<]*(<\/title>)/, title, 'title')
  html = put(html, meta('description'), description, 'description')
  html = put(html, meta('og:title'), title, 'og:title')
  html = put(html, meta('og:description'), description, 'og:description')
  html = put(html, meta('og:url'), SITE + path, 'og:url')
  return put(html, /(<link\s+rel="canonical"\s+href=")[^"]*(")/, SITE + path, 'canonical link')
}

/** Vite plugin: after a build, write each open section's page. */
export function sectionPages() {
  let outDir
  return {
    name: 'vigil-section-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      for (const path of Object.keys(SECTION_DESCRIPTIONS)) {
        const dir = resolve(outDir, path.slice(1))
        mkdirSync(dir, { recursive: true })
        writeFileSync(resolve(dir, 'index.html'), sectionHtml(html, path))
      }
    },
  }
}
