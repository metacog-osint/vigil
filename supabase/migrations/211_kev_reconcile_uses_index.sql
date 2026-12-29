-- 211: the KEV removal step reads the KEV rows, not the whole table
--
-- After each complete cisa-kev run, reconcile_kev_catalog (180) clears the KEV
-- columns on any row CISA's catalogue no longer lists. From 25 November 2026
-- every call was cancelled by the 8-second statement timeout of the API's
-- role, so nothing CISA removed was cleared.
--
-- THE CAUSE, measured on 28 December 2026
--
-- The function looked for flagged rows with
--     coalesce(v.is_kev, false) or v.kev_date is not null
-- An expression around is_kev cannot match the partial index on is_kev, and an
-- OR needs both sides indexed, so Postgres read all 70,845 rows to find 1,872.
-- That took 13.7 seconds with part of the table on disk and 1.0 second with
-- it in memory. The calls that finished averaged 7.1 seconds and the slowest
-- took 7.9, so it failed now and then from 20 November and always from the
-- 25th.
--
--     v.is_kev or v.kev_date is not null
-- picks the same rows: a null is_kev is no more true than a false one. It uses
-- idx_vulnerabilities_is_kev and idx_vulns_kev, and the lookup took 131 ms
-- from disk and 7 ms from memory.
--
-- WHAT THIS DOES
--
-- 1. Replaces both functions' filters with the indexed form. The guards, the
--    archive, the findings and the grants are as 180 left them.
-- 2. Clears the two CVEs CISA removed while the step was failing, by name:
--    CVE-2026-80325 and CVE-2026-80326 (Ping Identity PingIDM, added
--    4 December). They are in catalogue 2026.12.16 and absent from 2026.12.28.
--    Both rows are copied to kev_unlisted_rows first.
--
-- REVERSING IT
--
-- The statement in 180's header restores a cleared row from kev_unlisted_rows.
-- Loading 180's two function bodies again restores the old filter.

begin;

create or replace function public.clear_kev_flags(p_cve_ids text[], p_reason text, p_catalog_version text)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  insert into kev_unlisted_rows (cve_id, row, reason, catalog_version)
  select v.cve_id, to_jsonb(v), p_reason, p_catalog_version
  from vulnerabilities v
  where v.cve_id = any(p_cve_ids)
    and (v.is_kev or v.kev_date is not null);

  update vulnerabilities v set
    kev_date                = null,
    kev_date_added          = null,
    kev_due_date            = null,
    is_kev                  = false,
    exploited_in_wild       = false,
    ransomware_campaign_use = false,
    ransomware_use          = null
  where v.cve_id = any(p_cve_ids)
    and (v.is_kev or v.kev_date is not null);
  get diagnostics n = row_count;

  perform record_finding(
    'kev_unlisted', c, 'info', 'auto_resolved',
    jsonb_build_object('reason', p_reason, 'catalog_version', p_catalog_version,
                       'note', 'Not in CISA''s KEV catalogue; KEV columns cleared, row kept in kev_unlisted_rows.'))
  from unnest(p_cve_ids) as c;

  return n;
end;
$$;

revoke execute on function public.clear_kev_flags(text[], text, text) from public, anon, authenticated, service_role;

create or replace function public.reconcile_kev_catalog(p_cve_ids text[], p_catalog_version text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  unlisted text[];
  cleared integer := 0;
begin
  if coalesce(cardinality(p_cve_ids), 0) < 1000 then
    raise exception 'reconcile_kev_catalog: refusing a catalogue of % entries (expected over 1,000)',
      coalesce(cardinality(p_cve_ids), 0);
  end if;

  -- Keep this filter free of coalesce(): see the header.
  select coalesce(array_agg(v.cve_id order by v.cve_id), '{}')
    into unlisted
  from vulnerabilities v
  where (v.is_kev or v.kev_date is not null)
    and not exists (select 1 from unnest(p_cve_ids) as c(id) where c.id = v.cve_id);

  if cardinality(unlisted) > 25 then
    perform record_finding(
      'kev_unlisted_bulk', coalesce(p_catalog_version, 'unknown'), 'warning', 'open',
      jsonb_build_object('count', cardinality(unlisted), 'sample', unlisted[1:25],
                         'note', 'More rows flagged KEV than CISA lists; none cleared. A person decides.'));
    return jsonb_build_object('cleared', 0, 'held', cardinality(unlisted), 'catalog_version', p_catalog_version);
  end if;

  if cardinality(unlisted) > 0 then
    cleared := clear_kev_flags(unlisted, 'not_in_catalog', p_catalog_version);
  end if;

  return jsonb_build_object('cleared', cleared, 'cve_ids', to_jsonb(unlisted),
                            'catalog_version', p_catalog_version);
end;
$$;

revoke execute on function public.reconcile_kev_catalog(text[], text) from public, anon, authenticated;
grant execute on function public.reconcile_kev_catalog(text[], text) to service_role;

select public.clear_kev_flags(array['CVE-2026-80325', 'CVE-2026-80326'], 'removed_by_cisa', '2026.12.28');

do $$
declare
  still_flagged integer;
begin
  select count(*) into still_flagged from public.vulnerabilities
  where cve_id in ('CVE-2026-80325', 'CVE-2026-80326')
    and (is_kev or kev_date is not null);
  if still_flagged > 0 then
    raise exception '211: % of the two still flagged', still_flagged;
  end if;
end $$;

commit;
