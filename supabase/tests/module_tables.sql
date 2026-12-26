-- A module's SQL function uses only its own tables; other modules go through that module's functions.
-- `pnpm boundaries` can't see SQL, so this reads the functions from the catalog.
-- Spec: agent-os/specs/2026-12-26-2030-integration-safety
-- It reads function text, so it can't see a table inside `execute`, a `%rowtype`, a join in
-- parentheses or a `begin atomic` body.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);

create schema module_tables_test;

-- What crossed when this test was added. Don't add a line: call a function of the other module.
-- Moved one behind a function? Delete its line.
create table module_tables_test.known (line text primary key);
insert into module_tables_test.known
select trim(line)
  from regexp_split_to_table($list$
  analytics.check_monthly_stats -> identity.businesses
  analytics.history_months -> identity.businesses
  analytics.settle_up -> ledger.entries
  analytics.settle_up -> ledger.settlement_entries
  analytics.settle_up -> ledger.settlements
  analytics.settle_ups -> ledger.settlements
  audit.record_queued_jobs_export -> analytics.exports
  audit.record_settlement_export -> ledger.settlements
  billing.start_missing_plans -> identity.businesses
  dispatch.accept_offer_as -> jobs.jobs
  dispatch.end_old_links -> jobs.jobs
  dispatch.job_links_of -> jobs.jobs
  dispatch.link_facts -> jobs.job_places
  dispatch.link_facts -> jobs.job_types
  dispatch.link_facts -> jobs.jobs
  dispatch.link_view -> jobs.jobs
  dispatch.pull_back_job -> jobs.jobs
  dispatch.send_offers_again -> jobs.jobs
  dispatch.take_back_job -> jobs.jobs
  dispatch.unassign_not_started -> jobs.jobs
  files.enqueue_storage_cleanup -> identity.businesses
  files.logo_for_invoice -> identity.businesses
  files.logo_target -> identity.businesses
  identity.account_deletion -> jobs.jobs
  identity.delete_my_account -> jobs.jobs
  identity.erase_account_data -> jobs.saved_filters
  identity.erase_account_data -> messaging.push_tokens
  identity.erase_account_data -> messaging.settings
  identity.erase_member -> jobs.jobs
  identity.erase_member_data -> jobs.picked_places
  identity.erase_member_data -> ledger.fix_requests
  identity.erase_member_data -> messaging.quiet_hours
  identity.erase_member_data -> support.feedback
  identity.re_erase_member -> dispatch.job_offers
  identity.re_erase_member -> jobs.job_events
  identity.re_erase_member -> jobs.jobs
  identity.re_erase_member -> jobs.picked_places
  identity.re_erase_member -> ledger.fix_requests
  identity.re_erase_member -> messaging.quiet_hours
  identity.re_erase_member -> support.feedback
  identity.remove_outside_tech -> jobs.jobs
  jobs.add_job_type -> identity.businesses
  jobs.edit_job_type -> identity.businesses
  jobs.get_started_signals -> identity.businesses
  jobs.settled_rows -> customers.customers
  jobs.signal_board_change -> identity.businesses
  jobs.signal_business_change -> identity.businesses
  ledger.fix_request_answer -> jobs.jobs
  ledger.job_line -> identity.businesses
  ledger.job_line -> identity.memberships
  ledger.job_line -> identity.role_permissions
  ledger.job_line -> identity.users
  ledger.job_line -> jobs.jobs
  ledger.own_done_job -> jobs.jobs
  messaging.alert_unanswered_offers -> dispatch.job_offers
  messaging.alert_unanswered_offers -> jobs.jobs
  messaging.backfill_reminder_times -> jobs.jobs
  messaging.evening_summary -> identity.businesses
  messaging.notify_fix_answered -> identity.memberships
  messaging.notify_week_closed -> identity.memberships
  messaging.plan_evening_summaries -> identity.businesses
  messaging.push_tokens_of -> identity.users
  messaging.register_push_token -> identity.users
  messaging.remind_scheduled_jobs -> jobs.jobs
  platform.backfill_erased_customers -> customers.customers
  platform.email_cap_owner -> identity.memberships
  platform.email_cap_owner -> identity.roles
  platform.my_business_ids -> identity.businesses
  platform.my_business_ids -> identity.memberships
  platform.my_business_ids -> identity.roles
  platform.my_business_ids -> identity.users
  platform.person_business_ids_with -> identity.businesses
  platform.person_business_ids_with -> identity.memberships
  platform.person_business_ids_with -> identity.role_permissions
  platform.person_business_ids_with -> identity.roles
  platform.person_business_ids_with -> identity.users
  platform.person_can -> identity.businesses
  platform.person_can -> identity.memberships
  platform.person_can -> identity.role_permissions
  platform.person_can -> identity.roles
  platform.person_can -> identity.users
  platform.re_erase_counts -> identity.closed_businesses
  platform.re_erase_counts -> identity.deleted_accounts
  platform.re_erase_counts -> identity.erased_members
$list$, '\n') line
 where trim(line) <> '';

-- Schemas that are modules: all but Postgres, Supabase (or its stub) and this test's own helper.
create function module_tables_test.module_schemas() returns table (id oid, name name)
language sql stable as $$
  select n.oid, n.nspname
    from pg_namespace n
   where n.nspname not in ('information_schema', 'auth', 'storage', 'cron', 'extensions', 'public',
                           'module_tables_test')
     and n.nspname !~ '^pg_'
$$;

-- `function -> table` for each table of another module after from, join, into, update, using,
-- truncate or a comma, outside comments and texts. A name followed by `(` is a function call, which
-- is the right way (after `into` it is the list of columns). Tables of platform and
-- audit are shared (outbox, queue, audit log).
create function module_tables_test.crossings() returns setof text
language sql stable as $$
  with functions as (
    select m.name as module, p.proname,
           replace(regexp_replace(p.prosrc, $re$'[^']*'|--[^\n]*|/\*([^*]|\*+[^*/])*\*+/$re$, ' ', 'g'),
                   '"', '') as code
      from pg_proc p
      join module_tables_test.module_schemas() m on m.id = p.pronamespace
  ), tables as (
    select m.name as module, c.relname
      from pg_class c
      join module_tables_test.module_schemas() m on m.id = c.relnamespace
     where c.relkind in ('r', 'p', 'v', 'm')
       and m.name not in ('platform', 'audit')
  )
  select distinct format('%s.%s -> %s.%s', f.module, f.proname, t.module, t.relname)
    from functions f
    join tables t on t.module <> f.module
     and f.code ~* format('(\minto\s+%1$s\.%2$s\M|(\m(from|join|update|using|truncate|table)\s+(only\s+)?|,\s*)'
                          || '%1$s\.%2$s\M(?!\s*[(.]))', t.module, t.relname)
$$;

create function module_tables_test.new_crossings() returns text[]
language sql stable as $$
  select coalesce(array_agg(c order by c), '{}')
    from module_tables_test.crossings() c
   where c not in (select line from module_tables_test.known)
$$;

create function module_tables_test.old_lines() returns text[]
language sql stable as $$
  select coalesce(array_agg(line order by line), '{}')
    from module_tables_test.known
   where line not in (select module_tables_test.crossings())
$$;

select is(
  module_tables_test.new_crossings(),
  '{}'::text[],
  'Given today''s functions, when each is read, then none uses a new table of another module'
);

select is(
  module_tables_test.old_lines(),
  '{}'::text[],
  'Given the list of known ones, when each is checked, then every line is still true'
);

-- Both checks proven on temporary functions and a made-up line.
create function jobs.module_tables_bad() returns void language plpgsql as $$
begin
  -- from identity.invites in a comment, isn't code: it does not count
  insert into identity.users (id) select null::uuid where false;
  update customers.customers set name = name where false;
  delete from messaging.settings where false;
  raise notice 'a -- in a text, and from identity.roles'; truncate dispatch.job_offers;
  perform 1 from jobs.jobs j, ledger.entries e where false;
end
$$;
create function jobs.module_tables_good() returns void language plpgsql as $$
begin
  perform 1 from jobs.jobs where false;
  perform * from identity.member_name(null, null);
end
$$;
insert into module_tables_test.known values ('jobs.gone -> identity.users');

select is(
  array(select c from unnest(module_tables_test.new_crossings()) c where c like 'jobs.module_tables_bad %'),
  array(select 'jobs.module_tables_bad -> ' || t
          from unnest('{customers.customers,dispatch.job_offers,identity.users,ledger.entries,messaging.settings}'::text[]) t),
  'Given a new function that reads and writes tables of other modules, when it is read, then the function and each table are named'
);

select is(
  array(select c from unnest(module_tables_test.new_crossings()) c where c like 'jobs.module_tables_good %'),
  '{}'::text[],
  'Given a function that uses its own table and calls another module''s function, when it is read, then it is not named'
);

select is(
  module_tables_test.old_lines(),
  '{jobs.gone -> identity.users}'::text[],
  'Given a line that is no longer true, when the list is checked, then it is named'
);

select * from finish();
rollback;
