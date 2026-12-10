// @vitest-environment node
/**
 * Anonymous callers cannot write analytics_events or tags (migration 209): the open policies are dropped by the
 * last migration that mentions them, and the replacements check the owner.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(__dirname, '../../../supabase/migrations')
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
const lastMention = (re) => files.filter((f) => re.test(readFileSync(join(dir, f), 'utf8'))).pop()

describe('anonymous writes are closed', () => {
  it('drops the open analytics insert policy last', () => {
    const f = lastMention(/Allow anonymous event tracking/)
    const sql = readFileSync(join(dir, f), 'utf8')
    expect(sql).toMatch(
      /drop policy if exists "Allow anonymous event tracking" on public\.analytics_events/
    )
    expect(sql).toMatch(/revoke insert, update on public\.analytics_events from anon/)
    expect(sql).toMatch(
      /for insert to authenticated\s+with check \(user_id = \(auth\.uid\(\)\)::text\)/
    )
  })
  it('replaces tags_user_scoped with owner-checked writes', () => {
    const f = lastMention(/tags_user_scoped/)
    const sql = readFileSync(join(dir, f), 'utf8')
    expect(sql).toMatch(/drop policy if exists tags_user_scoped on public\.tags/)
    expect(sql).toMatch(/revoke insert, update, delete on public\.tags from anon/)
    expect(sql).toMatch(
      /for all to authenticated\s+using \(user_id = \(auth\.uid\(\)\)::text\)\s+with check \(user_id = \(auth\.uid\(\)\)::text\)/
    )
  })
})
