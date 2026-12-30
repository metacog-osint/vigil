import { describe, it, expect, vi, afterEach } from 'vitest'
import { ingestRansomlook, LATE_READ_HOUR_UTC, LATE_WINDOW_DAYS } from '../ransomlook.js'
import { SCHEDULED_JOBS } from '../registry.js'

const at = (hour) => new Date(Date.UTC(2026, 11, 30, hour, 45))
const post = (group, title, discovered) => ({ group_name: group, post_title: title, discovered })

/** A supabase double: `stored` claims for the lookup, and what was inserted. */
function database(stored = []) {
  const inserted = []
  return {
    inserted,
    rpc: async (_name, { p_actors }) => ({
      data: p_actors.map((a) => ({ name: a.name, id: `id-${a.name}` })),
      error: null,
    }),
    from: () => ({
      select: async () => ({ data: stored, error: null }),
      insert: async (rows) => {
        inserted.push(...rows)
        return { error: null }
      },
    }),
  }
}

function serve(routes) {
  const urls = []
  vi.stubGlobal('fetch', async (url) => {
    urls.push(url)
    const body = Object.entries(routes).find(([end]) => url.endsWith(end))[1]
    if (body instanceof Error) throw body
    return new Response(JSON.stringify(body), { status: 200 })
  })
  return urls
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const RECENT = [post('wasp', 'Acme', '2026-12-30 05:10:00.123456')]
// Added by RansomLook days after the date it carries, as x corp's posts were.
const WINDOW = [
  ...RECENT,
  post('x corp', 'Late Example PLLC', '2026-12-21 13:10:12'),
  post('x corp', 'Nordic Example', '2026-12-20 13:12:53'),
]

describe('posts RansomLook adds late', () => {
  it('reads only the recent list on an ordinary run', async () => {
    const urls = serve({ '/recent': RECENT })
    const result = await ingestRansomlook(database(), {}, at(LATE_READ_HOUR_UTC + 1))
    expect(urls).toEqual(['https://www.ransomlook.io/api/recent'])
    expect(result).toMatchObject({ success: true, added: 1 })
    expect(result).not.toHaveProperty('window_days')
  })

  it('reads the whole window once a day and stores what the recent list never held', async () => {
    // The untitled post must not be stored again at every daily read.
    const untitled = post('wasp', '', '2026-12-10 08:00:00.123456')
    const urls = serve({ [`/last/${LATE_WINDOW_DAYS}`]: [...WINDOW, untitled] })
    // The same victim posted again on 25 December is stored already, so it is not added twice.
    const db = database([
      { actor_id: 'id-x corp', victim_name: 'NORDIC EXAMPLE', discovered_date: '2026-12-25' },
    ])
    const result = await ingestRansomlook(db, {}, at(LATE_READ_HOUR_UTC))
    expect(urls).toHaveLength(1)
    expect(db.inserted.map((r) => `${r.discovered_date} ${r.victim_name}`).sort()).toEqual([
      '2026-12-21 Late Example PLLC',
      '2026-12-30 Acme',
    ])
    expect(result).toMatchObject({
      success: true,
      added: 2,
      skipped: 1,
      window_days: LATE_WINDOW_DAYS,
      late_added: 1,
    })
  })

  it('runs as the scheduler calls it, with the environment as the second argument', async () => {
    vi.useFakeTimers({ now: at(LATE_READ_HOUR_UTC), toFake: ['Date'] })
    const job = SCHEDULED_JOBS.find((j) => j.id === 'ransomlook')
    const env = { SUPABASE_URL: 'https://example.test', ENVIRONMENT: 'test' }
    serve({ [`/last/${LATE_WINDOW_DAYS}`]: WINDOW, '/recent': RECENT })
    expect(await job.run(database(), env)).toMatchObject({ success: true, window_days: LATE_WINDOW_DAYS })
    vi.setSystemTime(at(LATE_READ_HOUR_UTC + 1))
    const ordinary = await job.run(database(), env)
    expect(ordinary).toMatchObject({ success: true, added: 1 })
    expect(ordinary).not.toHaveProperty('window_days')
  })

  it('still reads the recent list when the window cannot be read, and says so', async () => {
    const urls = serve({ [`/last/${LATE_WINDOW_DAYS}`]: new Error('timed out'), '/recent': RECENT })
    const result = await ingestRansomlook(database(), {}, at(LATE_READ_HOUR_UTC))
    expect(urls).toHaveLength(2)
    expect(result).toMatchObject({ success: true, added: 1, window_error: 'timed out' })
    expect(result).not.toHaveProperty('window_days')
  })
})
