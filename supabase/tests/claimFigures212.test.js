// @vitest-environment node
/**
 * Migration 212: the contested-claim figures after each was read at its source.
 * It loads 145 and 146 first, so it runs against the rows it was written for.
 * Migration 213 then verifies the one figure 212 had to leave.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const FILE = '212_claim_figures_checked_at_source.sql'
const NEXT = '213_strike_force_launch_figure_verified.sql'

const SCHEMA = `
  create table source_licences (source_id text primary key);
  insert into source_licences values ('ofac'), ('sec-edgar'), ('cisa');
  create table data_quality_findings (
    check_name text, subject text, severity text, status text, details jsonb,
    resolved_at timestamptz, last_seen timestamptz default now(),
    unique (check_name, subject)
  );
  create function public.record_finding(
    p_check text, p_subject text, p_severity text, p_status text, p_details jsonb
  ) returns void language sql as $$
    insert into data_quality_findings (check_name, subject, severity, status, details)
    values (p_check, p_subject, p_severity, p_status, p_details)
    on conflict (check_name, subject) do update set details = excluded.details, last_seen = now();
  $$;
`

describe('migration 212', () => {
  let db
  const rows = async (sql) => (await db.query(sql)).rows
  const claim = async (key) =>
    (await rows(`select * from contested_claims_summary where claim_key = '${key}'`))[0]
  const values = (key) =>
    rows(`select * from claim_values_resolved where claim_key = '${key}' order by value_numeric`)

  beforeEach(async () => {
    db = await freshDatabase({
      schema: SCHEMA,
      migrations: [
        '145_evidence_tiers_and_contested_claims.sql',
        '146_contested_claims_worked_examples.sql',
      ],
    })
  }, 60000)
  afterEach(() => db?.close())

  it('marks 15 figures verified, each with a date and a source', async () => {
    await db.exec(migration(FILE))
    const counts = await rows(
      'select verification, count(*)::int as n from claim_values group by 1 order by 1'
    )
    expect(counts).toEqual([
      { verification: 'carried_forward', n: 1 },
      { verification: 'unconfirmed', n: 2 },
      { verification: 'verified', n: 15 },
    ])
    const bare = await rows(`select id from claim_values where verification = 'verified'
      and (verified_on is null or source_url not like 'https://%' or citation is null)`)
    expect(bare).toEqual([])
  })

  it('keeps every number except the four it means to change', async () => {
    const before = await rows('select id, value_numeric, value_text from claim_values order by id')
    await db.exec(migration(FILE))
    const after = await rows(
      `select id, value_numeric, value_text from claim_values
       where value_numeric is distinct from 1082.260157 order by id`
    )
    expect(after).toHaveLength(17)
    const changed = after.filter((row, i) => JSON.stringify(row) !== JSON.stringify(before[i]))
    expect(changed.map((r) => r.value_text ?? r.value_numeric).sort()).toEqual([
      '$7,277,868,919',
      '7.748',
      'around GBP 5 billion',
      'around USD 404 million when seized',
    ])
  })

  it('gives both investment-fraud figures to IC3 and drops the typing-error ruling', async () => {
    await db.exec(migration(FILE))
    const figures = await values('ic3_crypto_investment_fraud_2025')
    expect(figures.map((v) => [v.publisher_id, v.is_repetition])).toEqual([
      ['fbi-ic3', false],
      ['fbi-ic3', false],
    ])
    expect((await claim('ic3_crypto_investment_fraud_2025')).resolution).toBe('prefer_one')
  })

  it('changes four rulings, keeps their signer and leaves the other four claims alone', async () => {
    const before = await rows('select * from contested_claims order by claim_key')
    await db.exec(migration(FILE))
    const after = await rows('select * from contested_claims order by claim_key')
    const changed = after.filter((c, i) => c.handling !== before[i].handling)
    expect(changed.map((c) => c.claim_key)).toEqual([
      'ic3_crypto_investment_fraud_2025',
      'ic3_elder_losses_2025',
      'sanctions_related_crypto_growth_2025',
      'scam_center_strike_force_recovered',
    ])
    for (const c of changed) {
      const was = before.find((b) => b.claim_key === c.claim_key)
      expect(c.decided_by.split(',')[0]).toBe(was.decided_by.split(',')[0])
      expect(c.decided_by).toMatch(/after the source check of 28 December 2026$/)
    }
    const same = (list) => list.filter((c) => !changed.some((x) => x.id === c.id))
    expect(same(after)).toEqual(same(before))
  })

  it('keeps the old rows and closes only the queue items it answered', async () => {
    await db.exec(migration(FILE))
    const [{ kept, rulings, open, resolved }] = await rows(`select
      count(*) filter (where check_name = 'claim_value_before_212')::int as kept,
      count(*) filter (where check_name = 'claim_ruling_before_212')::int as rulings,
      count(*) filter (where check_name = 'claim_value_unverified' and status = 'open')::int as open,
      count(*) filter (where check_name = 'claim_value_unverified' and status = 'resolved')::int as resolved
      from data_quality_findings`)
    expect({ kept, rulings, open, resolved }).toEqual({
      kept: 17,
      rulings: 4,
      open: 3,
      resolved: 14,
    })
    const [old] = await rows(`select details->'before'->>'handling' as handling
      from data_quality_findings where check_name = 'claim_ruling_before_212'
      and subject = 'ic3_crypto_investment_fraud_2025'`)
    expect(old.handling).toMatch(/transcription artefact/)
  })

  it('stops and changes nothing when a row is no longer as 146 left it', async () => {
    await db.exec(`update claim_values set verification = 'unconfirmed'
      where publisher_id = 'the-block'`)
    await expect(db.exec(migration(FILE))).rejects.toThrow(/expected the 17 figures/)
    await db.exec('rollback')
    expect(await rows(`select id from claim_values where verification = 'verified'`)).toEqual([])
  })

  it('refuses to run twice', async () => {
    await db.exec(migration(FILE))
    await expect(db.exec(migration(FILE))).rejects.toThrow(/212: expected/)
  })

  it('213 verifies the last carried-forward figure and nothing else', async () => {
    await db.exec(migration(FILE))
    const others = `select * from claim_values where value_text is distinct from '$401,657,274.33' order by id`
    const before = await rows(others)
    await db.exec(migration(NEXT))
    expect(await rows(others)).toEqual(before)
    const [row] =
      await rows(`select verification, verified_on::text as verified_on, value_numeric::text as value
      from claim_values where value_text = '$401,657,274.33'`)
    expect(row).toEqual({
      verification: 'verified',
      verified_on: '2026-12-28',
      value: '401.657274',
    })
    const open = await rows(`select subject from data_quality_findings
      where check_name = 'claim_value_unverified' and status = 'open'`)
    expect(open).toHaveLength(2)
    await expect(db.exec(migration(NEXT))).rejects.toThrow(/213: expected one row/)
  })

  it('213 stops when 212 has not run', async () => {
    await expect(db.exec(migration(NEXT))).rejects.toThrow(/213: expected one row/)
  })
})
