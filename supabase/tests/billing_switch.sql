-- B679: the switch, the number a day and the full day event.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
-- "At once" is in apps/api billing.repo.db.test.ts (two connections).
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000006790a1', '+15550006791', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000006790a1', '+15550006791', 'Olive');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000067900a', 'Key Pro', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000067900b', 'Bob Locks', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000067900c', 'Cy Keys', 'America/Chicago', 35);

grant usage on schema extensions to anon, authenticated, service_role, jovi_api;

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000067900a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000067900b'::uuid $$;
create function pg_temp.c() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000067900c'::uuid $$;

-- The first value of a query, or its sqlstate and message: a missing part fails one test, not all.
create function pg_temp.q(query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute query into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate || ' ' || sqlerrm;
end
$$;
create function pg_temp.q_as(role_name text, query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute format('set local role %I', role_name);
  answer := pg_temp.q(query);
  reset role;
  return answer;
end
$$;
create function pg_temp.ask(key text, business uuid default pg_temp.a(), feature text default 'address_search')
returns text language sql as $$
  select pg_temp.q(format('select billing.take(%L, %L, %L, 1) ->> ''outcome''', business, feature, key))
$$;
create function pg_temp.ask_at(key text, at timestamptz) returns text language sql as $$
  select pg_temp.q(format(
    'select billing.take_at(%L, ''address_search'', %L, 1, %L) ->> ''outcome''', pg_temp.a(), key, at))
$$;
-- set_feature with named arguments, as the runbook writes it.
create function pg_temp.flip(reason text, args text, feature text default 'address_search')
returns text language sql as $$
  select pg_temp.q(format('select billing.set_feature(%L, %L%s)::text', feature, reason,
                          case when args = '' then '' else ', ' || args end))
$$;
create function pg_temp.events() returns text language sql as
  $$ select count(*)::text from platform.outbox where name = 'PaidFeatureDayFull' $$;
create function pg_temp.changes(reason text) returns text language sql as $$
  select pg_temp.q(format('select count(*)::text from billing.admin_changes where reason = %L', reason))
$$;
create function pg_temp.state(feature text default 'address_search') returns text language sql as $$
  select (f.paused_since is not null)::text || ' ' || coalesce(f.day_limit::text, 'none')
    from billing.features f where f.key = state.feature
$$;
-- Starts a test clean: both features on, not paused, with this number a day.
create function pg_temp.fresh(day_limit int default 1000) returns void language plpgsql as $$
begin
  delete from billing.usage_keys;
  delete from billing.usage;
  delete from billing.usage_days;
  delete from platform.outbox where name = 'PaidFeatureDayFull';
  update billing.plan_features p set is_on = true, month_limit = 100
   where p.plan = 'early_access' and p.feature in ('address_search', 'texts');
  update billing.features f set paused_since = null, day_limit = fresh.day_limit
   where f.key in ('address_search', 'texts');
end
$$;

-- The switch, by hand

select pg_temp.fresh() \g /dev/null
create temp table flips as select pg_temp.flip('AB: bill looks wrong', 'paused => true') as answer;
alter table flips add paused text, add back text, add taken text;
update flips set paused = pg_temp.ask('one');
update flips set back = pg_temp.flip('AB: fixed', 'paused => false');
update flips set taken = pg_temp.ask('two');
select is((select array[paused, taken] from flips), array['paused', 'taken'],
  'Given a feature is paused, when the next request asks, then it is `paused`; turned back on, the next is `taken`');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask('used-1'), pg_temp.ask('used-2') \g /dev/null
select pg_temp.flip('AB: lower number', 'day_limit => 1') \g /dev/null
create temp table numbers as select pg_temp.ask('under') as under;
select pg_temp.flip('AB: higher number', 'day_limit => 3') \g /dev/null
select is(array[(select under from numbers), pg_temp.ask('above')], array['paused', 'taken'],
  'Given a new number a day under what was used today, when a business asks, then it is `paused`; given one above, then a new key is `taken`');

select pg_temp.fresh() \g /dev/null
create temp table bad_reasons as
  select n, reason, pg_temp.flip(reason, 'paused => true') as answer
    from (values (1, null::text), (2, 'zq'), (3, '  zq  '), (4, repeat('zq', 250) || 'z')) r (n, reason);
select is(
  array[(select string_agg(split_part(answer, ' ', 1) || ' ' || split_part(answer, ' ', 2), ',' order by n) from bad_reasons),
        (select count(*)::text from bad_reasons where position(btrim(reason) in answer) > 0),
        pg_temp.state()],
  array['error 22023,error 22023,error 22023,error 22023', '0', 'false 1000'],
  'Given a write with no reason, when it is sent, then it is refused; the same for one under 3 or over 500 characters, and the error does not hold the reason');

select pg_temp.fresh(2000) \g /dev/null
select pg_temp.flip('AB: one row', 'paused => true, day_limit => 3000') \g /dev/null
select is(
  pg_temp.q($q$
    select jsonb_agg(jsonb_build_object('who', changed_by, 'business', business_id, 'what', what,
                                        'before', before, 'after', after, 'reason', reason))::text
      from billing.admin_changes where reason = 'AB: one row' $q$),
  jsonb_build_array(jsonb_build_object('who', null, 'business', null, 'what', 'feature.address_search',
    'before', jsonb_build_object('paused', false, 'day_limit', 2000),
    'after', jsonb_build_object('paused', true, 'day_limit', 3000),
    'reason', 'AB: one row'))::text,
  'Given a write, when it is saved, then one change row has who, before, after and reason');

select pg_temp.fresh() \g /dev/null
select pg_temp.flip('AB: by hand', 'paused => true') \g /dev/null
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000006790a1"}', true) \g /dev/null
select pg_temp.flip('AB: signed in', 'paused => false') \g /dev/null
select set_config('request.jwt.claims', '', true) \g /dev/null
select is(
  array[pg_temp.q($q$ select coalesce(changed_by::text, 'empty') from billing.admin_changes where reason = 'AB: by hand' $q$),
        pg_temp.q($q$ select coalesce(changed_by::text, 'empty') from billing.admin_changes where reason = 'AB: signed in' $q$)],
  array['empty', '00000000-0000-0000-0000-0000006790a1'],
  'Given a write by hand, when its row is read, then who is empty; given a signed-in caller, then it is that person');

select pg_temp.fresh(50) \g /dev/null
select pg_temp.flip('AB: switch only', 'paused => true') \g /dev/null
create temp table kept as select pg_temp.state() as after_switch;
select pg_temp.flip('AB: number only', 'day_limit => 70') \g /dev/null
select is(array[(select after_switch from kept), pg_temp.state()], array['true 50', 'true 70'],
  'Given only the switch or only the number is given, when it is saved, then the other one stays');

select pg_temp.fresh(50) \g /dev/null
update billing.features set paused_since = '2026-01-01 00:00:00+00' where key = 'address_search';
create temp table same as
  select pg_temp.flip('AB: nothing new', 'paused => true, day_limit => 50') as answer;
select is(
  array[(select answer from same), pg_temp.changes('AB: nothing new'),
        (select (paused_since = '2026-01-01 00:00:00+00')::text from billing.features where key = 'address_search')],
  array['{"changed": false, "paused": true, "day_limit": 50}'::jsonb::text, '0', 'true'],
  'Given a write that changes nothing, when it is sent, then no row is written, `paused_since` stays and the answer says `changed` false');

select pg_temp.fresh() \g /dev/null
create temp table before_bad as
  select jsonb_agg(to_jsonb(f) order by f.key)::text as features from billing.features f;
create temp table bad_writes (n int, answer text);
insert into bad_writes values
  (1, pg_temp.flip('AB: bad write', 'paused => true', 'no_such_feature')),
  (2, pg_temp.flip('AB: bad write', '')),
  (3, pg_temp.flip('AB: bad write', 'day_limit => 0')),
  (4, pg_temp.flip('AB: bad write', 'day_limit => 10', 'photos'));
select is(
  array[(select string_agg(split_part(answer, ' ', 1) || ' ' || split_part(answer, ' ', 2), ',' order by n) from bad_writes),
        pg_temp.changes('AB: bad write'),
        (select ((select features from before_bad) = jsonb_agg(to_jsonb(f) order by f.key)::text)::text from billing.features f)],
  array['error 22023,error 22023,error 22023,error 22023', '0', 'true'],
  'Given an unknown feature, nothing to change, a number under 1, or a number for a feature of kind `counts`, when it is sent, then it is refused (22023) and nothing is saved');

select is(
  array[(to_regprocedure('billing.set_feature(text,text,boolean,integer)') is not null)::text]
  || array(select split_part(pg_temp.q_as(role_name,
       $q$ select billing.set_feature('address_search', 'AB: not allowed', paused => true)::text $q$), ' ', 2)
       from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) role_name),
  array['true', '42501', '42501', '42501', '42501'],
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when it runs `billing.set_feature`, then it is refused');

select pg_temp.fresh() \g /dev/null
select pg_temp.flip('AB: history', 'paused => true') \g /dev/null
create temp table history_tries as
  select role_name, command,
         pg_temp.q_as(role_name, command) as answer
    from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api', current_user::text]) role_name,
         unnest(array[$q$ update billing.admin_changes set reason = 'changed' $q$,
                      $q$ delete from billing.admin_changes $q$,
                      $q$ truncate billing.admin_changes $q$]) command;
select is(
  array[(select count(*)::text from history_tries where answer like 'error %' and answer not like 'error 42P01%'),
        pg_temp.changes('AB: history')],
  array['15', '1'],
  'Given any API role, when it tries to change or delete a row of `admin_changes`, then the database refuses; the owner of the database is refused too, also a truncate');

-- The day is full

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('first') \g /dev/null
create temp table full_day as select pg_temp.ask('second', pg_temp.b()) as answer;
select is(
  array[(select answer from full_day),
        (select coalesce(sum(used), 0)::text from billing.usage where business_id = pg_temp.b()),
        pg_temp.events()],
  array['paused', '0', '1'],
  'Given the day''s number for all businesses is full, when a business asks, then it is `paused`, its month is not counted, and one event `PaidFeatureDayFull` waits in the outbox');

select pg_temp.ask('third', pg_temp.b()), pg_temp.ask('fourth', pg_temp.c()), pg_temp.ask('fifth') \g /dev/null
select is(pg_temp.events(), '1',
  'Given the day is full, when more businesses ask, also at once, then there is still one event that day');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('first'), pg_temp.ask('second', pg_temp.b()) \g /dev/null
select pg_temp.q(format('select billing.give_back(%L, ''address_search'', ''first'')::text', pg_temp.a())) \g /dev/null
select pg_temp.ask('third', pg_temp.b()), pg_temp.ask('fourth', pg_temp.c()) \g /dev/null
update billing.features set day_limit = 2 where key = 'address_search';
select pg_temp.ask('fifth'), pg_temp.ask('sixth', pg_temp.c()) \g /dev/null
select is(pg_temp.events(), '1',
  'Given a use is given back or the number is raised, and the day is full again, when a business asks, then there is no second event that day');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('one'), pg_temp.ask('two', pg_temp.b()) \g /dev/null
select pg_temp.ask('one', pg_temp.a(), 'texts'), pg_temp.ask('two', pg_temp.b(), 'texts') \g /dev/null
select pg_temp.ask_at('next-1', '2027-03-02 10:00+00'), pg_temp.ask_at('next-2', '2027-03-02 10:01+00') \g /dev/null
select is(
  (select count(*)::text || ' ' || count(distinct (payload ->> 'feature', payload ->> 'day'))::text
     from platform.outbox where name = 'PaidFeatureDayFull'),
  '3 3',
  'Given two features are full, or the next day is full too, when a business asks, then each feature and each day has its own event');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('last') \g /dev/null
create temp table quiet as select pg_temp.events() as before_ask;
select pg_temp.ask('after', pg_temp.b()) \g /dev/null
select is(array[(select before_ask from quiet), pg_temp.events()], array['0', '1'],
  'Given the last use of the day was taken and nobody asked after it, when the outbox is read, then there is no event');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('fill', pg_temp.c()) \g /dev/null
update billing.features set paused_since = now() where key = 'address_search';
select pg_temp.ask('switched') \g /dev/null
update billing.features set paused_since = null where key = 'address_search';
update billing.plan_features set is_on = false where plan = 'early_access' and feature = 'address_search';
select pg_temp.ask('no-plan') \g /dev/null
update billing.plan_features set is_on = true, month_limit = 0 where plan = 'early_access' and feature = 'address_search';
select pg_temp.ask('month') \g /dev/null
create temp table others as select pg_temp.events() as before_full;
update billing.plan_features set month_limit = 100 where plan = 'early_access' and feature = 'address_search';
select pg_temp.ask('full') \g /dev/null
select is(array[(select before_full from others), pg_temp.events()], array['0', '1'],
  'Given a feature paused by the switch, not in the plan or at the month''s limit, when a business asks, then there is no event');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask_at('one', '2027-04-05 23:00+00'), pg_temp.ask_at('two', '2027-04-05 23:30+00') \g /dev/null
select is(
  (select jsonb_agg(payload)::text from platform.outbox where name = 'PaidFeatureDayFull'),
  '[{"day": "2027-04-05", "limit": 1, "feature": "address_search"}]'::jsonb::text,
  'Given the event, when it is read, then its payload has only the feature, the day and the number');

-- Two units do not fit in the one left, but one does: the day is not full yet.
select pg_temp.fresh(3) \g /dev/null
create temp table room as
  select pg_temp.q(format('select billing.take(%L, ''address_search'', %L, 2) ->> ''outcome''', pg_temp.a(), key)) as answer, n
    from (values (1, 'two'), (2, 'two-more')) k (n, key) order by n;
create temp table room_left as
  select (select string_agg(answer, ' ' order by n) from room) as answers, pg_temp.events() as events,
         (select count(*)::text from billing.usage_days where full_at is not null) as full_days;
create temp table last_one as select pg_temp.ask('one', pg_temp.b()) as taken;
select pg_temp.ask('none-left', pg_temp.c()) \g /dev/null
select is(
  (select array[answers, events, full_days] from room_left) || (select taken from last_one) || pg_temp.events(),
  array['taken paused', '0', '0', 'taken', '1'],
  'Given a business asks for more units than are left that day, when it is refused, then the day is not full and there is no event; the first refusal with none left writes it');

select * from finish();
rollback;
