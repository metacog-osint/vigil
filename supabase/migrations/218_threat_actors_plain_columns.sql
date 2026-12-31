-- 218. Without an account, threat_actors gives its plain columns only
--
-- STATUS: NOT YET APPLIED.
--
-- Run this after 217 and after the pages that read threat_actors_open are
-- live. A page from before then asks the table for every column, which this
-- refuses.
--
-- A reader without an account may read the columns named below. The aliases,
-- description, technique list, metadata, summary and source address are read
-- through threat_actors_open (217), which decides row by row. The public home
-- page, the feeds and the origin and target country views name only columns in
-- this list.
--
-- technique_cooccurrence and sector_technique_correlation are built from
-- actor_techniques. 215 gives a reader without an account only cleared rows of
-- that table, so the two summaries follow it and need an account.
--
-- A column added to threat_actors later is closed to a reader without an
-- account until a migration grants it.
--
-- A signed-in reader and the service role keep what they had. Nothing is
-- deleted. Safe to run again.

begin;

revoke all on public.threat_actors from anon;
grant select (
  id, name, actor_type, first_seen, last_seen, target_sectors, target_countries,
  status, source, created_at, updated_at, trend_status, incident_velocity,
  incidents_7d, incidents_prev_7d, vulnerability_count,
  origin_country, origin_confidence, origin_source,
  surge, surge_claims_7d, surge_days_7d, surge_baseline_mean, surge_baseline_var,
  surge_p, surge_new_group, surge_window_end, surge_flagged_at
) on public.threat_actors to anon;

revoke all on public.technique_cooccurrence from anon;
revoke all on public.sector_technique_correlation from anon;
revoke execute on function public.get_technique_cooccurrence(uuid, integer) from public, anon;
grant execute on function public.get_technique_cooccurrence(uuid, integer) to authenticated, service_role;

commit;
