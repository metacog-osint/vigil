-- 216. Contested claims: the ruling carries a role, the reference carries its title
--
-- contested_claims.decided_by holds the role that ruled (tic-analyst) and what
-- the ruling rests on. claim_values.entered_from and the reference's own row in
-- evidence_publishers hold its title, version and date. The copies that 212
-- kept in data_quality_findings.details take the same labels.
--
-- No figure, tier, ruling, handling, date or source changes. One transaction:
-- it stops, and keeps nothing, if any other column of a ruling or a value
-- would change or if an old label is left.

begin;

do $$
declare
  old_role  constant text := '^[A-Z]\. [A-Z]\. [A-Z][a-z]+,';
  old_ref   constant text := 'Scam Disruption: A Working Reference \([A-Z][a-z]+, v1\.0';
  new_ref   constant text := 'Scam Disruption: A Working Reference (v1.0';
  claims_before text;
  values_before text;
  n integer;
begin
  select md5(string_agg((to_jsonb(c) - 'decided_by' - 'updated_at')::text, '' order by c.id)) into claims_before
    from public.contested_claims c;
  select md5(string_agg((to_jsonb(v) - 'entered_from' - 'updated_at')::text, '' order by v.id)) into values_before
    from public.claim_values v;

  update public.contested_claims
    set decided_by = regexp_replace(decided_by, old_role, 'tic-analyst,')
    where decided_by ~ old_role;

  update public.claim_values
    set entered_from = regexp_replace(entered_from, old_ref, new_ref)
    where entered_from ~ old_ref;

  update public.evidence_publishers
    set publisher_id = 'scam-disruption-reference',
        display_name = regexp_replace(display_name, old_ref, new_ref),
        notes = replace(notes, 'Owner''s own compilation', 'The Intelligence Company''s own compilation')
    where display_name ~ old_ref;

  update public.data_quality_findings
    set details = regexp_replace(
          regexp_replace(details::text, old_ref, new_ref, 'g'),
          '"decided_by": "[A-Z]\. [A-Z]\. [A-Z][a-z]+,', '"decided_by": "tic-analyst,', 'g')::jsonb
    where details::text ~ old_ref
       or details::text ~ '"decided_by": "[A-Z]\. [A-Z]\. [A-Z][a-z]+,';

  if claims_before is distinct from (
       select md5(string_agg((to_jsonb(c) - 'decided_by' - 'updated_at')::text, '' order by c.id))
       from public.contested_claims c)
     or values_before is distinct from (
       select md5(string_agg((to_jsonb(v) - 'entered_from' - 'updated_at')::text, '' order by v.id))
       from public.claim_values v) then
    raise exception '216: a column other than the labels would change';
  end if;

  select (select count(*) from public.contested_claims where decided_by is not null and decided_by !~ '^tic-analyst,')
       + (select count(*) from public.claim_values where entered_from ~ old_ref)
       + (select count(*) from public.evidence_publishers where display_name ~ old_ref)
       + (select count(*) from public.data_quality_findings where details::text ~ old_ref)
    into n;
  if n <> 0 then
    raise exception '216: % rows still hold an old label', n;
  end if;
end $$;

commit;
