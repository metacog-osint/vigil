// @vitest-environment node
/**
 * Migration 219 drops the empty team, tenant, provisioning, integration and
 * webhook tables. It must refuse when any of them holds a row, and a signed-in
 * user must reach the same rows of the kept tables before and after it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freshDatabase, migration } from './pg.js'

const FILE = '219_drop_empty_team_tables.sql'
const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

const PLAIN = [
  'tenants',
  'tenant_branding',
  'tenant_members',
  'tenant_invitations',
  'team_invitations',
  'team_activity_log',
  'team_watchlists',
  'team_watchlist_items',
  'scim_users',
  'scim_tokens',
  'integration_logs',
  'outbound_webhooks',
]
const DROPPED = [...PLAIN, 'teams', 'team_members', 'user_integrations', 'alert_webhooks']
const TEAM_KEYED = ['asset_groups', 'assets', 'custom_ioc_lists', 'investigations']
const KEPT = [
  ...TEAM_KEYED,
  'audit_log',
  'audit_log_settings',
  'vendors',
  'vendor_assessments',
  'vendor_risk_events',
]

const id = 'id uuid primary key default gen_random_uuid()'
const teamFk = 'team_id uuid references teams (id) on delete set null'
const viaVendor = (t) => `exists (select 1 from vendors v where v.id = ${t}.vendor_id
  and (v.user_id::text = auth.uid()::text or (v.team_id is not null and is_team_member(v.team_id))))`

const SCHEMA = `
  create table teams (${id}, owner_id varchar(255));
  create table team_members (${id}, team_id uuid references teams (id), user_id varchar(255), role text);
  create table user_integrations (${id}, user_id text, is_enabled boolean);
  create table alert_webhooks (${id}, user_id varchar(255), secret varchar(255));
  ${PLAIN.map((t) => `create table ${t} (${id});`).join('\n')}

  create function is_team_member(p_team uuid) returns boolean language sql stable security definer as $$
    select exists (select 1 from team_members m where m.team_id = p_team and m.user_id = auth.uid()::text) $$;
  create function is_team_admin(p_team uuid) returns boolean language sql stable security definer as $$
    select exists (select 1 from teams t where t.id = p_team and t.owner_id = auth.uid()::text) $$;
  create function get_user_integrations(p_user_id text) returns setof user_integrations language sql as $$
    select * from user_integrations where user_id = p_user_id $$;
  create function get_integrations_for_notification(p_user_id text, p_type text)
    returns setof user_integrations language sql as $$ select * from user_integrations $$;
  create function generate_webhook_secret() returns varchar language sql as $$ select 'x'::varchar $$;
  create function auto_generate_webhook_secret() returns trigger language plpgsql as $$
    begin new.secret := generate_webhook_secret(); return new; end $$;
  create trigger trigger_webhook_secret before insert on alert_webhooks
    for each row execute function auto_generate_webhook_secret();

  ${TEAM_KEYED.map((t) => `create table ${t} (${id}, user_id varchar(255), ${teamFk});`).join('\n')}
  create table audit_log (${id}, user_id text, ${teamFk});
  create table audit_log_settings (team_id uuid primary key references teams (id) on delete cascade);
  create table vendors (${id}, user_id varchar(255), ${teamFk});
  create table vendor_assessments (${id}, vendor_id uuid references vendors (id));
  create table vendor_risk_events (${id}, vendor_id uuid references vendors (id));

  ${KEPT.map((t) => `alter table ${t} enable row level security;`).join('\n')}
  create policy audit_log_select on audit_log for select to authenticated
    using (user_id = auth.uid()::text or (team_id is not null and is_team_admin(team_id)));
  create policy audit_log_settings_read on audit_log_settings for select to authenticated
    using (is_team_member(team_id));
  create policy audit_log_settings_write on audit_log_settings for all to authenticated
    using (is_team_admin(team_id)) with check (is_team_admin(team_id));
  create policy vendors_access on vendors for all to authenticated
    using (user_id::text = auth.uid()::text or (team_id is not null and is_team_member(team_id)))
    with check (user_id::text = auth.uid()::text or (team_id is not null and is_team_member(team_id)));
  ${['vendor_assessments', 'vendor_risk_events']
    .map(
      (t) => `create policy ${t}_access on ${t} for all to authenticated
        using (${viaVendor(t)}) with check (${viaVendor(t)});`
    )
    .join('\n')}
  grant usage on schema auth to authenticated;
  grant select, insert on all tables in schema public to authenticated;

  insert into audit_log (user_id) values ('${ME}'), ('${OTHER}');
  insert into vendors (user_id) values ('${ME}'), ('${OTHER}');
  insert into vendor_assessments (vendor_id) select id from vendors;
  insert into vendor_risk_events (vendor_id) select id from vendors;
`

const READ = [
  'audit_log',
  'audit_log_settings',
  'vendors',
  'vendor_assessments',
  'vendor_risk_events',
]

describe('219 drops the empty team tables', () => {
  let db
  let before

  beforeAll(async () => {
    db = await freshDatabase({ schema: SCHEMA })
  }, 60_000)
  afterAll(() => db?.close())

  const tables = async () =>
    (
      await db.query(
        `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`
      )
    ).rows
      .map((r) => r.relname)
      .sort()

  const as = async (user, run) => {
    await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated`)
    try {
      return await run()
    } finally {
      await db.exec('reset role')
    }
  }

  const seen = () =>
    as(ME, async () => {
      const out = {}
      for (const t of READ) out[t] = (await db.query(`select * from ${t}`)).rows
      return out
    })

  it('stops and changes nothing when a table holds a row', async () => {
    await db.exec(`insert into scim_users default values`)
    await expect(db.exec(migration(FILE))).rejects.toThrow(/scim_users holds 1 row/)
    await db.exec('rollback')
    expect(await tables()).toEqual([...KEPT, ...DROPPED].sort())
    await db.exec(`delete from scim_users`)
  })

  it('drops the tables and the functions when they are empty', async () => {
    before = await seen()
    await db.exec(migration(FILE))
    expect(await tables()).toEqual([...KEPT].sort())
    const { rows } = await db.query(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace
        and proname ~ 'team|webhook|integration'`
    )
    expect(rows).toEqual([])
  })

  it('leaves a signed-in user the same rows', async () => {
    expect(before.audit_log).toHaveLength(1)
    expect(before.vendors).toHaveLength(1)
    expect(before.vendor_assessments).toHaveLength(1)
    expect(before.vendor_risk_events).toHaveLength(1)
    expect(await seen()).toEqual(before)
  })

  it("still refuses a row written under another user's vendor", async () => {
    const vendorOf = async (u) =>
      (await db.query(`select id from vendors where user_id = '${u}'`)).rows[0].id
    const add = (v) =>
      as(ME, () => db.query(`insert into vendor_assessments (vendor_id) values ('${v}')`))
    await add(await vendorOf(ME))
    await expect(add(await vendorOf(OTHER))).rejects.toThrow(/row-level security/)
  })

  it('leaves audit_log_settings closed to a signed-in user', async () => {
    await expect(
      as(ME, () => db.query(`insert into audit_log_settings values (gen_random_uuid())`))
    ).rejects.toThrow(/row-level security/)
  })
})
