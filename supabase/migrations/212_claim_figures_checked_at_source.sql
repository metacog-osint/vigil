-- 212: the contested-claim figures, read against their sources
--
-- 146 entered 17 figures from a compilation and marked every one
-- 'carried_forward', because none had been read at its source. On 28 December
-- 2026 each source was opened and searched for its figure.
--
-- WHAT THE CHECK FOUND
--
--   14 figures are in a source that names them. They become 'verified'.
--    2 rest on coverage nobody has named or found. They become 'unconfirmed'.
--    1 (the $401.7 million) stays 'carried_forward'. The justice.gov page did
--      not load, and a copy on another site is not the source.
--
-- Four stored details were wrong:
--   * IC3's losses for people aged 60 and over rose 59%. The 37% stored beside
--     them is the rise in complaints.
--   * $7,277,868,919 is not a typing error. IC3 prints it on page 55 of the same
--     report, for a different category.
--   * The state newspaper counted 455 women at KK Park, not 445.
--   * The 694% was published on 5 March 2026, so it was not a January figure.
--
-- Four rulings change with them. The other three rulings stand, and KK Park
-- still has none.
--
-- HOW IT WORKS
--
-- Section 1 lists the result for each figure, one row a figure. Section 2 stops
-- unless the live rows are still as 146 left them. Section 3 keeps a copy of
-- every row about to change. Sections 4 to 7 make the changes, and section 8
-- counts the result. It is one transaction: if any part fails, none is kept.
--
-- REVERSING IT
--
-- data_quality_findings holds each row as it was, in details -> 'before', under
-- the check names claim_value_before_212 and claim_ruling_before_212.

begin;

-- ---------------------------------------------------------------------------
-- 1. What the check found. claim_key, publisher and measurement together pick
--    out one row of 146. A null in a new_ column leaves that field alone.
-- ---------------------------------------------------------------------------
create temporary table claim_check (
  claim_key     text not null,
  publisher_id  text not null,
  measurement   text not null,
  verification  text not null,
  source_url    text,
  citation      text,
  notes         text,
  new_publisher text,
  new_numeric   numeric,
  new_text      text,
  new_as_of     date,
  primary key (claim_key, publisher_id, measurement)
) on commit drop;

insert into claim_check values
  -- Sanctions-related growth
  ('sanctions_related_crypto_growth_2025', 'trm-labs', 'estimated', 'verified',
   'https://www.trmlabs.com/resources/blog/2026-crypto-crime-report-key-insights-trm-identifies-record-usd-158-billion-in-illicit-crypto-flows-in-2025-reversing-a-multi-year-decline',
   '2026 Crypto Crime Report: Key Insights, 10 January 2026',
   'Sanctions-related activity grew over 400% year over year.', null, null, null, null),
  ('sanctions_related_crypto_growth_2025', 'chainalysis', 'estimated', 'verified',
   'https://www.chainalysis.com/blog/crypto-sanctions-2026/',
   'Crypto Sanctions: 2026 Crypto Crime Report, 5 March 2026',
   'Value received by sanctioned entities rose 694%, to $104 billion.', null, null, null, '2026-03-05'),
  ('sanctions_related_crypto_growth_2025', 'unattributed-secondary', 'reported', 'unconfirmed',
   null, null,
   'Recorded as coverage that gave this figure as TRM Labs''. No such page was found on 28 December 2026.',
   null, null, null, null),

  -- A7A5 volume
  ('a7a5_stablecoin_volume_2025', 'trm-labs', 'estimated', 'verified',
   'https://www.trmlabs.com/reports-and-whitepapers/2026-crypto-crime-report',
   '2026 Crypto Crime Report',
   'Total volume processed in 2025.', null, null, null, null),
  ('a7a5_stablecoin_volume_2025', 'chainalysis', 'estimated', 'verified',
   'https://www.chainalysis.com/blog/crypto-sanctions-2026/',
   'Crypto Sanctions: 2026 Crypto Crime Report, 5 March 2026',
   'Transactions in "just 10 months".', null, null, null, null),

  -- Scam receipts
  ('global_crypto_scam_losses_2025', 'chainalysis', 'measured', 'verified',
   'https://www.chainalysis.com/blog/crypto-scams-2026/',
   '2026 Crypto Crime Report: Scams, 13 January 2026',
   'At least $14 billion received on-chain, at addresses identified so far.', null, null, null, null),
  ('global_crypto_scam_losses_2025', 'chainalysis', 'projected', 'verified',
   'https://www.chainalysis.com/blog/crypto-scams-2026/',
   '2026 Crypto Crime Report: Scams, 13 January 2026',
   'The text projects that the total could exceed $17 billion, because the firm''s annual estimates grow by an average of 24% between reports. Its headline calls $17 billion an estimate.',
   null, null, null, null),
  ('global_crypto_scam_losses_2025', 'unattributed-secondary', 'reported', 'unconfirmed',
   null, null,
   'Recorded as coverage of TRM Labs that omitted the word "projected". No such page was found on 28 December 2026.',
   null, null, null, null),

  -- Losses of people aged 60 and over
  ('ic3_elder_losses_2025', 'fbi-ic3', 'reported', 'verified',
   'https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf',
   '2025 IC3 Annual Report, page 44',
   'Losses rose 59%. Complaints rose 37%, to 201,266.', null, 7.748, null, null),
  ('ic3_elder_losses_2025', 'the-block', 'reported', 'verified',
   'https://www.theblock.co/news/ecosystems/2026-04-12-fbi-says-crypto-related-fraud-losses-hit-record-11-4-billion-in-2025-with-seniors-bearing-the-brunt-397134',
   'The Block, 12 April 2026',
   'The IC3 figure, rounded up. Its 59% rise matches the IC3 report.', null, null, null, null),

  -- Cryptocurrency investment fraud
  ('ic3_crypto_investment_fraud_2025', 'fbi-ic3', 'reported', 'verified',
   'https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf',
   '2025 IC3 Annual Report, page 53',
   'Cryptocurrency investment fraud: 61,559 complaints. Losses rose 25% and complaints 48%.',
   null, null, null, null),
  ('ic3_crypto_investment_fraud_2025', 'unattributed-secondary', 'reported', 'verified',
   'https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf',
   '2025 IC3 Annual Report, page 55',
   'The Investment crime type, among complaints with a cryptocurrency link.',
   'fbi-ic3', 7.277868919, '$7,277,868,919', null),

  -- UK bitcoin seizure
  ('uk_met_btc_seizure_valuation', 'chainalysis', 'reported', 'verified',
   'https://www.chainalysis.com/blog/crypto-scams-2026/',
   '2026 Crypto Crime Report: Scams, 13 January 2026',
   'The value of over 61,000 bitcoin when the report was written.', null, null, 'around GBP 5 billion', '2026-01-13'),
  ('uk_met_btc_seizure_valuation', 'unattributed-secondary', 'reported', 'verified',
   'https://www.theregister.com/2025/09/30/met_police_bitcoin_fraud/',
   'The Register, 30 September 2025',
   'The value when the bitcoin was seized. The same article gives more than GBP 5.5 billion at September 2025 prices.',
   'the-register', null, 'around USD 404 million when seized', null),

  -- Scam Center Strike Force
  ('scam_center_strike_force_recovered', 'doj', 'reported', 'verified',
   'https://www.irs.gov/compliance/criminal-investigation/dc-scam-center-strike-force-seizures-of-cryptocurrency-from-chinese-transnational-criminals-tops-580-million',
   'US Attorney''s Office release, as published by IRS Criminal Investigation, 26 February 2026',
   'Freezes and seizures. The text gives more than $578 million for freezing, seizing and forfeiting.',
   null, null, null, '2026-02-26'),
  ('scam_center_strike_force_recovered', 'doj', 'measured', 'carried_forward',
   'https://www.justice.gov/usao-dc/pr/new-scam-center-strike-force-battles-southeast-asian-crypto-investment-fraud-targeting',
   'US Attorney''s Office release, 12 November 2025',
   'Seized and forfeited, plus a separate $80 million forfeiture filing. The page did not load on 28 December 2026, so this has not been read at source.',
   null, null, null, '2025-11-12'),

  -- KK Park
  ('kk_park_detained_october_2025', 'myanmar-state-media', 'claimed', 'verified',
   'https://www.gnlm.com.mm/tatmadaw-reoccupies-laykaekaw-area/',
   'Global New Light of Myanmar, 20 October 2025',
   'The newspaper gives 1,645 men and 455 women in a total of 2,198. The other 98 are security guards, according to Al Jazeera on 21 October 2025.',
   null, null, null, null);

-- ---------------------------------------------------------------------------
-- 2. Stop unless the live rows are still as 146 left them.
-- ---------------------------------------------------------------------------
do $$
declare
  n integer;
begin
  select count(*) into n
  from claim_check k
  join public.contested_claims c on c.claim_key = k.claim_key
  join public.claim_values v on v.claim_id = c.id
    and v.publisher_id = k.publisher_id and v.measurement = k.measurement
  where v.verification = 'carried_forward' and v.verified_on is null and v.source_url is null;
  if n <> 17 or (select count(*) from claim_check) <> 17
     or (select count(*) from public.claim_values) <> 17 then
    raise exception '212: expected the 17 figures of migration 146 unchanged, found % of %',
      n, (select count(*) from public.claim_values);
  end if;

  select count(*) into n from public.contested_claims
  where updated_at = created_at
    and claim_key in ('sanctions_related_crypto_growth_2025', 'ic3_elder_losses_2025',
                      'ic3_crypto_investment_fraud_2025', 'scam_center_strike_force_recovered');
  if n <> 4 then
    raise exception '212: expected 4 rulings unchanged since migration 146, found %', n;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Keep each row as it was.
-- ---------------------------------------------------------------------------
select public.record_finding(
  'claim_value_before_212', c.claim_key || ' / ' || v.id::text, 'info', 'auto_resolved',
  jsonb_build_object('before', to_jsonb(v), 'note', 'The row before its figure was read at source.'))
from public.claim_values v
join public.contested_claims c on c.id = v.claim_id;

select public.record_finding(
  'claim_ruling_before_212', c.claim_key, 'info', 'auto_resolved',
  jsonb_build_object('before', to_jsonb(c), 'note', 'The claim before its ruling was reworded.'))
from public.contested_claims c
where c.claim_key in ('sanctions_related_crypto_growth_2025', 'ic3_elder_losses_2025',
                      'ic3_crypto_investment_fraud_2025', 'scam_center_strike_force_recovered');

-- ---------------------------------------------------------------------------
-- 4. A named publisher for the seizure-date value, in place of 'unattributed'.
-- ---------------------------------------------------------------------------
insert into public.evidence_publishers
  (publisher_id, display_name, tier, tier_rationale, publisher_type, checked_on)
values
  ('the-register', 'The Register', 2,
   'Specialist trade press. Reports others'' figures, and its valuations are its own arithmetic.',
   'press', '2026-12-28')
on conflict (publisher_id) do nothing;

-- ---------------------------------------------------------------------------
-- 5. The figures.
-- ---------------------------------------------------------------------------
update public.claim_values v set
  verification  = k.verification,
  verified_on   = case when k.verification = 'verified' then date '2026-12-28' end,
  source_url    = k.source_url,
  -- The endnote number moves in beside the document it belongs to.
  entered_from  = concat_ws(', ', v.entered_from, v.citation),
  citation      = k.citation,
  notes         = k.notes,
  publisher_id  = coalesce(k.new_publisher, v.publisher_id),
  value_numeric = coalesce(k.new_numeric, v.value_numeric),
  value_text    = coalesce(k.new_text, v.value_text),
  as_of         = coalesce(k.new_as_of, v.as_of),
  -- IC3's second figure is its own, so it no longer repeats the first.
  derived_from  = case when k.new_publisher is null then v.derived_from end
from claim_check k
join public.contested_claims c on c.claim_key = k.claim_key
where v.claim_id = c.id
  and v.publisher_id = k.publisher_id
  and v.measurement = k.measurement;

-- The Strike Force's running total, which is later than both stored figures.
insert into public.claim_values
  (claim_id, publisher_id, value_numeric, value_text, measurement, as_of,
   source_url, citation, verification, verified_on, entered_from, notes)
select c.id, 'doj', 1082.260157, '$1,082,260,156.82', 'reported', '2026-12-17',
       'https://www.justice.gov/index.php/usao-dc/scam-center-strike-force',
       'Scam Center Strike Force page, updated 17 December 2026',
       'verified', '2026-12-28', 'The source itself',
       'Restrained, which is not the same as seized or forfeited.'
from public.contested_claims c
where c.claim_key = 'scam_center_strike_force_recovered';

-- ---------------------------------------------------------------------------
-- 6. The four rulings. The signer stays the same, and the date becomes the day
--    this runs.
-- ---------------------------------------------------------------------------
update public.contested_claims c set
  resolution = r.resolution,
  handling   = r.handling,
  scope_note = coalesce(r.scope_note, c.scope_note),
  decided_by = split_part(c.decided_by, ',', 1) || ', after the source check of 28 December 2026',
  decided_at = now(),
  updated_at = now()
from (values
  ('sanctions_related_crypto_growth_2025', 'prefer_one',
   'Attribute the 694% to Chainalysis. TRM Labs'' figure is more than 400%.',
   null),
  ('ic3_elder_losses_2025', 'prefer_one',
   'Use the FBI''s own figure of approximately $7.7 billion, up 59%. Complaints rose 37%.',
   null),
  ('ic3_crypto_investment_fraud_2025', 'prefer_one',
   'Use $7.228 billion for cryptocurrency investment fraud, and name the category with the figure.',
   'Both figures are in the same IC3 report. $7.228 billion is cryptocurrency investment fraud. $7,277,868,919 is the Investment crime type among complaints with a cryptocurrency link.'),
  ('scam_center_strike_force_recovered', 'prefer_one',
   'Use the Strike Force''s own total of about $1.08 billion restrained, and give its date of 17 December 2026. The $580 million of February 2026 counted freezes and seizures.',
   'Three measures on three dates. $401.7 million was seized and forfeited by November 2025, $580 million was frozen and seized by February 2026, and $1.08 billion was restrained by December 2026.')
) as r(claim_key, resolution, handling, scope_note)
where c.claim_key = r.claim_key;

-- ---------------------------------------------------------------------------
-- 7. Close the review-queue items that asked for this check.
-- ---------------------------------------------------------------------------
update public.data_quality_findings f set
  status = 'resolved', resolved_at = now()
from public.claim_values v
join public.contested_claims c on c.id = v.claim_id
where v.verification = 'verified'
  and f.check_name = 'claim_value_unverified'
  and f.subject = c.claim_key || ' / ' || v.id::text
  and f.status = 'open';

-- ---------------------------------------------------------------------------
-- 8. Count the result, and undo everything if it is not what was meant.
-- ---------------------------------------------------------------------------
do $$
declare
  got text;
begin
  select string_agg(verification || '=' || n, ' ' order by verification) into got
  from (select verification, count(*) as n from public.claim_values group by 1) t;
  if got is distinct from 'carried_forward=1 unconfirmed=2 verified=15' then
    raise exception '212: unexpected result: %', got;
  end if;

  if exists (select 1 from public.claim_values
             where verification = 'verified' and (source_url is null or citation is null)) then
    raise exception '212: a verified figure has no source';
  end if;
  if (select count(*) from public.contested_claims where updated_at > created_at) <> 4 then
    raise exception '212: expected exactly 4 rulings to change';
  end if;
end $$;

commit;
