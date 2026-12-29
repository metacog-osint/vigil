-- 213: the Strike Force's $401.7 million, read at its source
--
-- 212 left this figure 'carried_forward', because its justice.gov page had not
-- been read. The page has now been read. It says the Crypto Seizure team "has
-- seized and forfeited $401,657,274.33" and announced forfeiture proceedings for
-- $80 million, which is what the row holds. The release is dated 12 November 2025
-- and the page says it was updated on 18 November 2025.
--
-- One row changes, and its number does not. The transaction stops if the row is
-- no longer as 212 left it. To reverse it, set verification back to
-- 'carried_forward', verified_on to null and notes to the text in 212.

begin;

do $$
declare
  n integer;
  row_id uuid;
begin
  update public.claim_values v set
    verification = 'verified',
    verified_on  = '2026-12-28',
    citation     = 'US Attorney''s Office release, 12 November 2025, updated 18 November 2025',
    notes        = 'Seized and forfeited, plus a separate $80 million forfeiture filing.'
  from public.contested_claims c
  where c.id = v.claim_id
    and c.claim_key = 'scam_center_strike_force_recovered'
    and v.measurement = 'measured'
    and v.value_text = '$401,657,274.33'
    and v.verification = 'carried_forward'
    and v.source_url like 'https://www.justice.gov/usao-dc/pr/new-scam-center-strike-force-%'
  returning v.id into row_id;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception '213: expected one row as 212 left it, found %', n;
  end if;

  -- Close the review-queue item that asked for this check.
  update public.data_quality_findings set
    status = 'resolved', resolved_at = now()
  where check_name = 'claim_value_unverified'
    and subject = 'scam_center_strike_force_recovered / ' || row_id::text
    and status = 'open';
end $$;

commit;
