-- 215. Without an account, the claim and group profile tables give cleared rows only
--
-- STATUS: NOT YET APPLIED.
--
-- THE RULE
--
-- source_licences.commercial_use marks the sources whose rows may be served
-- again (136, 160). A reader without an account gets a row of the tables below
-- only when every source it names is marked:
--
--   incidents           every source in `source`, and the source of the victim
--                       country where the row has one
--   actor_techniques    `source`
--   actor_tools         `source`
--   actor_sites         `source`
--   leak_site_notices   every source in `source`
--
-- A row that names no source, or a source nobody has registered, is not given.
-- A signed-in reader gets what they had before. Nothing is deleted.
--
-- THE TWO VIEWS
--
-- Many claims were reported by a cleared source and by another one as well.
-- incidents_commercial (160) shows such a claim with the other source's fields
-- blanked, and the public pages and /api/feed read it. It ran with the
-- reader's own rights, so the rule above would take those claims out of it.
-- incidents_commercial and threat_actors_commercial therefore run with their
-- owner's rights from here on. They decide by themselves what may be shown,
-- column by column, and they stay read-only.
--
-- With the owner's rights, the row rule on incidents no longer reaches the
-- views, so each now leaves out placeholder rows itself. security_barrier
-- keeps a reader's filter from running on a row before the view has decided.
--
-- The two views show a reader without an account exactly what they did before.
--
-- THE LICENCE ROW
--
-- Ransomware.live's terms were read again on 29 December 2026.
--
-- Safe to run again.

begin;

-- ------------------------------------------------------------------
-- 1. The cleared sources, as one list
-- ------------------------------------------------------------------
--
-- The rules read it once per query, through (select ...), and not once per row.

create or replace function public.cleared_source_ids()
returns text[]
language sql
stable
set search_path = public
as $$
  select coalesce(array_agg(source_id), '{}') from source_licences where commercial_use;
$$;

comment on function public.cleared_source_ids() is
  'Ids of the sources whose rows may be served again (source_licences). See 215.';

revoke execute on function public.cleared_source_ids() from public;
grant execute on function public.cleared_source_ids() to anon, authenticated, service_role;

-- ------------------------------------------------------------------
-- 2. The views keep showing what they show
-- ------------------------------------------------------------------

create or replace view public.incidents_commercial
with (security_invoker = false, security_barrier = true) as
with licence as (
  select source_id from public.source_licences where commercial_use
)
select
  i.id as incident_id,
  i.actor_id,
  i.victim_name,
  i.incident_date,
  i.discovered_date,
  i.claim_date,
  s.sellable as sources,
  case when c.ok then i.victim_country end as victim_country,
  case when c.ok then i.victim_country_source end as victim_country_source,
  (i.victim_country is not null and not c.ok) as victim_country_withheld,
  case when s.all_sellable then i.victim_sector end as victim_sector,
  case when s.all_sellable then i.victim_website end as victim_website,
  case when s.all_sellable then i.status end as status,
  case when s.all_sellable then i.source_url end as source_url,
  (not s.all_sellable
     and (i.victim_sector is not null or i.victim_website is not null
          or i.status is not null or i.source_url is not null)) as detail_withheld
from public.incidents i
cross join lateral (
  select coalesce(array_agg(t.src order by t.src) filter (where t.ok), '{}') as sellable,
         coalesce(bool_and(t.ok), false) as all_sellable
  from (
    select distinct btrim(x) as src,
           lower(replace(btrim(x), '_', '-')) in (select source_id from licence) as ok
    from unnest(string_to_array(coalesce(i.source, ''), ',')) as x
    where btrim(x) <> ''
  ) t
) s
cross join lateral (
  select coalesce(
    lower(replace(btrim(i.victim_country_source), '_', '-')) in (select source_id from licence),
    false) as ok
) c
where cardinality(s.sellable) > 0
  and i.data_quality <> 'placeholder';

create or replace view public.threat_actors_commercial
with (security_invoker = false, security_barrier = true) as
with licence as (
  select source_id from public.source_licences where commercial_use
)
select
  ta.id as actor_id,
  ta.name,
  case when lower(replace(btrim(coalesce(ta.source, '')), '_', '-')) in (select source_id from licence)
       then 'source' else 'claims' end as listed_by
from public.threat_actors ta
where lower(replace(btrim(coalesce(ta.source, '')), '_', '-')) in (select source_id from licence)
   or exists (
     select 1
     from public.incidents i
     where i.actor_id = ta.id
       and i.data_quality <> 'placeholder'
       and exists (
         select 1 from unnest(string_to_array(coalesce(i.source, ''), ',')) as x
         where lower(replace(btrim(x), '_', '-')) in (select source_id from licence)
       )
   );

revoke all on public.incidents_commercial from anon, authenticated;
revoke all on public.threat_actors_commercial from anon, authenticated;
grant select on public.incidents_commercial to anon, authenticated, service_role;
grant select on public.threat_actors_commercial to anon, authenticated, service_role;

-- ------------------------------------------------------------------
-- 3. Claims
-- ------------------------------------------------------------------

drop policy if exists incidents_public_read on public.incidents;
drop policy if exists incidents_account_read on public.incidents;
drop policy if exists incidents_anon_cleared on public.incidents;

create policy incidents_account_read on public.incidents
  for select to authenticated
  using (data_quality <> 'placeholder');

create policy incidents_anon_cleared on public.incidents
  for select to anon
  using (
    data_quality <> 'placeholder'
    and btrim(coalesce(source, '')) <> ''
    and string_to_array(lower(replace(replace(source, ' ', ''), '_', '-')), ',')
        <@ (select public.cleared_source_ids())
    and (
      victim_country is null
      or lower(replace(btrim(coalesce(victim_country_source, '')), '_', '-'))
         = any ((select public.cleared_source_ids())::text[])
    )
  );

-- ------------------------------------------------------------------
-- 4. Group profiles and leak-site notices
-- ------------------------------------------------------------------

drop policy if exists actor_techniques_public_read on public.actor_techniques;
drop policy if exists actor_techniques_account_read on public.actor_techniques;
drop policy if exists actor_techniques_anon_cleared on public.actor_techniques;
create policy actor_techniques_account_read on public.actor_techniques
  for select to authenticated using (true);
create policy actor_techniques_anon_cleared on public.actor_techniques
  for select to anon
  using (lower(replace(btrim(source), '_', '-')) = any ((select public.cleared_source_ids())::text[]));

drop policy if exists actor_tools_public_read on public.actor_tools;
drop policy if exists actor_tools_account_read on public.actor_tools;
drop policy if exists actor_tools_anon_cleared on public.actor_tools;
create policy actor_tools_account_read on public.actor_tools
  for select to authenticated using (true);
create policy actor_tools_anon_cleared on public.actor_tools
  for select to anon
  using (lower(replace(btrim(source), '_', '-')) = any ((select public.cleared_source_ids())::text[]));

drop policy if exists actor_sites_public_read on public.actor_sites;
drop policy if exists actor_sites_account_read on public.actor_sites;
drop policy if exists actor_sites_anon_cleared on public.actor_sites;
create policy actor_sites_account_read on public.actor_sites
  for select to authenticated using (true);
create policy actor_sites_anon_cleared on public.actor_sites
  for select to anon
  using (lower(replace(btrim(source), '_', '-')) = any ((select public.cleared_source_ids())::text[]));

drop policy if exists leak_site_notices_public_read on public.leak_site_notices;
drop policy if exists leak_site_notices_account_read on public.leak_site_notices;
drop policy if exists leak_site_notices_anon_cleared on public.leak_site_notices;
create policy leak_site_notices_account_read on public.leak_site_notices
  for select to authenticated using (true);
create policy leak_site_notices_anon_cleared on public.leak_site_notices
  for select to anon
  using (
    btrim(coalesce(source, '')) <> ''
    and string_to_array(lower(replace(replace(source, ' ', ''), '_', '-')), ',')
        <@ (select public.cleared_source_ids())
  );

-- ------------------------------------------------------------------
-- 5. The licence, as read again
-- ------------------------------------------------------------------

update public.source_licences
   set checked_on = '2026-12-29',
       notes = 'Terms updated 19 December 2026 (sections 4 to 6). Free for non-commercial use '
         || 'with a credit wherever the data is shown. The raw data may not be published, and '
         || 'no API or feed may serve it again. Commercial use, including monetizing insights '
         || 'derived from the data, needs the owner''s written approval.',
       updated_at = now()
 where source_id = 'ransomware.live';

commit;
