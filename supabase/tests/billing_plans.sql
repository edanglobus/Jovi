-- B677: plans as data, who has what. Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000067700a', 'Key Pro', 'America/Chicago', 35);

select is(
  (select count(*)::int from billing.business_plans
    where business_id = '00000000-0000-0000-0000-00000067700a' and plan = 'early_access'),
  1, 'Given a new business, when it is created, then it has a plan in the same transaction');

create function pg_temp.ask(feature text, key text) returns text language sql as $$
  select billing.take('00000000-0000-0000-0000-00000067700a', feature, key) ->> 'outcome'
$$;

insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
values ('00000000-0000-0000-0000-00000067700a', 'texts', 'stops', true, 5);
select is(pg_temp.ask('texts', 'on'), 'taken',
  'Given a plan with a feature off and a change that turns it on, when it is asked, then the answer is `taken`');

insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
values ('00000000-0000-0000-0000-00000067700a', 'emails', 'counts', false, null);
select is(pg_temp.ask('emails', 'off'), 'not_in_plan',
  'Given a plan with a feature on and a change that turns it off, when it is asked, then the answer is `not_in_plan`');

update billing.business_features set ends_at = now() - interval '1 second'
 where business_id = '00000000-0000-0000-0000-00000067700a';
select is(array[pg_temp.ask('texts', 'ended'), pg_temp.ask('emails', 'ended')],
  array['not_in_plan', 'taken'],
  'Given a change whose end passed, when it is asked, then the plan decides');

delete from billing.plan_features where plan = 'early_access' and feature = 'photos';
select is(array[pg_temp.ask('photos', 'no-line'), pg_temp.ask('no_such_thing', 'no-key')],
  array['not_in_plan', 'not_in_plan'],
  'Given a feature with no line in the plan, or a key that is no feature, when it is asked, then the answer is `not_in_plan`');

create function pg_temp.refused(command text) returns boolean language plpgsql as $$
begin
  execute command;
  return false;
exception when check_violation then
  return true;
end
$$;
select ok(
  pg_temp.refused($q$ update billing.plan_features set is_on = true, month_limit = null
                       where plan = 'early_access' and feature = 'texts' $q$)
  and pg_temp.refused($q$ insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
                          values ('00000000-0000-0000-0000-00000067700a', 'address_search', 'stops', true, null) $q$),
  'Given a feature of kind `stops`, when it is saved on with no limit, in a plan or a change, then the database refuses it');

-- The photos line comes back, so the numbers are read as the migrations left them.
insert into billing.plan_features (plan, feature, kind, is_on, month_limit)
values ('early_access', 'photos', 'counts', true, null);
select results_eq(
  $q$ select f.key, f.kind, f.cost_micros, f.day_limit, f.calls_per_unit, l.is_on, l.month_limit
        from billing.features f
        join billing.plan_features l on l.feature = f.key and l.plan = 'early_access'
       order by f.key $q$,
  $q$ values ('address_search', 'stops', 40000, 2000, 12, true, 500),
             ('emails', 'counts', 400, null::int, null::int, true, null::int),
             ('photos', 'counts', 0, null, null, true, null),
             ('texts', 'stops', 13000, 1000, null, false, null) $q$,
  'Given the migrations ran, when the plans are read, then the numbers are the ones in "First data" below');
select results_eq(
  $q$ select p.key, p.name, p.visible, p.price_cents,
             (select count(*)::int from billing.plan_features l where l.plan = p.key)
        from billing.plans p order by p.position $q$,
  $q$ values ('early_access', 'Early access', false, null::int, 4),
             ('solo', 'Solo', false, null, 0),
             ('team', 'Team', false, null, 0),
             ('pro', 'Pro', false, null, 0) $q$,
  'and Solo, Team and Pro are hidden, with no price and no lines');

create function pg_temp.open_doors() returns text[] language sql as $$
  select coalesce(array_agg(format('%s %s %s', r, p, c.relname) order by 1), '{}')
    from pg_class c
   cross join unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
   cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p
   where c.relnamespace = to_regnamespace('billing') and c.relkind = 'r'
     and (has_table_privilege(r, c.oid, p) or not c.relrowsecurity)
$$;
select ok(
  pg_temp.open_doors() = '{}'
  and (select count(*) from pg_class where relnamespace = to_regnamespace('billing') and relkind = 'r') >= 8,
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when it reads, writes or empties any table of `billing`, then it is refused');

-- A business made before this has no plan. The migration ran start_missing_plans() on it.
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000067700b', 'Old Locks', 'America/Chicago', 35);
delete from billing.business_plans where business_id = '00000000-0000-0000-0000-00000067700b';
create temp table started as select billing.start_missing_plans() as n;
select ok(
  (select n from started) = 1
  and (select plan from billing.business_plans
    where business_id = '00000000-0000-0000-0000-00000067700b') = 'early_access'
  and billing.features_on('00000000-0000-0000-0000-00000067700b')
      = '["address_search", "emails", "photos"]'::jsonb,
  'Given a business made before this, when the migration ran, then it is on `early_access` and every feature it had still works');

select * from finish();
rollback;
