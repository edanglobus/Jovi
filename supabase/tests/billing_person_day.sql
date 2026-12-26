-- B734: address searches per person per day.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b734.md
-- "At once" is in apps/api billing.repo.db.test.ts (two connections).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000007340a1', '+15550007341', now()),
  ('00000000-0000-0000-0000-0000007340a2', '+15550007342', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000007340a1', '+15550007341', 'Olive'),
  ('00000000-0000-0000-0000-0000007340a2', '+15550007342', 'Tim');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000073400a', 'Key Pro', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000073400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000007340ad', '00000000-0000-0000-0000-00000073400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000007340ae', '00000000-0000-0000-0000-00000073400a', 'tech', 'Technician'),
  ('00000000-0000-0000-0000-0000007340bd', '00000000-0000-0000-0000-00000073400b', 'owner', 'Owner');
-- Olive is in both businesses, Tim only in A.
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000073400a', '00000000-0000-0000-0000-0000007340a1', '00000000-0000-0000-0000-0000007340ad', true),
  ('00000000-0000-0000-0000-00000073400b', '00000000-0000-0000-0000-0000007340a1', '00000000-0000-0000-0000-0000007340bd', true),
  ('00000000-0000-0000-0000-00000073400a', '00000000-0000-0000-0000-0000007340a2', '00000000-0000-0000-0000-0000007340ae', true);

grant usage on schema extensions to anon, authenticated, service_role, jovi_api;

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000073400a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000073400b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000007340a1'::uuid $$;
create function pg_temp.tim() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000007340a2'::uuid $$;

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
-- 'ran', or the sqlstate; as that role when one is named.
create function pg_temp.code_of(query text, role_name text default null) returns text language plpgsql as $$
declare
  answer text;
begin
  if role_name is not null then
    execute format('set local role %I', role_name);
  end if;
  answer := pg_temp.q(query);
  reset role;
  return case when answer like 'error %' then split_part(answer, ' ', 2) else 'ran' end;
end
$$;
-- Who asks from now on. Null: the system.
create function pg_temp.sign_in(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when person is null then '' else json_build_object('sub', person, 'role', 'authenticated')::text end, true);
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
create function pg_temp.back(key text) returns text language sql as $$
  select pg_temp.q(format('select billing.give_back(%L, ''address_search'', %L) ->> ''outcome''', pg_temp.a(), key))
$$;
-- This many new searches by who is signed in, each taken.
create function pg_temp.search_times(times int, at timestamptz default now()) returns void language plpgsql as $$
declare
  outcome text;
begin
  for n in 1..times loop
    outcome := pg_temp.ask_at('before-' || n, at);
    if outcome <> 'taken' then
      raise exception 'search % of % was %', n, times, outcome;
    end if;
  end loop;
end
$$;
create function pg_temp.used(business uuid default pg_temp.a()) returns text language sql as $$
  select coalesce(sum(u.used), 0)::text from billing.usage u
   where u.business_id = used.business and u.feature = 'address_search'
$$;
create function pg_temp.used_by_all() returns text language sql as $$
  select coalesce(sum(d.used), 0)::text from billing.usage_days d where d.feature = 'address_search'
$$;
-- Olive's searches on a day. A window that ended holds none.
create function pg_temp.person_count(day date default (now() at time zone 'utc')::date)
returns text language sql as $$
  select pg_temp.q(format($q$
    select coalesce(sum(c.hits), 0)::text from platform.rate_limit_counters c
     where c.name = 'paid_feature_person_day' and c.ends_at > now()
       and c.key_hmac = billing.person_day_key(%L, 'address_search', %L) $q$, pg_temp.olive(), day))
$$;
-- The rows of the counter, whoever they are for.
create function pg_temp.person_rows() returns text language sql as $$
  select count(*)::text from platform.rate_limit_counters where name = 'paid_feature_person_day'
$$;
-- Starts a test clean, with Olive signed in, these limits, and texts on.
create function pg_temp.fresh(month_limit int default 500, day_limit int default 2000)
returns void language plpgsql as $$
begin
  delete from billing.usage_keys;
  delete from billing.usage;
  delete from billing.usage_days;
  delete from platform.rate_limit_counters;
  update billing.plan_features p set is_on = true, month_limit = fresh.month_limit
   where p.plan = 'early_access' and p.feature in ('address_search', 'texts');
  update billing.features f set day_limit = fresh.day_limit where f.key in ('address_search', 'texts');
  perform pg_temp.sign_in(pg_temp.olive());
end
$$;

-- The number

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(99) \g /dev/null
select is(array[pg_temp.ask('one'), pg_temp.ask('two')], array['taken', 'limit_reached'],
  'Given a person with 99 searches today, when they start two more, then the first is `taken` and the second is `limit_reached`');

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(100) \g /dev/null
select is(array[pg_temp.ask('over'), pg_temp.used(), pg_temp.used_by_all()], array['limit_reached', '100', '100'],
  'Given a person at their number, when they are refused, then the month and the day of all businesses are not counted');

select pg_temp.fresh() \g /dev/null
create temp table calls as select pg_temp.ask('session') as outcome from generate_series(1, 12);
create temp table after_12 as select pg_temp.person_count() as n;
create temp table call_13 as select pg_temp.ask('session') as outcome;
select is(
  array[(select string_agg(distinct outcome, ',') from calls), (select n from after_12),
        (select outcome from call_13), pg_temp.person_count()],
  array['taken', '1', 'taken', '2'],
  'Given one session token, when 12 calls use it, then one search is counted for the person; the 13th counts one more');

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(99) \g /dev/null
select pg_temp.ask('session') \g /dev/null
create temp table asked_again as select pg_temp.ask('session') as outcome from generate_series(2, 12);
select is(
  array[pg_temp.ask('new'), (select string_agg(distinct outcome, ',') from asked_again), pg_temp.ask('session')],
  array['limit_reached', 'taken', 'limit_reached'],
  'Given a person at their number, when they ask again with a session that was taken, then it is `taken` up to its 12th call');

-- The day

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(100, '2027-05-10 12:00:00+00') \g /dev/null
create temp table last_second as select pg_temp.ask_at('refused', '2027-05-10 23:59:59+00') as outcome;
select is(
  array[(select outcome from last_second), pg_temp.ask_at('new', '2027-05-11 00:00:00+00'),
        pg_temp.ask_at('refused', '2027-05-11 00:00:00+00')],
  array['limit_reached', 'taken', 'taken'],
  'Given a person at their number, when the next UTC day starts, then a new session is `taken`, and so is the session that was refused');

select pg_temp.fresh() \g /dev/null
create temp table over_midnight as
  select pg_temp.ask_at('session', '2027-05-10 23:59:59+00') as before,
         pg_temp.ask_at('session', '2027-05-11 00:00:01+00') as after;
select is(
  array[(select before || ',' || after from over_midnight), pg_temp.person_count('2027-05-10'),
        pg_temp.person_count('2027-05-11')],
  array['taken,taken', '1', '0'],
  'Given a session that started before midnight UTC, when it goes on after it, then it counts only on the day it started');

-- Whose number

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(100) \g /dev/null
select is(array[pg_temp.ask('over'), pg_temp.ask('over', pg_temp.b()), pg_temp.used(pg_temp.b())],
  array['limit_reached', 'limit_reached', '0'],
  'Given a person in two businesses, when they reach their number in one, then they are refused in the other too, and its month is not counted');

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(100) \g /dev/null
create temp table olive_over as select pg_temp.ask('olive') as outcome;
select pg_temp.sign_in(pg_temp.tim()) \g /dev/null
select is(array[(select outcome from olive_over), pg_temp.ask('tim')], array['limit_reached', 'taken'],
  'Given a person at their number, when another person of the same business searches, then it is `taken`');

-- What goes back

select pg_temp.fresh(1) \g /dev/null
create temp table by_month as
  select pg_temp.ask('one') as one, pg_temp.ask('two') as two, pg_temp.person_count() as n;
select pg_temp.fresh(500, 1) \g /dev/null
create temp table by_day as
  select pg_temp.ask('one') as one, pg_temp.ask('two') as two, pg_temp.person_count() as n;
select is(array[(select two || ' ' || n from by_month), (select two || ' ' || n from by_day)],
  array['limit_reached 1', 'paused 1'],
  'Given a search refused by the month or by a full day, when it ends, then the person''s count is as before');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask_at('one', '2027-05-10 12:00:00+00'), pg_temp.ask_at('two', '2027-05-10 12:00:00+00'),
       pg_temp.ask_at('next-day', '2027-05-11 12:00:00+00'), pg_temp.ask_at('alone', '2027-05-12 12:00:00+00') \g /dev/null
create temp table backs as
  select pg_temp.back('one') as first, pg_temp.back('one') as second, pg_temp.back('alone') as alone;
select is(
  array[(select first || ',' || second || ',' || alone from backs), pg_temp.person_count('2027-05-10'),
        pg_temp.person_count('2027-05-11'), pg_temp.person_count('2027-05-12')],
  array['given_back,nothing,given_back', '1', '1', '0'],
  'Given a search that is given back twice, when the person''s count is read, then one went back, to the day it was taken from');

select pg_temp.fresh() \g /dev/null
select pg_temp.search_times(100) \g /dev/null
create temp table one_back as select pg_temp.ask('over') as over, pg_temp.back('before-1') as back;
select is(array[(select over || ',' || back from one_back), pg_temp.ask('new'), pg_temp.ask('one-more')],
  array['limit_reached,given_back', 'taken', 'limit_reached'],
  'Given a person at their number and one search given back, when they start a new one, then it is `taken`');

-- Who is counted

select pg_temp.fresh() \g /dev/null
create temp table no_person as select pg_temp.ask('text', pg_temp.a(), 'texts') as text;
select pg_temp.sign_in(null) \g /dev/null
alter table no_person add by_system text, add counted text;
update no_person set by_system = pg_temp.ask('system');
update no_person set counted = pg_temp.person_rows();
select pg_temp.sign_in(pg_temp.olive()) \g /dev/null
select is(
  array[(select text || ',' || by_system || ',' || counted from no_person), pg_temp.ask('olive'), pg_temp.person_rows()],
  array['taken,taken,0', 'taken', '1'],
  'Given a text, or a use by the system with no person, when it is asked, then no person is counted');

select pg_temp.fresh() \g /dev/null
select pg_temp.sign_in(pg_temp.tim()) \g /dev/null
create temp table not_theirs as
  select pg_temp.code_of(format('select billing.take(%L, ''address_search'', ''k'')', pg_temp.b())) as code,
         pg_temp.person_rows() as counted;
select is(
  array[(select code || ',' || counted from not_theirs), pg_temp.ask('own'), pg_temp.person_rows()],
  array['42501,0', 'taken', '1'],
  'Given a caller who is not in the business, when they ask, then it is refused and no person is counted');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask('one') \g /dev/null
select is(
  array[
    (select string_agg((c.key_hmac ~ '^[0-9a-f]{64}$')::text || ' '
              || (position(replace(pg_temp.olive()::text, '-', '') in replace(c::text, '-', '')) > 0)::text, ',')
       from platform.rate_limit_counters c where c.name = 'paid_feature_person_day'),
    (select string_agg(pg_temp.code_of('select count(*) from platform.rate_limit_counters', r), ',')
       from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r)],
  array['true false', '42501,42501,42501,42501'],
  'Given a counted person, when the counter is read, then it holds no user id, and `anon`, `authenticated`, `service_role` and `jovi_api` can''t read it');

select is(
  array[pg_temp.code_of($q$ select platform.give_back_rate_limit('paid_feature_person_day', repeat('a', 64)) $q$, 'jovi_api'),
        pg_temp.code_of(format('select billing.person_day_key(%L, ''address_search'', ''2027-05-10'')', pg_temp.olive()), 'jovi_api')],
  array['42501', '42501'],
  'Given `jovi_api`, when it runs `platform.give_back_rate_limit` or `billing.person_day_key`, then it is refused');

-- What is saved

select pg_temp.fresh() \g /dev/null
select pg_temp.sign_in(pg_temp.tim()) \g /dev/null
select pg_temp.ask('one') \g /dev/null
create temp table deleted_account as
  select pg_temp.q('select identity.delete_my_account(true) ->> ''outcome''') as outcome,
         -- One second more: a window is never shorter than that.
         (select string_agg((c.ends_at <= (date_trunc('day', now() at time zone 'utc') + interval '1 day')
                                          at time zone 'utc' + interval '1 second')::text, ',')
            from platform.rate_limit_counters c where c.name = 'paid_feature_person_day') as ends_with_the_day;
-- The day is over.
update platform.rate_limit_counters set started_at = now() - interval '1 day', ends_at = now() - interval '1 second'
 where name = 'paid_feature_person_day';
select platform.delete_old_rate_limits() \g /dev/null
select is(
  array[(select outcome from deleted_account), (select ends_with_the_day from deleted_account), pg_temp.person_rows()],
  array['deleted', 'true', '0'],
  'Given a deleted account, when the day is over and the clean up of the limits runs, then nothing about their searches is left in the person''s counter');

select is(
  array[pg_temp.code_of($q$ update billing.features set person_day_limit = 5 where key = 'address_search' returning key $q$),
        pg_temp.code_of($q$ update billing.features set person_day_limit = 5 where key = 'texts' returning key $q$)],
  array['ran', '23514'],
  'Given a number a day per person on a feature with no `calls_per_unit`, when it is saved, then it is refused');

select * from finish();
rollback;
