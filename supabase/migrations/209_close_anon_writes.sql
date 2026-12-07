-- 209. Close anonymous writes on analytics_events and tags
--
-- STATUS: not applied.
--
-- WHY
--
-- analytics_events: the policy "Allow anonymous event tracking" let anyone
-- with the public key insert unlimited rows (jsonb metadata, text page_path,
-- no size cap). The table holds 0 rows and the client only writes it when
-- VITE_ENABLE_ANALYTICS is set. Signed-in users may still write their own
-- events; anonymous callers may not.
--
-- tags: tags_user_scoped (ALL, public) used
--   CASE WHEN user_id IS NOT NULL THEN user_id = auth.uid()::text ELSE true END
-- with no separate check, so an anonymous caller could insert or rename a
-- shared tag (user_id null). Shared tags stay readable; only their owner
-- writes a tag, and shared tags are written by service_role only. 0 rows today.
--
-- No new object, so no new grants beyond the revokes below.

-- analytics_events
drop policy if exists "Allow anonymous event tracking" on public.analytics_events;
revoke insert, update on public.analytics_events from anon;
revoke update on public.analytics_events from authenticated;
drop policy if exists analytics_events_own_insert on public.analytics_events;
create policy analytics_events_own_insert on public.analytics_events
  for insert to authenticated
  with check (user_id = (auth.uid())::text);

-- tags
drop policy if exists tags_user_scoped on public.tags;
revoke insert, update, delete on public.tags from anon;
drop policy if exists tags_read on public.tags;
create policy tags_read on public.tags
  for select to anon, authenticated
  using (user_id is null or user_id = (auth.uid())::text);
drop policy if exists tags_own_write on public.tags;
create policy tags_own_write on public.tags
  for all to authenticated
  using (user_id = (auth.uid())::text)
  with check (user_id = (auth.uid())::text);
