-- 210. "Unknown" is not a victim; a group's own site goes to a person
--
-- STATUS: NOT APPLIED.
--
-- WHY
--
-- Some leak-site posts name nobody. Measured 21:40 UTC 7 Dec 2026: 9 incidents
-- read 'ok' whose victim_name is "unknown" or "Unknown - <country>" (vexy's
-- "Unknown - United States", and Belgium, Bulgaria, China, Germany, Italy and
-- Spain). Each one counts as a claim in the group's totals, its surge test
-- (179) and the public pages, though it identifies no organisation.
--
-- incidents.data_quality is a generated column (077, last widened in 170). It
-- gains one rule: a name that is only "unknown", or "unknown" followed by a
-- dash or comma and a place name, reads 'placeholder', which takes it out of
-- the public read policy and the counts that skip placeholders. A name that
-- merely starts with the word ("Unknown Worlds Entertainment") has no
-- separator after it and stays 'ok'. Every earlier rule is kept exactly, in the
-- same order.
--
-- THE GROUP'S OWN SITE
--
-- whitearmor lists its own domain and its own social accounts as victims (4
-- rows on 7 Dec 2026). A generated column sees only victim_name, so it cannot
-- compare a name with the posting group's own sites; and whether a given post
-- is the group's advertisement or a claim against a look-alike domain is a
-- judgment (reminder 7). The rows are queued below for a person.
--
-- GRANTS
--
-- No new object. data_quality keeps its grants and 077's policy.

do $$
declare
  n integer;
begin
  -- the rule should catch about the 9 rows measured; far more means it
  -- matches something it was not written for
  select count(*) into n from public.incidents
   where data_quality = 'ok'
     and victim_name ~* '^\s*unknown\s*([-,]\s*[[:alpha:] .()''-]*)?$';
  if n > 50 then
    raise exception
      '210 would mark % incidents as placeholders, against 9 measured on 7 Dec 2026. '
      'Read them before widening the rule.', n;
  end if;
end
$$;

alter table public.incidents
  alter column data_quality set expression as (
    case
      when victim_name ~* '^\s*(company\s*id\s*:|audit\s+entity\s*:)' then 'placeholder'
      when victim_name ~ '\{\{.*\}\}|<%=|\$\{' then 'placeholder'
      when victim_name ~* '^\s*<h2[^>]*>\s*about\s*</h2>\s*<ul>\s*<li>\s*</li>\s*</ul>' then 'placeholder'
      when victim_name ~* '^\s*unknown\s*([-,]\s*[[:alpha:] .()''-]*)?$' then 'placeholder'
      when victim_name ~~ '%***%' then 'redacted'
      when victim_name ~ '\?\?' then 'redacted'
      else 'ok'
    end
  );

select public.record_finding(
  'victim_is_own_site',
  'Incidents whose victim is the posting group''s own site or account',
  'warning',
  'open',
  jsonb_build_object(
    'question', 'Mark these as placeholders, and should the worker skip a post whose victim matches the group''s own leak-site or social domains?',
    'rows', '4 whitearmor incidents naming whitearmor.cc, WhiteArmor.cc, https://t.me/whitearmorxd and https://x.com/WhiteArmorxd',
    'check_it_yourself', 'select i.id, i.victim_name, i.discovered_date from incidents i join threat_actors a on a.id = i.actor_id where a.name ilike ''%whitearmor%'' and i.victim_name ilike ''%whitearmor%'';',
    'raised_by', 'migration 210, 7 Dec 2026'
  )
);
