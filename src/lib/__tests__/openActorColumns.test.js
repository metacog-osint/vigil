// @vitest-environment node
/**
 * A signed-out group page reads threat_actors_open (217), and the table gives a reader without an account
 * only the columns 218 names. The page would show an empty list if it asked the table for more.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const from = vi.hoisted(() => vi.fn())
vi.mock('../supabase/client', () => ({ supabase: { from } }))

import { threatActors } from '../supabase/threatActors'

const root = join(__dirname, '../../..')
const read = (path) => readFileSync(join(root, path), 'utf8')
const closed = ['aliases', 'description', 'ttps', 'metadata', 'ai_summary', 'source_url']
const granted = read('supabase/migrations/218_threat_actors_plain_columns.sql')
  .match(/grant select \(([^)]*)\) on public\.threat_actors to anon/)[1]
  .split(',')
  .map((c) => c.trim())

function query() {
  const q = { selects: [], then: (ok) => Promise.resolve({ data: null, error: null }).then(ok) }
  for (const m of ['order', 'range', 'or', 'contains', 'eq', 'ilike', 'limit', 'maybeSingle'])
    q[m] = () => q
  q.select = (columns) => {
    q.selects.push(columns)
    return q
  }
  from.mockImplementation(() => q)
  from.mockClear()
  return q
}
const tables = () => [...new Set(from.mock.calls.map(([t]) => t))]

describe('groups without an account', () => {
  it('reads the list and one group from the open view', async () => {
    query()
    await threatActors.getAll({ open: true, search: 'x' })
    await threatActors.getByIdOrName('Qilin', { open: true })
    await threatActors.getByIdOrName('8ec53e92-4683-41b1-838e-1f3199fce471', { open: true })
    expect(tables()).toEqual(['threat_actors_open'])
  })

  it('reads the table with an account', async () => {
    query()
    await threatActors.getAll()
    await threatActors.getByIdOrName('Qilin')
    expect(tables()).toEqual(['threat_actors'])
  })

  it('counts trends by a column anyone may read', async () => {
    const q = query()
    await threatActors.getTrendSummary()
    expect(q.selects).toEqual(['id', 'id', 'id'])
  })

  it('grants none of the closed columns on the table', () => {
    for (const column of closed) expect(granted).not.toContain(column)
  })

  it('names only granted columns in the public reads of the table', () => {
    const reads = []
    for (const file of [
      'src/lib/supabase/publicHome.js',
      'src/lib/supabase/landing.js',
      'src/lib/supabase/dashboard.js',
      'src/lib/supabase/trendAnalysis.js',
      'src/lib/supabase/snapshots.js',
      'src/components/charts/ActorTrajectoryChart.jsx',
    ])
      for (const m of read(file).matchAll(/from\('threat_actors'\)\s*\.select\(\s*'([^']*)'/g))
        reads.push(m[1])
    for (const file of readdirSync(join(root, 'api/_lib')).filter((f) => f.endsWith('Feed.js')))
      for (const m of read(`api/_lib/${file}`).matchAll(/threat_actors\?select=([a-z0-9_,]+)/g))
        reads.push(m[1])
    for (const m of read('api/feed.js').matchAll(/threat_actors\?select=([a-z0-9_,]+)/g))
      reads.push(m[1])
    expect(reads.length).toBeGreaterThanOrEqual(12)
    for (const list of reads)
      for (const column of list.split(',').map((c) => c.trim())) expect(granted).toContain(column)
  })

  it('leaves the technique list and metadata out of the view', () => {
    const view = read('supabase/migrations/217_threat_actors_open_view.sql').match(
      /create or replace view[\s\S]*?\) shown;/
    )[0]
    expect(view).toContain('security_barrier = true')
    for (const column of ['ta.ttps', 'ta.metadata', 'ta.ai_summary'])
      expect(view).not.toContain(column)
  })
})
