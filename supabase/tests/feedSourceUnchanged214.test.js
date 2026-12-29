// @vitest-environment node
/**
 * feed_health after migration 214: a run that finds its source unchanged.
 *
 * The first case is the real one. The Treasury list was last downloaded on 19
 * December 2026 (1,082 rows), and each daily run after that found it unchanged.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase } from './pg.js'

const SCHEMA = `
  create table feed_expectations (
    feed_id text primary key,
    expected_interval_minutes integer not null check (expected_interval_minutes > 0),
    critical boolean not null default false,
    note text,
    created_at timestamptz not null default now()
  );
  insert into feed_expectations (feed_id, expected_interval_minutes, critical) values
    ('ransomlook', 60, true),
    ('ofac-sdn', 1440, true),
    ('ransomwhere', 1440, true),
    ('threatfox', 60, true),
    ('bgpstream', 1440, false);

  create table sync_log (
    id bigserial primary key,
    source text,
    started_at timestamptz,
    completed_at timestamptz,
    status text,
    records_processed integer,
    records_added integer,
    records_updated integer,
    error_message text,
    metadata jsonb,
    records_failed integer
  );
  -- 167 refuses to run before the worker that writes new_counted.
  insert into sync_log (source, completed_at, status, metadata)
  values ('ransomlook', now(), 'success', '{"new_counted": true}');

  create table feed_cursors (feed_id text primary key, cursor jsonb);
`

let db

beforeAll(async () => {
  db = await freshDatabase({
    schema: SCHEMA,
    migrations: [
      '163_feed_health_stall.sql',
      '167_feed_stall_expand.sql',
      '197_feed_row_floor.sql',
    ],
  })
  await run('bgpstream', 30, {}, 'error')
}, 60_000)

afterAll(async () => {
  await db?.close()
})

async function run(source, hoursAgo, result, status = 'success') {
  await db.query(
    `insert into sync_log (source, completed_at, status, records_processed, metadata)
     values ($1, now() - make_interval(hours => $2), $3, 0, $4)`,
    [source, hoursAgo, status, JSON.stringify({ result })]
  )
}

async function setCursor(feedId, cursor) {
  await db.query(
    `insert into feed_cursors (feed_id, cursor) values ($1, $2)
     on conflict (feed_id) do update set cursor = excluded.cursor`,
    [feedId, JSON.stringify(cursor)]
  )
}

async function row(feedId) {
  const { rows } = await db.query('select * from feed_health where feed_id = $1', [feedId])
  return rows[0]
}

describe('feed_health when a source has not changed (214)', () => {
  it('stops flagging an unchanged list, and says it is unchanged and since when', async () => {
    await run('ofac-sdn', 48, { parsed: 1082 })
    await run('ofac-sdn', 1, { unchanged: true })
    await setCursor('ofac-sdn', { last_modified: 'Fri, 18 Dec 2026 16:32:24 GMT' })
    expect((await row('ofac-sdn')).below_floor).toBe(true) // the fault, before 214

    const { readFile } = await import('node:fs/promises')
    const sql = await readFile('supabase/migrations/214_feed_source_unchanged.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql) // safe to run again

    const r = await row('ofac-sdn')
    expect(r.below_floor).toBe(false)
    expect(r.last_rows).toBe(1082)
    expect(r.state).toBe('fresh')
    expect(r.last_run_unchanged).toBe(true)
    expect(r.source_last_modified.toISOString()).toBe('2026-12-18T16:32:24.000Z')
  })

  it('keeps flagging a short download on the unchanged days after it', async () => {
    await run('ofac-sdn', 0, { parsed: 12 })
    expect(await row('ofac-sdn')).toMatchObject({ below_floor: true, last_run_unchanged: false })
    await db.query(`update sync_log set completed_at = completed_at - interval '30 minutes'
                     where source = 'ofac-sdn'`)
    await run('ofac-sdn', 0, { unchanged: true })
    expect(await row('ofac-sdn')).toMatchObject({
      below_floor: true,
      last_rows: 12,
      last_run_unchanged: true,
    })
  })

  it('reads null, and does not fail, on a date in any other format', async () => {
    for (const last_modified of ['yesterday', '2026-12-18', 'Fri, 18 Xyz 2026 16:32:24 GMT', '']) {
      await setCursor('ofac-sdn', { last_modified })
      expect((await row('ofac-sdn')).source_last_modified).toBeNull()
    }
    await setCursor('ransomwhere', { snapshot_published: '2024-10-27' })
    expect(await row('ransomwhere')).toMatchObject({
      snapshot_published: '2024-10-27',
      source_last_modified: null,
    })
  })

  it('still flags an ordinary short run', async () => {
    await run('threatfox', 1, { parsed: 5 })
    expect(await row('threatfox')).toMatchObject({ below_floor: true, last_run_unchanged: false })
  })

  it('drops the retired feed from feed health and keeps its run history', async () => {
    expect(await row('bgpstream')).toBeUndefined()
    const { rows } = await db.query(`select 1 from sync_log where source = 'bgpstream'`)
    expect(rows).toHaveLength(1)
  })
})
