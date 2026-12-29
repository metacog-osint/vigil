// @vitest-environment node
/**
 * What a reader without an account gets from the claim and group profile tables
 * (migration 215), and that the cleared views show what they showed before it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const PROFILE = 'actor_id uuid, first_seen date, last_seen date, source text'
const SCHEMA = `
  create table source_licences (
    source_id text primary key, display_name text not null, licence text not null,
    licence_url text, commercial_use boolean not null default false,
    attribution_required boolean not null default true, checked_on date, notes text,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now()
  );
  insert into source_licences (source_id, display_name, licence, commercial_use) values
    ('misp-galaxy', 'MISP Galaxy', 'unchecked', true),
    ('mitre-attack', 'MITRE ATT&CK', 'unchecked', true),
    ('threatcluster', 'ThreatCluster', 'GPL-3.0', true),
    ('threatcluster-terms', 'ThreatCluster terms', 'own terms', false),
    ('ransomware.live', 'Ransomware.live', 'non-commercial', false);

  create table threat_actors (id uuid primary key default gen_random_uuid(), name text not null, source text);
  create table incidents (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid references threat_actors (id),
    victim_name text, incident_date date, discovered_date date, claim_date date,
    victim_country text, victim_country_source text, victim_sector text,
    victim_website text, status text, source_url text, source text, raw_data jsonb,
    data_quality text not null default 'ok'
  );
  create table actor_techniques (${PROFILE}, technique_id text, confidence text);
  create table actor_tools (${PROFILE}, tool_name text, category text);
  create table actor_sites (${PROFILE}, fqdn text, enabled boolean, available boolean);
  create table leak_site_notices (id serial primary key, title text, source text);

  alter table incidents enable row level security;
  create policy incidents_public_read on incidents for select to anon, authenticated
    using (data_quality <> 'placeholder');
  alter table threat_actors enable row level security;
  create policy threat_actors_public_read on threat_actors for select to anon, authenticated using (true);
  alter table source_licences enable row level security;
  create policy source_licences_read on source_licences for select to anon, authenticated using (true);
  ${['actor_techniques', 'actor_tools', 'actor_sites', 'leak_site_notices']
    .map(
      (t) => `alter table ${t} enable row level security;
  create policy ${t}_public_read on ${t} for select to anon, authenticated using (true);`
    )
    .join('\n')}
  grant select on all tables in schema public to anon, authenticated;
`

// [name, source, victim_country, victim_country_source, data_quality]
const CLAIMS = [
  ['look', 'ransomlook', null, null, 'ok'],
  ['look-country', 'ransomlook', 'US', 'threatcluster', 'ok'],
  ['look-terms-country', 'ransomlook', 'DE', 'threatcluster-terms', 'ok'],
  ['look-unknown-country', 'ransomlook', 'FR', null, 'ok'],
  ['watch', 'ransomwatch', null, null, 'redacted'],
  ['both-cleared', 'ransomwatch, ransomlook', null, null, 'ok'],
  ['live', 'ransomware.live', 'US', 'ransomware.live', 'ok'],
  ['live-underscore', 'Ransomware_live', null, null, 'ok'],
  ['mixed', 'ransomlook, ransomware.live', 'GB', 'ransomware.live', 'ok'],
  ['unregistered', 'somebody-new', null, null, 'ok'],
  ['no-source', null, null, null, 'ok'],
  ['blank-source', ' ', null, null, 'ok'],
  ['trailing-comma', 'ransomlook,', null, null, 'ok'],
  ['placeholder', 'ransomlook', null, null, 'placeholder'],
]

let db
const before = {}

/** Runs one query as a role, as PostgREST does. */
async function as(role, sql) {
  await db.exec(`set role ${role}`)
  try {
    return (await db.query(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}
const names = async (role, from = 'incidents') =>
  (await as(role, `select victim_name n from ${from} order by 1`)).map((r) => r.n)

const VIEW = 'select * from incidents_commercial order by victim_name'
const ACTORS = 'select * from threat_actors_commercial order by name'

beforeAll(async () => {
  db = await freshDatabase({
    schema: SCHEMA,
    migrations: ['160_commercial_views.sql', '162_actors_commercial_lookup.sql'],
  })
  for (const [name, source, country, countrySource, quality] of CLAIMS) {
    const { rows } = await db.query(
      `insert into threat_actors (name, source) values ($1, 'ransomware.live') returning id`,
      [`group ${name}`]
    )
    await db.query(
      `insert into incidents (actor_id, victim_name, source, victim_country,
         victim_country_source, data_quality, victim_sector, raw_data)
       values ($1, $2, $3, $4, $5, $6, 'health', '{"a": 1}')`,
      [rows[0].id, name, source, country, countrySource, quality]
    )
  }
  await db.exec(`
    insert into actor_techniques (technique_id, source) values
      ('T1', 'ransomware.live'), ('T2', 'mitre_attack'), ('T3', null);
    insert into actor_tools (tool_name, source) values ('a', 'ransomware.live'), ('b', 'misp-galaxy');
    insert into actor_sites (fqdn, source) values ('a', 'ransomware.live');
    insert into leak_site_notices (title, source) values
      ('live', 'ransomware.live'), ('mixed', 'ransomwatch, ransomware.live'), ('look', 'ransomlook');
  `)
  for (const role of ['anon', 'authenticated']) {
    before[role] = {
      view: await as(role, VIEW),
      actors: await as(role, ACTORS),
      raw: await names(role),
    }
  }
  await db.exec(migration('215_anon_reads_cleared_rows.sql'))
  await db.exec(migration('215_anon_reads_cleared_rows.sql')) // safe to run again
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('without an account (215)', () => {
  it('gives a claim only when every source on it is cleared', async () => {
    expect(await names('anon')).toEqual(['both-cleared', 'look', 'look-country', 'watch'])
  })

  it('gives a group profile row or a notice only from a cleared source', async () => {
    const col = async (table, c) =>
      (await as('anon', `select ${c} v from ${table}`)).map((r) => r.v)
    expect(await col('actor_techniques', 'technique_id')).toEqual(['T2'])
    expect(await col('actor_tools', 'tool_name')).toEqual(['b'])
    expect(await col('actor_sites', 'fqdn')).toEqual([])
    expect(await col('leak_site_notices', 'title')).toEqual(['look'])
  })

  it('leaves the cleared views as they were, claims with a second source included', async () => {
    expect(await as('anon', VIEW)).toEqual(before.anon.view)
    expect(await as('anon', ACTORS)).toEqual(before.anon.actors)
    const mixed = before.anon.view.find((r) => r.victim_name === 'mixed')
    expect(mixed).toMatchObject({
      sources: ['ransomlook'],
      victim_country: null,
      victim_country_withheld: true,
      victim_sector: null,
      detail_withheld: true,
    })
  })

  it('shows no placeholder through the views, which now skip the row rule', async () => {
    expect(await names('anon', 'incidents_commercial')).not.toContain('placeholder')
    const actors = (await as('anon', ACTORS)).map((r) => r.name)
    expect(actors).toContain('group mixed')
    expect(actors).not.toContain('group placeholder')
  })

  it('cannot write through the views', async () => {
    for (const view of ['threat_actors_commercial', 'incidents_commercial']) {
      await expect(as('anon', `delete from ${view}`)).rejects.toThrow(/cannot delete|permission/)
      const { rows } = await db.query(
        `select has_table_privilege('anon', $1, 'insert, update, delete') as writes`,
        [view]
      )
      expect(rows[0].writes, view).toBe(false)
    }
  })

  it('follows the licence table: a source loses its rows when it is no longer cleared', async () => {
    await db.exec(
      `begin; update source_licences set commercial_use = false where source_id = 'ransomwatch'`
    )
    expect(await names('anon')).toEqual(['look', 'look-country'])
    await db.exec('rollback')
  })
})

describe('with an account (215)', () => {
  it('gives every row it gave before, and the same views', async () => {
    expect(await names('authenticated')).toEqual(before.authenticated.raw)
    expect(before.authenticated.raw).toHaveLength(CLAIMS.length - 1)
    expect(await as('authenticated', VIEW)).toEqual(before.authenticated.view)
    expect(await as('authenticated', 'select 1 from actor_techniques')).toHaveLength(3)
    expect(await as('authenticated', 'select 1 from leak_site_notices')).toHaveLength(3)
  })
})
