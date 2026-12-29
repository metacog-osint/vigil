-- 214. A source that has not changed is not a short run, and one feed is retired
--
-- WHY
--
-- ofac-sdn asks when the Treasury list was last published before it downloads
-- it. When the date has not moved, the run stops there and reports
-- `unchanged: true` with no parsed count. feed_health (197) read that as 0 rows
-- against a floor of 900, so below_floor was true on every such day although
-- the last download, on 19 December 2026, read 1,082 rows.
--
-- WHAT CHANGES IN feed_health
--
--   last_rows, below_floor   read the last successful run that read the source.
--                            A run that found it unchanged is passed over, so a
--                            short download is still flagged on the days after.
--   last_run_unchanged       true when the last successful run found that the
--                            source had not changed since the run before
--   source_last_modified     the date the source itself gives for its file, for
--                            the feeds that store one in feed_cursors. A value
--                            in any other format reads null.
--
-- The two new columns are last, so nothing that selects the old ones changes.
-- sync_log is not changed.
--
-- THE RETIRED FEED
--
-- bgpstream: no run in sync_log has read Cisco's service. Every run from 20
-- September to 7 December 2026 logged the old fallback's fixed list as a
-- success, and since that fallback was removed every run has failed. Its row
-- leaves feed_expectations, so feed health stops counting it. Its run history
-- stays in sync_log. The row was: 1440 minutes, not critical, 'Routing
-- incidents.', no floor, no stall limit.
--
-- Safe to run again.

begin;

create or replace view public.feed_health
with (security_invoker = true) as
with runs as (
  select
    source,
    max(completed_at) filter (where status = 'success') as last_success_at,
    max(completed_at)                                   as last_attempt_at,
    max(completed_at) filter (where records_added > 0
                                and metadata ? 'new_counted') as last_new_at,
    min(completed_at) filter (where metadata ? 'new_counted') as new_counted_since
  from sync_log
  group by source
),
latest as (
  select distinct on (source)
    source, status, error_message, completed_at
  from sync_log
  order by source, completed_at desc
),
latest_success as (
  select distinct on (source)
    source,
    case
      when metadata -> 'result' ->> 'parsed' ~ '^[0-9]+$'
        then (metadata -> 'result' ->> 'parsed')::integer
      else records_processed
    end as last_rows
  from sync_log
  where status = 'success'
    and metadata -> 'result' ->> 'unchanged' is distinct from 'true'
  order by source, completed_at desc
),
last_check as (
  select distinct on (source)
    source,
    coalesce(metadata -> 'result' ->> 'unchanged' = 'true', false) as unchanged
  from sync_log
  where status = 'success'
  order by source, completed_at desc
)
select
  e.feed_id,
  e.expected_interval_minutes,
  e.critical,
  e.note,
  r.last_success_at,
  r.last_attempt_at,
  l.status                                                      as last_status,
  l.error_message                                               as last_error,
  round(extract(epoch from (now() - r.last_success_at)) / 60)::int
                                                                as minutes_since_success,
  case
    when r.last_success_at is null then 'never'
    when now() - r.last_success_at
         > make_interval(mins => e.expected_interval_minutes * 3) then 'stale'
    when now() - r.last_success_at
         > make_interval(mins => e.expected_interval_minutes)     then 'late'
    else 'fresh'
  end                                                           as state,
  c.cursor ->> 'snapshot_version'                               as snapshot_version,
  c.cursor ->> 'snapshot_published'                             as snapshot_published,
  e.stall_after_minutes,
  r.last_new_at,
  round(extract(epoch from (now() - r.last_new_at)) / 60)::int  as minutes_since_new,
  case
    when e.stall_after_minutes is null then null
    when r.last_success_at is null     then null
    when r.new_counted_since is null   then null
    else now() - coalesce(r.last_new_at, r.new_counted_since)
         > make_interval(mins => e.stall_after_minutes)
  end                                                           as stalled,
  r.new_counted_since,
  e.min_rows_per_run,
  s.last_rows,
  case
    when e.min_rows_per_run is null or s.last_rows is null then null
    else s.last_rows < e.min_rows_per_run
  end                                                           as below_floor,
  k.unchanged                                                   as last_run_unchanged,
  case
    when c.cursor ->> 'last_modified' ~
         '^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (0[1-9]|[12][0-9]|3[01]) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [0-9]{4} ([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9] GMT$'
      then (c.cursor ->> 'last_modified')::timestamptz
  end                                                           as source_last_modified
from feed_expectations e
left join runs           r on r.source = e.feed_id
left join latest         l on l.source = e.feed_id
left join latest_success s on s.source = e.feed_id
left join last_check     k on k.source = e.feed_id
left join feed_cursors   c on c.feed_id = e.feed_id;

comment on view public.feed_health is
  'Per-feed freshness: expected cadence against the last successful run. state '
  'is fresh / late / stale / never. A skipped run is not a successful one. '
  'state describes the check, not the data: for a snapshot source, '
  'snapshot_version and snapshot_published say how old the data is, and for a '
  'feed with stall_after_minutes, stalled says it has run without adding a '
  'record for longer than it does when working (null: not watched, or its '
  'count has not begun). last_new_at and stalled read only sync_log rows with '
  'metadata.new_counted, written from 167 on; new_counted_since is the first. '
  'below_floor (197) says the last successful run that read the source read '
  'fewer rows than min_rows_per_run (null: no floor, see '
  'feed_expectations.row_floor_note). last_run_unchanged and '
  'source_last_modified (214) say that the last run found the source unchanged, '
  'and the date the source gives for its own file.';

revoke all on public.feed_health from anon, authenticated;
grant select on public.feed_health to anon, authenticated, service_role;

delete from public.feed_expectations where feed_id = 'bgpstream';

commit;
