// @vitest-environment node
/**
 * Migration 210: a victim named only "unknown", or "Unknown - <country>",
 * reads 'placeholder'; names that only start with the word stay 'ok'; the
 * group's own site is queued for a person, not decided.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const SCHEMA = `
  create table data_quality_findings (
    id uuid primary key default gen_random_uuid(),
    check_name text not null,
    subject text not null,
    severity text not null,
    status text not null default 'open',
    details jsonb default '{}',
    unique (check_name, subject)
  );
  create function record_finding(p_check text, p_subject text, p_severity text, p_status text, p_details jsonb)
  returns void language sql as $$
    insert into data_quality_findings (check_name, subject, severity, status, details)
    values (p_check, p_subject, p_severity, p_status, p_details)
    on conflict (check_name, subject) do update set details = excluded.details;
  $$;

  create table incidents (
    id uuid primary key default gen_random_uuid(),
    victim_name text,
    data_quality text generated always as (
      case
        when victim_name ~* '^\\s*(company\\s*id\\s*:|audit\\s+entity\\s*:)' then 'placeholder'
        when victim_name ~ '\\{\\{.*\\}\\}|<%=|\\$\\{' then 'placeholder'
        when victim_name ~* '^\\s*<h2[^>]*>\\s*about\\s*</h2>\\s*<ul>\\s*<li>\\s*</li>\\s*</ul>' then 'placeholder'
        when victim_name ~~ '%***%' then 'redacted'
        when victim_name ~ '\\?\\?' then 'redacted'
        else 'ok'
      end
    ) stored
  );
`

const NAMES = {
  unknown: 'placeholder',
  'Unknown - United States': 'placeholder',
  'UNKNOWN - United States': 'placeholder',
  'Unknown, Germany': 'placeholder',
  'Unknown Worlds Entertainment': 'ok',
  'Unknownland Logistics': 'ok',
  'Acme Unknown Ltd': 'ok',
  'Company ID: 12': 'placeholder',
  'ni***a.com': 'redacted',
}

describe('migration 210', () => {
  let db
  beforeAll(async () => {
    db = await freshDatabase({ schema: SCHEMA })
    for (const name of Object.keys(NAMES)) {
      await db.query('insert into incidents (victim_name) values ($1)', [name])
    }
    await db.exec(migration('210_unknown_victim_placeholder.sql'))
  }, 60_000)
  afterAll(() => db?.close())

  it('reads unknown victims as placeholders and leaves real names alone', async () => {
    const { rows } = await db.query('select victim_name, data_quality from incidents')
    const got = Object.fromEntries(rows.map((r) => [r.victim_name, r.data_quality]))
    expect(got).toEqual(NAMES)
  })

  it("queues the group's own site for a person", async () => {
    const { rows } = await db.query(
      `select status from data_quality_findings where check_name = 'victim_is_own_site'`
    )
    expect(rows).toEqual([{ status: 'open' }])
  })

  it('refuses when the rule would catch far more rows than measured', async () => {
    const other = await freshDatabase({ schema: SCHEMA })
    await other.exec(
      `insert into incidents (victim_name) select 'Unknown - Spain' from generate_series(1, 51)`
    )
    await expect(other.exec(migration('210_unknown_victim_placeholder.sql'))).rejects.toThrow(
      /Read them before widening/
    )
    await other.close()
  }, 60_000)
})
