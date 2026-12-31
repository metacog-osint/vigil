-- 217. threat_actors_open: a group as it is shown without an account
--
-- STATUS: APPLIED 31 Dec 2026 (UTC).
--
-- The signed-out group pages read this view in place of the table. It has one
-- row for each group. It leaves out the technique list, the metadata and the
-- summary for every group. A group's aliases, description, sectors and target
-- countries are given only when its source may be served again
-- (source_licences.commercial_use, 136 and 160), or when Vigil wrote the row
-- itself (manual_curation). Every group keeps its name, type, dates, counts
-- and trend.
--
-- The view runs with its owner's rights, as incidents_commercial does since
-- 215, because it decides by itself what may be shown. security_barrier keeps
-- a reader's filter from running on a value the view leaves out, so a search
-- by a withheld alias finds nothing.
--
-- It also corrects one sentence in the VulnCheck row of source_licences: no
-- written consent was requested.
--
-- Nothing is deleted, and no table's access changes here. Safe to run again.

begin;

create or replace view public.threat_actors_open
with (security_invoker = false, security_barrier = true) as
select
  ta.id,
  ta.name,
  case when shown.ok then ta.aliases else '{}'::text[] end as aliases,
  ta.actor_type,
  ta.first_seen,
  ta.last_seen,
  case when shown.ok then ta.target_sectors else '{}'::text[] end as target_sectors,
  case when shown.ok then ta.target_countries else '{}'::text[] end as target_countries,
  case when shown.ok then ta.description end as description,
  ta.status,
  ta.source,
  ta.created_at,
  ta.updated_at,
  ta.trend_status,
  ta.incident_velocity,
  ta.incidents_7d,
  ta.incidents_prev_7d,
  ta.vulnerability_count,
  ta.origin_country,
  ta.origin_confidence,
  ta.origin_source,
  ta.surge,
  ta.surge_claims_7d,
  ta.surge_days_7d,
  ta.surge_baseline_mean,
  ta.surge_baseline_var,
  ta.surge_p,
  ta.surge_new_group,
  ta.surge_window_end,
  ta.surge_flagged_at
from public.threat_actors ta
cross join lateral (
  select ta.source = 'manual_curation'
      or lower(replace(btrim(coalesce(ta.source, '')), '_', '-'))
         = any ((select public.cleared_source_ids())::text[]) as ok
) shown;

comment on view public.threat_actors_open is
  'One row per group, as shown without an account. The text of a group whose '
  'source may not be served again is left out. See migration 217.';

revoke all on public.threat_actors_open from anon, authenticated;
grant select on public.threat_actors_open to anon, authenticated, service_role;

update public.source_licences
   set notes = replace(notes, 'Written consent requested from VulnCheck.',
                              'No written consent was requested.'),
       updated_at = now()
 where source_id = 'vulncheck'
   and notes like '%Written consent requested from VulnCheck.%';

commit;
