-- 219. Drop the empty team, tenant, provisioning, integration and webhook tables
--
-- STATUS: APPLIED 31 Dec 2026 (UTC).
--
-- The app no longer has the features these tables served, and no job or Edge
-- Function reads or writes them. Sixteen tables and six functions go. No row
-- is lost: the migration locks every table, counts it, and stops with nothing
-- changed if any of them holds a row.
--
-- Kept tables that refer to a team keep their team_id column, which is empty
-- everywhere, and lose the foreign key to teams. Their policies lose the team
-- half and keep the owner half, so a signed-in user reaches exactly the rows
-- they reached before. audit_log_settings holds settings per team only, so
-- with no teams it has no policy and stays closed to the browser roles.
--
-- Nothing here uses CASCADE: an object that still depends on one of these
-- stops the migration instead of being dropped with it.
--
-- Apply it after the app version without the Integrations panel is live.

begin;

set local lock_timeout = '5s';

do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array[
    'tenants', 'tenant_branding', 'tenant_members', 'tenant_invitations',
    'teams', 'team_members', 'team_invitations', 'team_activity_log',
    'team_watchlists', 'team_watchlist_items',
    'scim_users', 'scim_tokens',
    'user_integrations', 'integration_logs', 'outbound_webhooks', 'alert_webhooks'
  ]
  loop
    execute format('lock table public.%I in access exclusive mode', t);
    execute format('select count(*) from public.%I', t) into n;
    if n > 0 then
      raise exception '219 stopped: public.% holds % row(s)', t, n;
    end if;
  end loop;
end
$$;

-- 1. Policies on kept tables: the owner half stays, the team half goes.

alter policy audit_log_select on public.audit_log
  using (user_id = (auth.uid())::text);

alter policy vendors_access on public.vendors
  using ((user_id)::text = (auth.uid())::text)
  with check ((user_id)::text = (auth.uid())::text);

alter policy vendor_assessments_access on public.vendor_assessments
  using (exists (
    select 1 from public.vendors v
     where v.id = vendor_assessments.vendor_id and (v.user_id)::text = (auth.uid())::text))
  with check (exists (
    select 1 from public.vendors v
     where v.id = vendor_assessments.vendor_id and (v.user_id)::text = (auth.uid())::text));

alter policy vendor_risk_events_access on public.vendor_risk_events
  using (exists (
    select 1 from public.vendors v
     where v.id = vendor_risk_events.vendor_id and (v.user_id)::text = (auth.uid())::text))
  with check (exists (
    select 1 from public.vendors v
     where v.id = vendor_risk_events.vendor_id and (v.user_id)::text = (auth.uid())::text));

drop policy audit_log_settings_read on public.audit_log_settings;
drop policy audit_log_settings_write on public.audit_log_settings;

-- 2. Foreign keys from kept tables to teams.

alter table public.asset_groups       drop constraint asset_groups_team_id_fkey;
alter table public.assets             drop constraint assets_team_id_fkey;
alter table public.audit_log          drop constraint audit_log_team_id_fkey;
alter table public.audit_log_settings drop constraint audit_log_settings_team_id_fkey;
alter table public.custom_ioc_lists   drop constraint custom_ioc_lists_team_id_fkey;
alter table public.investigations     drop constraint investigations_team_id_fkey;
alter table public.vendors            drop constraint vendors_team_id_fkey;

-- 3. The two functions that return rows of user_integrations go before it.

drop function public.get_user_integrations(text);
drop function public.get_integrations_for_notification(text, text);

-- 4. The tables, in one statement because they refer to each other.

drop table
  public.team_watchlist_items, public.team_watchlists, public.team_activity_log,
  public.team_invitations, public.team_members, public.teams,
  public.tenant_branding, public.tenant_invitations, public.tenant_members, public.tenants,
  public.scim_tokens, public.scim_users,
  public.integration_logs, public.user_integrations,
  public.outbound_webhooks, public.alert_webhooks;

-- 5. The functions only those tables and policies used.

drop function public.is_team_member(uuid);
drop function public.is_team_admin(uuid);
drop function public.auto_generate_webhook_secret();
drop function public.generate_webhook_secret();

commit;
