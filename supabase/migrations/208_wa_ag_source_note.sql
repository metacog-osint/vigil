-- 208. Reword the wa-ag-open-data source note
--
-- STATUS: not applied.
--
-- WHY
--
-- 174 inserts the source_licences row with "on conflict do nothing", so
-- rewording 174's text does not change the stored row. This brings the stored
-- note to the same words 174 now has. The terms are unchanged: no licence is
-- stated, commercial_use stays false and attribution stays required.
--
-- Touches one row. No new object, so no grants.

update public.source_licences
   set notes = 'Only databreachcause and cyberattacktype are taken, onto Vigil''s own wa-ag notice rows. '
               'No licence is stated in the dataset metadata; the cause is stored and shown as a US state '
               'government public record, credited to the Washington Attorney General (decided 16 Nov 2026).'
 where source_id = 'wa-ag-open-data';
