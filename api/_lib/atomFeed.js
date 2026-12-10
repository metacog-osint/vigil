/**
 * Atom 1.0 and JSON Feed 1.1 from Vigil's feed (contract tic-feed/2): GET /api/feed?format=atom or
 * ?format=jsonfeed, optionally &view=anomalies. A port of the shared kit's feed builder
 * (tic-doctrine, kit/python/tic_doctrine/feeds.py), which writes static files for the other sites;
 * Vigil's feed is built per request, so it is built here.
 *
 * One entry per item and status (tier, response_stage): a new item is a new entry, a move in level
 * is a new entry, an edit with no move updates the same entry. Nothing is stored between requests.
 * Entries repeat the item's own title and summary; the feed's licence line is the rights line.
 */

export const SITE = 'https://vigil.theintelligence.company'
export const ATOM_PATH = 'api/feed?format=atom'
export const JSON_PATH = 'api/feed?format=jsonfeed'
export const VIEWS = ['anomalies']
export const ENTRY_LIMIT = 100
const TAG_YEAR = '2026'
const TIER_RANK = { routine: 0, anomaly: 1, warning: 2 }
const TIER_WORDS = {
  routine: 'routine',
  anomaly: "anomaly (unusual against this program's own baseline; not a warning)",
  warning: 'warning',
}
// eslint-disable-next-line no-control-regex -- the point is to drop these characters
const BAD_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g

const clean = (v) => String(v).replace(BAD_XML, '')
const esc = (v, quote = false) => {
  let s = clean(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  if (quote) s = s.replace(/"/g, '&quot;')
  return s
}
const stamp = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const toDate = (s) => {
  if (typeof s !== 'string' || !s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}
const encodeTag = (s) => encodeURIComponent(s).replace(/%3A/gi, ':')

function entryFor(feature) {
  const p = feature?.properties || {}
  const key = p.subject_id || p.id
  const when = toDate(p.last_change_at) || toDate(p.event_start) || toDate(p.published_at)
  if (!key || !when) return null
  const st = ['tier', 'response_stage'].map((k) => p[k]).filter((v) => v != null && v !== '')
  const id =
    `tag:${new URL(SITE).hostname},${TAG_YEAR}:${encodeTag(String(key))}` +
    st.map((s) => '/' + encodeTag(String(s))).join('')
  const url = (typeof p.visual === 'object' && p.visual?.url) || SITE + '/'
  const title = String(p.title || key)
  const summary = String(p.summary || '')
  const facts = [
    `Kind: ${p.kind || 'observation'}.`,
    `Tier: ${TIER_WORDS[p.tier] || p.tier || 'routine'}.`,
  ]
  if (p.response_stage) facts.push(`Stage: ${p.response_stage}.`)
  if (p.last_change) facts.push(`Last change: ${p.last_change}.`)
  if (p.probability != null) {
    let judged = `Probability ${p.probability}`
    if (p.likelihood_term) judged += ` (${p.likelihood_term})`
    if (p.confidence) judged += `; confidence ${p.confidence}`
    facts.push(judged + '.')
  } else if (p.confidence) facts.push(`Confidence ${p.confidence}.`)
  const pubs = []
  for (const s of p.sources || []) {
    const name = s?.publisher || s?.title
    if (name && !pubs.includes(String(name))) pubs.push(String(name))
  }
  const part2 = String(p.subject_id || p.id).split(':')[1]
  const tags = [...new Set([p.tier, p.kind, part2].filter(Boolean).map(String))]
  let content = (summary ? `<p>${esc(summary)}</p>` : '') + `<p>${esc(facts.join(' '))}</p>`
  if (pubs.length) content += `<p>Sources: ${esc(pubs.join(', '))}.</p>`
  content += `<p><a href="${esc(url, true)}">${esc(url)}</a></p>`
  return { id, title, summary, url, content, updated: when, tags, tier: p.tier }
}

/** Entries for the feed's items, newest first, at most ENTRY_LIMIT. view 'anomalies' keeps tier anomaly and warning. */
export function entries(feed, view = null) {
  const floor = view === 'anomalies' ? TIER_RANK.anomaly : 0
  const seen = new Set()
  const out = []
  for (const f of feed?.features || []) {
    if ((TIER_RANK[f?.properties?.tier] ?? 0) < floor) continue
    const e = entryFor(f)
    if (e && !seen.has(e.id)) {
      seen.add(e.id)
      out.push(e)
    }
  }
  out.sort((a, b) => b.updated - a.updated || (a.id < b.id ? 1 : -1))
  return out.slice(0, ENTRY_LIMIT)
}

const meta = (view) => ({
  title: view ? 'Vigil: anomalies' : 'Vigil: new items and level changes',
  subtitle: view
    ? "Vigil items rated anomaly or warning: unusual against Vigil's own baseline, not a prediction."
    : 'Each new item Vigil publishes, and each change in its level, from its public feed.',
  author: 'Vigil, The Intelligence Company',
  path: view ? `${ATOM_PATH}&view=${view}` : ATOM_PATH,
  jsonPath: view ? `${JSON_PATH}&view=${view}` : JSON_PATH,
})

export function toAtom(feed, view = null) {
  const es = entries(feed, view)
  const m = meta(view)
  const fallback = toDate(feed?.generated_at) || new Date()
  const updated = es.reduce(
    (a, e) => (e.updated > a ? e.updated : a),
    es.length ? es[0].updated : fallback
  )
  const host = new URL(SITE).hostname
  const out = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <id>${esc(`tag:${host},${TAG_YEAR}:feed${view ? '-' + view : ''}`)}</id>`,
    `  <title>${esc(m.title)}</title>`,
    `  <subtitle>${esc(m.subtitle)}</subtitle>`,
    `  <link rel="self" type="application/atom+xml" href="${esc(SITE + '/' + m.path, true)}"/>`,
    `  <link rel="alternate" type="text/html" href="${esc(SITE + '/', true)}"/>`,
    `  <updated>${stamp(updated)}</updated>`,
    `  <author><name>${esc(m.author)}</name></author>`,
  ]
  if (feed?.licence) out.push(`  <rights>${esc(feed.licence)}</rights>`)
  for (const e of es) {
    out.push(
      '  <entry>',
      `    <id>${esc(e.id)}</id>`,
      `    <title>${esc(e.title)}</title>`,
      `    <link rel="alternate" type="text/html" href="${esc(e.url, true)}"/>`,
      `    <updated>${stamp(e.updated)}</updated>`,
      ...e.tags.map((t) => `    <category term="${esc(t, true)}"/>`)
    )
    if (e.summary) out.push(`    <summary>${esc(e.summary)}</summary>`)
    out.push(`    <content type="html">${esc(e.content)}</content>`, '  </entry>')
  }
  out.push('</feed>')
  return out.join('\n') + '\n'
}

export function toJsonFeed(feed, view = null) {
  const m = meta(view)
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: m.title,
    description: m.subtitle,
    home_page_url: SITE + '/',
    feed_url: SITE + '/' + m.jsonPath,
    authors: [{ name: m.author, url: SITE + '/' }],
    language: 'en',
    items: entries(feed, view).map((e) => ({
      id: e.id,
      url: e.url,
      title: e.title,
      content_html: e.content,
      ...(e.summary ? { summary: e.summary } : {}),
      date_published: stamp(e.updated),
      date_modified: stamp(e.updated),
      tags: e.tags,
    })),
  }
}
