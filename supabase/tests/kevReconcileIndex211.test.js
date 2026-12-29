// @vitest-environment node
/**
 * Migration 211: the KEV removal step reads through the KEV indexes. From 25
 * November 2026 the filter 180 shipped read the whole table on every run and
 * was cancelled by the statement timeout, so removed CVEs stayed listed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const SCHEMA = `
  create table source_licences (
    source_id text primary key, display_name text, licence text, licence_url text,
    commercial_use boolean, attribution_required boolean, checked_on date, notes text,
    updated_at timestamptz
  );
  create table feed_expectations (
    feed_id text primary key, expected_interval_minutes int, critical boolean, note text
  );
  create table vulnerabilities (
    cve_id text primary key, description text, title text, source text,
    kev_date date, kev_date_added date, kev_due_date date,
    is_kev boolean default false, exploited_in_wild boolean default false,
    ransomware_campaign_use boolean, ransomware_use boolean,
    vendor text, product text, affected_vendors text[], affected_products text[],
    metadata jsonb default '{}'
  );
  create index idx_vulns_kev on vulnerabilities (kev_date desc) where kev_date is not null;
  create index idx_vulnerabilities_is_kev on vulnerabilities (is_kev) where is_kev = true;
  create table data_quality_findings (
    check_name text, subject text,
    severity text check (severity in ('info', 'warning', 'error')),
    status text check (status in ('open', 'auto_resolved', 'auto_closed', 'resolved', 'dismissed')),
    details jsonb,
    resolved_at timestamptz, last_seen timestamptz default now(),
    unique (check_name, subject)
  );
  create function public.record_finding(
    p_check text, p_subject text, p_severity text, p_status text, p_details jsonb
  ) returns void language sql security definer set search_path = public as $$
    insert into data_quality_findings (check_name, subject, severity, status, details)
    values (p_check, p_subject, p_severity, p_status, p_details)
    on conflict (check_name, subject) do update set details = excluded.details, last_seen = now();
  $$;
`

const REMOVED = ['CVE-2026-80325', 'CVE-2026-80326']
const KEPT = 'CVE-2026-1281'
const catalogue = (n) => [KEPT, ...Array.from({ length: n - 1 }, (_, i) => `CVE-2099-${i}`)]

describe('migration 211', () => {
  let db

  beforeAll(async () => {
    db = await freshDatabase({
      schema: SCHEMA,
      migrations: [
        '102_kev_columns_agree.sql',
        '164_retire_vulncheck.sql',
        '180_kev_catalog_reconcile.sql',
      ],
    })
    await db.exec(`
      insert into vulnerabilities (cve_id, source, title, kev_date, kev_due_date, exploited_in_wild) values
        ('CVE-2026-80325', 'cisa-kev', 'PingIDM', '2026-12-04', '2026-12-07', true),
        ('CVE-2026-80326', 'cisa-kev', 'PingIDM', '2026-12-04', '2026-12-07', true),
        ('${KEPT}', 'cisa-kev', 'Ivanti', '2026-01-29', '2026-02-01', true);
      insert into vulnerabilities (cve_id, source)
        select 'CVE-2020-' || g, 'nvd' from generate_series(1, 5000) g;
      insert into vulnerabilities (cve_id, source, is_kev) values ('CVE-2021-1', 'nvd', null);
      analyze vulnerabilities;
    `)
    await db.exec(migration('211_kev_reconcile_uses_index.sql'))
  }, 120_000)

  afterAll(async () => {
    await db?.close()
  })

  const row = async (cve) =>
    (await db.query('select * from vulnerabilities where cve_id = $1', [cve])).rows[0]
  const reconcile = async (ids, version = 'test') =>
    (await db.query('select reconcile_kev_catalog($1, $2) as r', [ids, version])).rows[0].r

  it('clears the two CVEs CISA removed and archives them as they stood', async () => {
    for (const cve of REMOVED) {
      const r = await row(cve)
      expect(r.is_kev, cve).toBe(false)
      expect(r.kev_date, cve).toBeNull()
      expect(r.exploited_in_wild, cve).toBe(false)
    }
    const { rows } = await db.query(
      `select cve_id, reason, row->>'kev_date' as kev_date from kev_unlisted_rows
       where cve_id = any($1) order by cve_id`,
      [REMOVED]
    )
    expect(rows).toEqual(
      REMOVED.map((cve_id) => ({ cve_id, reason: 'removed_by_cisa', kev_date: '2026-12-04' }))
    )
    expect((await row(KEPT)).is_kev).toBe(true)
  })

  it('finds flagged rows through the KEV indexes, not a read of the table', async () => {
    // The function's own query, so a rewrite that loses the index fails here.
    // Sequential scans are priced out because this table is small enough for
    // one to win. A filter the indexes cannot serve still never names them.
    const { rows } = await db.query(
      `select prosrc from pg_proc where proname = 'reconcile_kev_catalog'`
    )
    const from = rows[0].prosrc.match(/from vulnerabilities v\s+where [^;]+/)[0]
    const query = `select v.cve_id ${from.replace('p_cve_ids', "array['CVE-1']::text[]")}`
    await db.exec('set enable_seqscan = off')
    const plan = (await db.query(`explain ${query}`)).rows.map((r) => r['QUERY PLAN']).join('\n')
    await db.exec('reset enable_seqscan')
    expect(plan).toMatch(/idx_vulnerabilities_is_kev/)
    expect(plan).toMatch(/idx_vulns_kev/)
  })

  it('still clears a row flagged by either column, and leaves the rest', async () => {
    await db.exec(`
      insert into vulnerabilities (cve_id, source, kev_date) values ('CVE-2026-5555', 'cisa-kev', '2026-11-01');
      insert into vulnerabilities (cve_id, source, is_kev) values ('CVE-2026-6666', 'nvd', true);
    `)
    const out = await reconcile(catalogue(1200))
    expect(out).toMatchObject({ cleared: 2, cve_ids: ['CVE-2026-5555', 'CVE-2026-6666'] })
    expect((await row(KEPT)).is_kev).toBe(true)
    expect(await reconcile(catalogue(1200))).toMatchObject({ cleared: 0, cve_ids: [] })
  })

  it('keeps the guards: a short list is refused, a large removal is held', async () => {
    await expect(reconcile(catalogue(999))).rejects.toThrow(/refusing a catalogue of 999/)
    await db.exec(`insert into vulnerabilities (cve_id, source, kev_date)
                   select 'CVE-2030-' || g, 'cisa-kev', '2026-11-01' from generate_series(1, 26) g`)
    expect(await reconcile(catalogue(1200), 'bulk')).toMatchObject({ cleared: 0, held: 26 })
    expect((await row('CVE-2030-1')).is_kev).toBe(true)
  })

  it('lets only service_role call the reconcile', async () => {
    const can = async (role, fn) =>
      (await db.query('select has_function_privilege($1, $2, $3) as ok', [role, fn, 'EXECUTE']))
        .rows[0].ok
    for (const role of ['anon', 'authenticated']) {
      expect(await can(role, 'public.reconcile_kev_catalog(text[], text)')).toBe(false)
    }
    expect(await can('service_role', 'public.reconcile_kev_catalog(text[], text)')).toBe(true)
    expect(await can('service_role', 'public.clear_kev_flags(text[], text, text)')).toBe(false)
  })
})
