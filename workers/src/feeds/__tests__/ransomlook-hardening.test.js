import { describe, it, expect } from 'vitest'
import {
  cleanTitle,
  discoveredDay,
  parisToUtc,
  toIncident,
  victimKey,
  dropRepeats,
  isRepeat,
  fetchExisting,
  MAX_TITLE_LENGTH,
} from '../ransomlook.js'
import { withDefaultTimeout } from '../../lib/subrequests.js'
import { runJob } from '../../lib/scheduler.js'
import { createSubrequestBudget } from '../../lib/supabase.js'
import { sameSecret } from '../../index.js'

const NOW = Date.UTC(2026, 11, 7)

describe('RansomLook posts that used to fail a run', () => {
  it('turns a non-string title into the placeholder instead of throwing', () => {
    expect(() => toIncident({ post_title: 12345, group_name: 'x' }, {})).not.toThrow()
    expect(toIncident({ post_title: { a: 1 } }, {}).victim_name).toBe('Unknown victim')
  })

  it('cuts a long title and collapses its spaces', () => {
    expect(cleanTitle('a'.repeat(5000))).toHaveLength(MAX_TITLE_LENGTH)
    expect(cleanTitle('  Acme \n  Corp  ')).toBe('Acme Corp')
    expect(cleanTitle('   ')).toBeNull()
  })

  it('refuses a date that matches the pattern but is not on the calendar', () => {
    expect(discoveredDay('2026-13-45 10:00:00', NOW)).toBeNull()
    expect(discoveredDay('2026-02-30 10:00:00', NOW)).toBeNull()
    expect(discoveredDay('1970-01-01 00:00:00', NOW)).toBeNull()
    expect(discoveredDay('2027-06-01 00:00:00', NOW)).toBeNull()
    expect(discoveredDay(20261201, NOW)).toBeNull()
    expect(discoveredDay('2026-12-06 21:44:10.064656', NOW)).toBe('2026-12-06')
    expect(parisToUtc('2026-13-45 10:00:00')).toBeNull()
    expect(parisToUtc('2026-12-06 25:00:00')).toBeNull()
  })

  it('gives a bad date no incident date and no UTC time', () => {
    const r = toIncident({ post_title: 'Acme', discovered: '2026-13-45 10:00:00' }, {})
    expect(r.incident_date).toBeNull()
    expect(r.discovered_at).toBeNull()
  })
})

describe('re-posted victims', () => {
  const rec = (actor, name, day) => ({ actor_id: actor, victim_name: name, discovered_date: day })

  it('matches names the way the database victim_key() does', () => {
    expect(victimKey('TOWILL 🇺🇸')).toBe(victimKey('Towill'))
    expect(victimKey('Company  #8')).toBe(victimKey('company #8'))
    expect(victimKey('株式会社')).not.toBe(victimKey('有限会社'))
  })

  it('keeps one of the same group re-posting a victim within 30 days', () => {
    const kept = dropRepeats([
      rec('g1', 'Arthrex', '2026-11-19'),
      rec('g1', 'ARTHREX ', '2026-11-09'),
      rec('g2', 'Arthrex', '2026-11-19'),
      rec('g1', 'Arthrex', '2026-12-30'),
    ])
    expect(kept.map((r) => `${r.actor_id} ${r.discovered_date}`)).toEqual([
      'g1 2026-11-09',
      'g2 2026-11-19',
      'g1 2026-12-30',
    ])
  })

  it('keeps masked titles that differ only in the number of stars', () => {
    const kept = dropRepeats([
      rec('g1', 'mam*******', '2026-08-05'),
      rec('g1', 'mam********', '2026-08-05'),
      rec('g2', 'H*', '2026-06-23'),
      rec('g2', 'H**', '2026-06-23'),
    ])
    expect(kept).toHaveLength(4)
  })

  it('still merges a masked title that is posted again unchanged', () => {
    expect(dropRepeats([rec('g1', 'mam*******', '2026-08-05'), rec('g1', 'MAM*******', '2026-08-06')])).toHaveLength(1)
  })

  it('never treats two untitled posts as a repeat', () => {
    expect(dropRepeats([rec('g1', 'Unknown victim', '2026-08-05'), rec('g1', 'Unknown victim', '2026-08-06')])).toHaveLength(2)
  })

  it('still merges an ordinary re-post with different punctuation', () => {
    expect(dropRepeats([rec('g1', 'JB Hunt', '2026-08-05'), rec('g1', 'J.B Hunt', '2026-08-06')])).toHaveLength(1)
  })

  it('treats a stored claim with different case or spacing as the same claim', async () => {
    const calls = []
    const supabase = {
      from: () => ({
        select: async (cols, query) => {
          calls.push(query)
          return { data: [rec('g1', 'Company #8', '2026-11-20')], error: null }
        },
      }),
    }
    const records = [rec('g1', 'company  #8', '2026-12-06'), rec(null, 'Solo', '2026-12-06')]
    const index = await fetchExisting(supabase, records)
    expect(isRepeat(records[0], index)).toBe(true)
    expect(calls[0]).toContain('actor_id=in.')
    expect(calls[0]).toContain('discovered_date=gte.2026-11-06')
    expect(calls[1]).toContain('actor_id=is.null')
  })
})

describe('fetch timeouts', () => {
  it('adds a timeout signal when the caller gave none, and keeps the caller\'s own', () => {
    expect(withDefaultTimeout('https://x', undefined).signal).toBeInstanceOf(AbortSignal)
    expect(withDefaultTimeout('https://x', { method: 'POST' }).method).toBe('POST')
    const own = new AbortController().signal
    expect(withDefaultTimeout('https://x', { signal: own }).signal).toBe(own)
  })
})

describe('partial runs', () => {
  it('records that some rows failed when others were written', async () => {
    const rows = []
    await runJob(
      { id: 'ransomlook', run: async () => ({ success: true, added: 10, failed: 250, lastError: 'bad row' }) },
      { feedDb: {}, logDb: { insert: async (r) => rows.push(r) }, env: {}, budget: createSubrequestBudget(), trigger: 'test' }
    )
    expect(rows[0].status).toBe('success')
    expect(rows[0].error_message).toMatch(/^partial: 250 records failed \(bad row\)/)
  })
})

describe('admin token check', () => {
  it('accepts only the exact token', async () => {
    expect(await sameSecret('Bearer abc', 'Bearer abc')).toBe(true)
    expect(await sameSecret('Bearer abd', 'Bearer abc')).toBe(false)
    expect(await sameSecret('', 'Bearer abc')).toBe(false)
  })
})
