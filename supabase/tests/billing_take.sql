-- B677: counting. Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md
-- The lines that ask "at once" are in apps/api billing.repo.db.test.ts (two connections).
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000006770a1', '+15550006771', now()),
  ('00000000-0000-0000-0000-0000006770a2', '+15550006772', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000006770a1', '+15550006771', 'Olive'),
  ('00000000-0000-0000-0000-0000006770a2', '+15550006772', 'Eve');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000067700a', 'Key Pro', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000067700b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000006770ad', '00000000-0000-0000-0000-00000067700a', 'owner', 'Owner');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000067700a', '00000000-0000-0000-0000-0000006770a1', '00000000-0000-0000-0000-0000006770ad', true),
  ('00000000-0000-0000-0000-00000067700a', '00000000-0000-0000-0000-0000006770a2', '00000000-0000-0000-0000-0000006770ad', false);

grant usage on schema extensions to jovi_api;

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000067700a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000067700b'::uuid $$;
create function pg_temp.ask(key text, units int default 1, feature text default 'texts', business uuid default pg_temp.a())
returns text language sql as $$ select billing.take(business, feature, key, units) ->> 'outcome' $$;
create function pg_temp.ask_at(key text, at timestamptz) returns text language sql as
  $$ select billing.take_at(pg_temp.a(), 'texts', key, 1, at) ->> 'outcome' $$;
create function pg_temp.back(key text) returns text language sql as
  $$ select billing.give_back(pg_temp.a(), 'texts', key) ->> 'outcome' $$;
create function pg_temp.used(business uuid default pg_temp.a(), feature text default 'texts') returns int language sql as $$
  select coalesce(sum(u.used), 0)::int from billing.usage u where u.business_id = business and u.feature = used.feature
$$;
-- Starts a test clean, with texts on at this many a month.
create function pg_temp.fresh(month_limit int) returns void language plpgsql as $$
begin
  delete from billing.usage_keys;
  delete from billing.usage;
  delete from billing.usage_days;
  update billing.plan_features p set is_on = true, month_limit = fresh.month_limit
   where p.plan = 'early_access' and p.feature = 'texts';
  update billing.features set paused_since = null, day_limit = 1000 where key = 'texts';
end
$$;

select pg_temp.fresh(1) \g /dev/null
create temp table first_asks as select pg_temp.ask('one') as one, pg_temp.ask('two') as two;
update billing.plan_features set month_limit = 5 where plan = 'early_access' and feature = 'texts';
select is(array[(select two from first_asks), pg_temp.ask('two'), pg_temp.ask('three')],
  array['limit_reached', 'limit_reached', 'taken'],
  'Given a key that was refused at the limit, when the limit goes up and it is asked again, then it is still `limit_reached`, and a new key is `taken`');

select pg_temp.fresh(1) \g /dev/null
select is(array[pg_temp.ask('long', 2), pg_temp.used()::text], array['limit_reached', '0'],
  'Given a text of two parts and one left, when it is asked, then it is `limit_reached` and nothing is counted');

select pg_temp.fresh(5) \g /dev/null
create temp table old_call as
  select pg_temp.ask_at('old', '2026-01-31 23:00:00+00') as old, pg_temp.ask_at('kept', '2026-01-31 23:00:00+00') as kept,
         pg_temp.ask('now') as now;
create temp table backs (n int, outcome text);
insert into backs select 1, pg_temp.back('old');
insert into backs select 2, pg_temp.back('old');
select is(
  array[(select string_agg(outcome, ',' order by n) from backs),
        (select used::text from billing.usage where business_id = pg_temp.a() and month = '2026-01-01'),
        (select used::text from billing.usage_days where feature = 'texts' and day = '2026-01-31'),
        pg_temp.used()::text],
  array['given_back,nothing', '1', '1', '2'],
  'Given a call given back twice, when the month is read, then one went back, to the month it was taken from, and to its day');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('again') \g /dev/null
select pg_temp.back('again') \g /dev/null
select is(array[pg_temp.ask('again'), pg_temp.used()::text], array['taken', '1'],
  'Given a key that was given back, when it is asked again, then it is counted again');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('twice') from generate_series(1, 2) \g /dev/null
select is(array[pg_temp.back('twice'), pg_temp.used()::text], array['nothing', '1'],
  'Given a key that covered two calls, when it is given back, then nothing goes back: the first call was paid');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('thirteen', 1, 'address_search') from generate_series(1, 13) \g /dev/null
create temp table back_13 as
  select billing.give_back(pg_temp.a(), 'address_search', 'thirteen') ->> 'outcome' as outcome;
select is(array[(select outcome from back_13), pg_temp.used(pg_temp.a(), 'address_search')::text],
  array['given_back', '1'],
  'Given a 13th call that counted one more, when it is given back, then only that one goes back');

select pg_temp.fresh(5) \g /dev/null
create temp table calls as
  select pg_temp.ask('session', 1, 'address_search') as outcome from generate_series(1, 12);
create temp table after_12 as select pg_temp.used(pg_temp.a(), 'address_search') as used;
create temp table call_13 as select pg_temp.ask('session', 1, 'address_search') as outcome;
select is(
  array[(select string_agg(distinct outcome, ',') from calls), (select used::text from after_12),
        (select outcome from call_13), pg_temp.used(pg_temp.a(), 'address_search')::text],
  array['taken', '1', 'taken', '2'],
  'Given one session token, when 12 calls use it, then one search is counted; the 13th counts one more');

select pg_temp.fresh(5) \g /dev/null
update billing.plan_features set month_limit = 1 where plan = 'early_access' and feature = 'address_search';
select pg_temp.ask('full', 1, 'address_search') from generate_series(1, 12) \g /dev/null
select is(pg_temp.ask('full', 1, 'address_search'), 'limit_reached',
  'Given a 13th call with none left, when it is asked, then it is `limit_reached`');

select pg_temp.fresh(1) \g /dev/null
create temp table months as
  select pg_temp.ask_at('jan', '2027-01-31 23:59:59+00') as jan, pg_temp.ask_at('jan-full', '2027-01-31 23:59:59+00') as full_jan;
select is(array[(select full_jan from months), pg_temp.ask_at('feb', '2027-02-01 00:00:00+00')],
  array['limit_reached', 'taken'],
  'Given the last second of a month in UTC, when the next month starts, then the count starts at 0');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('one', 3) \g /dev/null
update billing.plan_features set month_limit = 2 where plan = 'early_access' and feature = 'texts';
select is(pg_temp.ask('two'), 'limit_reached',
  'Given a limit lowered under what was used, when it is asked, then it is `limit_reached`');

select pg_temp.fresh(5) \g /dev/null
update billing.features set day_limit = 1 where key = 'texts';
select pg_temp.ask('mine') \g /dev/null
select is(array[pg_temp.ask('theirs', 1, 'texts', pg_temp.b()), pg_temp.used(pg_temp.b())::text], array['paused', '0'],
  'Given the day''s number for all businesses is full, when a business asks, then it is `paused` and its month is not counted');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('before') \g /dev/null
update billing.features set paused_since = now() where key = 'texts';
create temp table while_paused as select pg_temp.ask('next') as next, pg_temp.ask('before') as before;
update billing.features set paused_since = null where key = 'texts';
select is(array[(select next from while_paused), (select before from while_paused), pg_temp.ask('next')],
  array['paused', 'paused', 'taken'],
  'Given a feature is paused, when the next request asks, then it is `paused`, also with a key taken before; turned back on, the next is `taken`');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask('before') \g /dev/null
update billing.plan_features set is_on = false where plan = 'early_access' and feature = 'texts';
select is(pg_temp.ask('before'), 'not_in_plan',
  'Given a feature turned off, when a key taken before is used again, then it is `not_in_plan`');

select pg_temp.fresh(5) \g /dev/null
select pg_temp.ask_at('old', now() - interval '36 days'), pg_temp.ask_at('young', now() - interval '34 days') \g /dev/null
create temp table month_before as select pg_temp.used() as used;
create temp table cleaned as select billing.delete_old_usage_keys() as n;
select is(
  array[(select n::text from cleaned), (select string_agg(key, ',') from billing.usage_keys), pg_temp.used()::text],
  array['1', 'young', (select used::text from month_before)],
  'Given a usage key older than 35 days, when the daily clean up runs, then it is deleted and the month''s count stays');

select is((select count(*)::int from cron.job where jobname = 'delete-old-usage-keys' and schedule = '23 4 * * *'), 1,
  'Given the migrations ran, when `cron.job` is read, then `delete-old-usage-keys` is there once');

select pg_temp.fresh(1) \g /dev/null
select pg_temp.ask('mine') \g /dev/null
select is(array[pg_temp.ask('more'), pg_temp.ask('theirs', 1, 'texts', pg_temp.b())], array['limit_reached', 'taken'],
  'Given business A at its limit, when business B asks, then B is `taken`');

-- B678: a session's refusal is asked again, a text's is kept.
create function pg_temp.fresh_search(month_limit int, day_limit int default 1000) returns void language plpgsql as $$
begin
  perform pg_temp.fresh(5);
  update billing.plan_features p set month_limit = fresh_search.month_limit
   where p.plan = 'early_access' and p.feature = 'address_search';
  update billing.features f set day_limit = fresh_search.day_limit where f.key = 'address_search';
end
$$;
create function pg_temp.search_at(key text, at timestamptz default now()) returns text language sql as
  $$ select billing.take_at(pg_temp.a(), 'address_search', key, 1, at) ->> 'outcome' $$;
create function pg_temp.searched(month date) returns text language sql as $$
  select coalesce(sum(u.used), 0)::text from billing.usage u
   where u.business_id = pg_temp.a() and u.feature = 'address_search' and u.month = searched.month
$$;

select pg_temp.fresh_search(1) \g /dev/null
create temp table refused_search as
  select pg_temp.search_at('first') as first, pg_temp.search_at('later') as later;
update billing.plan_features set month_limit = 2 where plan = 'early_access' and feature = 'address_search';
select is(
  array[(select later from refused_search), pg_temp.search_at('later'), pg_temp.used(pg_temp.a(), 'address_search')::text],
  array['limit_reached', 'taken', '2'],
  'Given a session refused at the limit, when the limit goes up and it is asked again, then it is `taken` and one is counted');

select pg_temp.fresh_search(1) \g /dev/null
create temp table refused_in_may as
  select pg_temp.search_at('first', '2027-05-31 23:50:00+00') as first,
         pg_temp.search_at('later', '2027-05-31 23:59:59+00') as later;
select is(
  array[(select later from refused_in_may), pg_temp.search_at('later', '2027-06-01 00:00:00+00'),
        pg_temp.searched('2027-05-01'), pg_temp.searched('2027-06-01')],
  array['limit_reached', 'taken', '1', '1'],
  'Given a session refused at the limit, when the next month starts and it is asked again, then it is `taken`, in the new month');

select pg_temp.fresh_search(5, 1) \g /dev/null
create temp table refused_by_day as
  select pg_temp.search_at('first', '2027-05-10 12:00:00+00') as first,
         pg_temp.search_at('later', '2027-05-10 23:59:59+00') as later;
select is(
  array[(select later from refused_by_day), pg_temp.search_at('later', '2027-05-11 00:00:00+00'),
        pg_temp.searched('2027-05-01')],
  array['paused', 'taken', '2'],
  'Given a session refused because the day of all businesses was full, when the next day starts and it is asked again, then it is `taken`');

select pg_temp.fresh_search(1) \g /dev/null
create temp table still_refused as
  select pg_temp.search_at('first') as first, pg_temp.search_at('later') as later, pg_temp.search_at('later') as again;
select is(
  array[(select again from still_refused), pg_temp.used(pg_temp.a(), 'address_search')::text,
        (select used::text from billing.usage_days where feature = 'address_search')],
  array['limit_reached', '1', '1'],
  'Given a session refused at the limit, when it is asked again and the limit is the same, then it is `limit_reached` and nothing is counted');

select pg_temp.fresh(1) \g /dev/null
create temp table refused_texts as
  select pg_temp.ask_at('first', '2027-05-10 12:00:00+00') as first,
         pg_temp.ask_at('over', '2027-05-10 12:00:01+00') as over;
update billing.plan_features set month_limit = 5 where plan = 'early_access' and feature = 'texts';
update billing.features set day_limit = 1 where key = 'texts';
create temp table refused_text_by_day as select pg_temp.ask_at('full-day', '2027-05-10 12:00:02+00') as full_day;
select is(
  array[(select over from refused_texts), pg_temp.ask_at('over', '2027-05-11 00:00:00+00'),
        (select full_day from refused_text_by_day), pg_temp.ask_at('full-day', '2027-05-11 00:00:00+00'),
        pg_temp.used()::text],
  array['limit_reached', 'limit_reached', 'paused', 'paused', '1'],
  'Given a text refused at the limit or by a full day, when it is asked again after the limit went up or the day turned, then the answer is the same');

select pg_temp.fresh(500) \g /dev/null
create function pg_temp.code_of(command text) returns text language plpgsql as $$
begin
  execute command;
  return 'ran';
exception when others then
  return sqlstate;
end
$$;
select is(
  array[pg_temp.code_of($q$ select pg_temp.ask('k', 0) $q$),
        pg_temp.code_of($q$ select pg_temp.ask('k', 101) $q$),
        pg_temp.code_of($q$ select pg_temp.ask('') $q$),
        pg_temp.code_of($q$ select pg_temp.ask('has space') $q$),
        pg_temp.code_of($q$ select pg_temp.ask(repeat('a', 201)) $q$),
        (select count(*)::text from billing.usage_keys), pg_temp.used()::text],
  array['22023', '22023', '22023', '22023', '22023', '0', '0'],
  'Given units under 1 or over 100, or a key with an odd shape, when it is asked, then it is refused (22023) and nothing is saved');

select pg_temp.fresh(500) \g /dev/null
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    case when person is null then '' else json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  set local role jovi_api;
end
$$;
create temp table rights (n int, got text);
grant all on rights to jovi_api;
create function pg_temp.try(n int, command text) returns void language plpgsql as $$
declare got text;
begin
  execute command into got;
  insert into rights values (n, got::jsonb ->> 'outcome');
exception when others then
  insert into rights values (n, sqlstate);
end
$$;
select pg_temp.as_caller('00000000-0000-0000-0000-0000006770a1') \g /dev/null
select pg_temp.try(1, format('select billing.take(%L, %L, %L)', pg_temp.a(), 'texts', 'own')) \g /dev/null
select pg_temp.try(2, format('select billing.take(%L, %L, %L)', pg_temp.b(), 'texts', 'not-mine')) \g /dev/null
select pg_temp.try(3, format('select billing.give_back(%L, %L, %L)', pg_temp.b(), 'texts', 'not-mine')) \g /dev/null
select pg_temp.as_caller('00000000-0000-0000-0000-0000006770a2') \g /dev/null
select pg_temp.try(4, format('select billing.take(%L, %L, %L)', pg_temp.a(), 'texts', 'off')) \g /dev/null
select pg_temp.try(5, format('select billing.give_back(%L, %L, %L)', pg_temp.a(), 'texts', 'own')) \g /dev/null
select pg_temp.as_caller(null) \g /dev/null
select pg_temp.try(6, format('select billing.take(%L, %L, %L)', pg_temp.b(), 'texts', 'system')) \g /dev/null
select pg_temp.try(7, format('select billing.give_back(%L, %L, %L)', pg_temp.b(), 'texts', 'system')) \g /dev/null
reset role;
select is((select array_agg(got order by n) from rights),
  array['taken', '42501', '42501', '42501', '42501', 'taken', 'given_back'],
  'Given a caller who is not an active member of the business, when they ask or give back, then 42501; with no caller it works');

select * from finish();
rollback;
