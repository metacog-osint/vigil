import { beforeEach, describe, expect, it, vi } from 'vitest'

const { result } = vi.hoisted(() => ({ result: { data: null, error: null } }))
vi.mock('../supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ or: () => Promise.resolve(result) }) }) },
}))

const { feedHealth } = await import('../supabase/feedHealth')

const ofac = {
  feed_id: 'ofac-sdn',
  state: 'fresh',
  last_success_at: '2026-12-29T03:16:09Z',
  source_last_modified: '2026-12-18T16:32:24Z',
  snapshot_published: null,
}

beforeEach(() => {
  result.data = null
  result.error = null
})

describe('feedHealth.getSourceDates', () => {
  it('gives the date the source changed and the time of the last check', async () => {
    result.data = [
      ofac,
      {
        ...ofac,
        feed_id: 'ransomwhere',
        source_last_modified: null,
        snapshot_published: '2024-10-27',
      },
    ]
    const { data } = await feedHealth.getSourceDates()
    expect(data['ofac-sdn']).toEqual({
      changedAt: '2026-12-18T16:32:24Z',
      publishedOn: null,
      checkedAt: '2026-12-29T03:16:09Z',
    })
    expect(data.ransomwhere).toMatchObject({ changedAt: null, publishedOn: '2024-10-27' })
  })

  it('leaves out a source whose checks have stopped', async () => {
    result.data = [
      { ...ofac, state: 'stale' },
      { ...ofac, feed_id: 'x', last_success_at: null },
    ]
    expect((await feedHealth.getSourceDates()).data).toEqual({})
  })

  it('passes an error on', async () => {
    result.error = { message: 'no' }
    expect(await feedHealth.getSourceDates()).toEqual({ data: null, error: { message: 'no' } })
  })
})
