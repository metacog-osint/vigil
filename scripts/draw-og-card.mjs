/**
 * Draws public/og-card.png, the picture shown when a Vigil link is shared and
 * at the top of the README. It opens the home page in a headless browser and
 * sets the weekly claims chart under the site name, so the card matches the
 * page. The card shows counts per week only, with no group or victim names.
 *
 *   node scripts/draw-og-card.mjs [url]
 *
 * The url defaults to the live site. After drawing, change the ?v= value on
 * og:image and twitter:image in index.html so that link previews fetch the new
 * picture.
 */
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const url = process.argv[2] || 'https://vigil.theintelligence.company/'
const out = fileURLToPath(new URL('../public/og-card.png', import.meta.url))
const drawn = new Date().toLocaleDateString('en-GB', {
  timeZone: 'America/Chicago',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const CSS = `
  .og-card { position: fixed; inset: 0; z-index: 2147483647; box-sizing: border-box; padding: 34px 48px 0;
    background: var(--bg); color: var(--ink); overflow: hidden; }
  .og-card .og-head { display: flex; align-items: center; gap: 16px; padding-bottom: 18px;
    border-bottom: 2px solid var(--ink); }
  .og-card .og-head b { font-size: 46px; line-height: 1; }
  .og-card .og-head span { font-size: 22px; color: var(--muted); }
  .og-card .og-head code { margin-left: auto; font-size: 21px; font-weight: 600; }
  .og-card .og-title { margin: 18px 0 6px; font-size: 34px; line-height: 1.2; font-weight: 600; }
  .og-card .og-date { margin: 0; font-size: 19px; color: var(--muted); }
  .tic-house { display: none !important; }
  .og-card .og-note { margin: 4px 0 0; font-size: 19px; color: var(--muted); }
  .og-card .blk { margin: 20px 0 0; }
  .og-card .blk .sh a, .og-card .blk .note, .og-card .blk details { display: none; }
  .og-card .blk h2 { font-size: 23px; }
  .og-card .weeks { font-size: 17px; padding: 34px 120px 36px 56px; }
  .og-card .weeks .plot { height: 250px; }
  .og-card .weeks .bar { max-width: 44px; }
`

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('.weeks .col .bar').first().waitFor({ timeout: 60000 })
  await page.addStyleTag({ content: CSS })
  await page.evaluate((date) => {
    const section = document.querySelector('.weeks').closest('section').cloneNode(true)
    // Keep the page's own caveat about the chart while the page still shows it.
    const caveat = /Claims rose in [^.]+\./.exec(section.querySelector('.note').textContent)
    const card = document.createElement('div')
    card.className = 'og-card'
    card.innerHTML = `
      <div class="og-head">
        <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
          <circle cx="21" cy="21" r="17.5" fill="none" stroke="#e0a53c" stroke-width="7" />
          <circle cx="21" cy="21" r="6" fill="#152238" />
        </svg>
        <b>Vigil</b>
        <span>The Intelligence Company</span>
        <code>vigil.theintelligence.company</code>
      </div>
      <p class="og-title">What ransomware groups claim, and what is being exploited</p>
      <p class="og-date">Drawn from the page on ${date}. Claims are unverified.</p>
      <p class="og-note">Each column counts 7 days. The dashed line is the usual week.</p>`
    // Added as text, so that nothing read from the page is parsed as HTML.
    if (caveat) card.querySelector('.og-note').append(` ${caveat[0]}`)
    card.append(section)
    document.querySelector('.vg').append(card)
  }, drawn)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out })
  process.stdout.write(`Wrote ${out}\n`)
} finally {
  await browser.close()
}
