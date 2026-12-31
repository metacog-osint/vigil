// @vitest-environment node
/**
 * What a reader without an account gets about a group: threat_actors_open (217) applies the source licences row
 * by row, and the table gives its plain columns only (218).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const SCHEMA = `
  create table source_licences (
    source_id text primary key, commercial_use boolean not null default false, notes text,
    updated_at timestamptz not null default now()
  );
  insert into source_licences (source_id, commercial_use, notes) values
    ('misp-galaxy', true, null), ('ransomware.live', false, null), ('alienvault-otx', false, null),
    ('vulncheck', false, 'Retired. Written consent requested from VulnCheck.');
  create function cleared_source_ids() returns text[] language sql stable as
    $$ select coalesce(array_agg(source_id), '{}') from source_licences where commercial_use $$;

  create table threat_actors (
    id uuid primary key default gen_random_uuid(), name text, aliases text[], actor_type text,
    first_seen date, last_seen date, target_sectors text[], target_countries text[], ttps text[],
    description text, status text, source text, source_url text, metadata jsonb,
    created_at timestamptz default now(), updated_at timestamptz default now(), trend_status text,
    incident_velocity numeric, incidents_7d integer, incidents_prev_7d integer, ai_summary text,
    vulnerability_count integer, origin_country text, origin_confidence integer, origin_source text,
    surge boolean, surge_claims_7d integer, surge_days_7d integer, surge_baseline_mean numeric,
    surge_baseline_var numeric, surge_p double precision, surge_new_group boolean,
    surge_window_end date, surge_flagged_at timestamptz
  );
  alter table threat_actors enable row level security;
  create policy threat_actors_public_read on threat_actors for select to anon, authenticated using (true);

  create materialized view technique_cooccurrence as select 1 as shared_actor_count;
  create materialized view sector_technique_correlation as select 1 as actor_count;
  create function get_technique_cooccurrence(p_technique_id uuid, p_limit integer) returns integer
    language sql as $$ select 1 $$;
  grant select, insert, update on all tables in schema public to anon, authenticated;
  grant select on technique_cooccurrence, sector_technique_correlation to anon, authenticated;
`

let db

/** Runs one query as a role, as PostgREST does. */
async function as(role, sql) {
  await db.exec(`set role ${role}`)
  try {
    return (await db.query(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}
const row = async (name) =>
  (await as('anon', `select * from threat_actors_open where name = '${name}'`))[0]

beforeAll(async () => {
  db = await freshDatabase({ schema: SCHEMA, migrations: [] })
  for (const [name, source] of [
    ['cleared', 'misp_galaxy'],
    ['live', 'ransomware.live'],
    ['live underscore', 'Ransomware_live'],
    ['unread terms', 'alienvault_otx'],
    ['own', 'manual_curation'],
    ['unregistered', 'somebody-new'],
    ['no source', null],
  ])
    await db.query(
      `insert into threat_actors (name, source, aliases, description, target_sectors, target_countries, ttps,
         metadata, incidents_7d)
       values ($1, $2, array['also ' || $1], 'about ' || $1, '{health}', '{US}', '{T1486}', '{"tools": 1}', 4)`,
      [name, source]
    )
  for (const file of ['217_threat_actors_open_view.sql', '218_threat_actors_plain_columns.sql']) {
    await db.exec(migration(file))
    await db.exec(migration(file)) // safe to run again
  }
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('a group without an account (217, 218)', () => {
  it('keeps every group with its name and counts', async () => {
    const rows = await as('anon', 'select name, incidents_7d from threat_actors_open')
    expect(rows).toHaveLength(7)
    expect(rows.every((r) => r.incidents_7d === 4)).toBe(true)
  })

  it('gives the text of a group from a cleared source, and of one written here', async () => {
    for (const name of ['cleared', 'own'])
      expect(await row(name)).toMatchObject({
        aliases: [`also ${name}`],
        description: `about ${name}`,
        target_sectors: ['health'],
        target_countries: ['US'],
      })
  })

  it('leaves out the text of every other group', async () => {
    for (const name of ['live', 'live underscore', 'unread terms', 'unregistered', 'no source'])
      expect(await row(name), name).toMatchObject({
        aliases: [],
        description: null,
        target_sectors: [],
        target_countries: [],
      })
  })

  it('finds no group by an alias it leaves out', async () => {
    const find = (alias) =>
      as('anon', `select 1 from threat_actors_open where aliases @> array['${alias}']`)
    expect(await find('also cleared')).toHaveLength(1)
    expect(await find('also live')).toHaveLength(0)
  })

  it('gives plain columns from the table and refuses the rest', async () => {
    expect(await as('anon', 'select id, name, source, surge from threat_actors')).toHaveLength(7)
    for (const column of ['*', 'aliases', 'description', 'ttps', 'metadata', 'ai_summary'])
      await expect(as('anon', `select ${column} from threat_actors`), column).rejects.toThrow(
        /permission denied/
      )
  })

  it('refuses the technique summaries, and any write', async () => {
    for (const sql of [
      'select * from technique_cooccurrence',
      'select * from sector_technique_correlation',
      'select get_technique_cooccurrence(gen_random_uuid(), 1)',
      `insert into threat_actors (name) values ('x')`,
      `update threat_actors_open set name = 'x'`,
    ])
      await expect(as('anon', sql), sql).rejects.toThrow(/permission denied|cannot update/)
  })
})

describe('a group with an account (217, 218)', () => {
  it('keeps every column and the technique summaries', async () => {
    const rows = await as('authenticated', `select * from threat_actors where name = 'live'`)
    expect(rows[0]).toMatchObject({ aliases: ['also live'], ttps: ['T1486'] })
    expect(await as('authenticated', 'select * from technique_cooccurrence')).toHaveLength(1)
  })
})

it('corrects the VulnCheck note', async () => {
  const { rows } = await db.query(`select notes from source_licences where source_id = 'vulncheck'`)
  expect(rows[0].notes).toBe('Retired. No written consent was requested.')
})
