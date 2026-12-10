// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { entries, toAtom, toJsonFeed } from '../../../api/_lib/atomFeed.js'

const item = (id, over = {}) => ({
  type: 'Feature',
  properties: {
    id,
    subject_id: id,
    title: `Title of ${id}`,
    summary: 'A summary with <b>markup</b> & an ampersand.',
    kind: 'observation',
    tier: 'routine',
    published_at: '2026-12-10T12:00:00Z',
    sources: [{ publisher: 'CISA' }],
    ...over,
  },
})
const FEED = {
  program: 'vigil',
  generated_at: '2026-12-10T12:00:00Z',
  licence: 'Vigil terms of use',
  features: [
    item('vigil:claim:a', { published_at: '2026-12-09T00:00:00Z' }),
    item('vigil:actor:b', { tier: 'anomaly', last_change_at: '2026-12-10T06:00:00Z' }),
    item('vigil:kev:c', {
      tier: 'warning',
      response_stage: 'act',
      last_change_at: '2026-12-10T08:00:00Z',
    }),
    item('no-time', { published_at: null }),
  ],
}

describe('Atom and JSON Feed from the feed', () => {
  it('writes one entry per item, newest first, and skips an item with no time', () => {
    const es = entries(FEED)
    expect(es.map((e) => e.title)).toEqual([
      'Title of vigil:kev:c',
      'Title of vigil:actor:b',
      'Title of vigil:claim:a',
    ])
  })

  it('makes the entry id from the subject and its status, so a level move is a new entry', () => {
    const a = entries(FEED).find((e) => e.title.endsWith('kev:c'))
    expect(a.id).toBe('tag:vigil.theintelligence.company,2026:vigil:kev:c/warning/act')
    const moved = entries({ features: [item('vigil:kev:c', { tier: 'anomaly' })] })[0]
    expect(moved.id).not.toBe(a.id)
  })

  it('anomalies keeps anomaly and warning only', () => {
    expect(entries(FEED, 'anomalies')).toHaveLength(2)
  })

  it("escapes markup and states the tier in the item's own words", () => {
    const xml = toAtom(FEED)
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom">')
    expect(xml).toContain('A summary with &lt;b&gt;markup&lt;/b&gt; &amp; an ampersand.')
    expect(xml).toContain('not a warning')
    expect(xml).toContain('<rights>Vigil terms of use</rights>')
    expect(xml).toContain('<updated>2026-12-10T08:00:00Z</updated>')
    expect(xml).not.toMatch(/<b>/)
  })

  it('JSON Feed 1.1 has the same entries and its own feed_url', () => {
    const j = toJsonFeed(FEED, 'anomalies')
    expect(j.version).toBe('https://jsonfeed.org/version/1.1')
    expect(j.feed_url).toBe(
      'https://vigil.theintelligence.company/api/feed?format=jsonfeed&view=anomalies'
    )
    expect(j.items).toHaveLength(2)
    expect(j.items[0].date_published).toBe('2026-12-10T08:00:00Z')
  })

  it('drops control characters XML refuses', () => {
    const xml = toAtom({ features: [item('x:y', { title: 'bad\u0001title' })] })
    expect(xml).toContain('<title>badtitle</title>')
  })
})
