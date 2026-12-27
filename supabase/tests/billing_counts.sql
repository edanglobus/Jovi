-- B684: emails and photos are counted and never stopped by a number.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000068400a', 'Key Pro', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000068400b', 'Bob Locks', 'America/Chicago', 35);

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000068400a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000068400b'::uuid $$;
create function pg_temp.ask(feature text, key text) returns text language sql as
  $$ select billing.take(pg_temp.a(), feature, key, 1) ->> 'outcome' $$;
create function pg_temp.used(feature text, business uuid default pg_temp.a()) returns int language sql as $$
  select coalesce(sum(u.used), 0)::int from billing.usage u where u.business_id = business and u.feature = used.feature
$$;
-- Starts a test clean, with these features on at one a month.
create function pg_temp.fresh() returns void language plpgsql as $$
begin
  delete from billing.usage_keys;
  delete from billing.usage;
  delete from billing.usage_days;
  update billing.plan_features set is_on = true, month_limit = 1
   where plan = 'early_access' and feature in ('emails', 'photos', 'texts');
end
$$;

select pg_temp.fresh() \g /dev/null
create temp table over_number as
  select pg_temp.ask('emails', 'e1') as e1, pg_temp.ask('emails', 'e2') as e2,
         pg_temp.ask('photos', 'p1') as p1, pg_temp.ask('photos', 'p2') as p2;
select is(
  (select array[e2, pg_temp.used('emails')::text, p2, pg_temp.used('photos')::text] from over_number),
  array['taken', '2', 'taken', '2'],
  'Given a month number on `emails` or `photos` that is used up, when one more is asked, then it is `taken` and the count goes over the number');

select pg_temp.fresh() \g /dev/null
create temp table both_kinds as
  select pg_temp.ask('texts', 't1') as t1, pg_temp.ask('texts', 't2') as t2,
         pg_temp.ask('emails', 'e1') as e1, pg_temp.ask('emails', 'e2') as e2;
select is(
  (select array[t2, pg_temp.used('texts')::text, e2] from both_kinds),
  array['limit_reached', '1', 'taken'],
  'Given a feature of kind `stops` at its number, when one more is asked, then it is still `limit_reached`');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask('emails', 'e1'), pg_temp.ask('photos', 'p1') \g /dev/null
create temp table twice_over as
  select pg_temp.ask('emails', 'e2') as e2, pg_temp.ask('photos', 'p2') as p2;
create temp table twice_again as
  select pg_temp.ask('emails', 'e2') as e2, pg_temp.ask('photos', 'p2') as p2;
select is(
  (select array[e2, p2, pg_temp.used('emails')::text, pg_temp.used('photos')::text] from twice_again),
  array['taken', 'taken', '2', '2'],
  'Given the same email key or file id twice, when it is asked, then one is counted, also over the number');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask('emails', 'e1') \g /dev/null
select pg_temp.ask('emails', 'e2') \g /dev/null
create temp table back as
  select billing.give_back(pg_temp.a(), 'emails', 'e2') ->> 'outcome' as outcome;
select is(
  array[(select outcome from back), pg_temp.used('emails')::text],
  array['given_back', '1'],
  'Given an email given back over the number, when the month is read, then one went back');

select pg_temp.fresh() \g /dev/null
select pg_temp.ask('emails', 'e1'), pg_temp.ask('photos', 'p1') \g /dev/null
select pg_temp.ask('emails', 'e2'), pg_temp.ask('photos', 'p2') \g /dev/null
select is(
  array[pg_temp.used('emails'), pg_temp.used('photos'),
        pg_temp.used('emails', pg_temp.b()), pg_temp.used('photos', pg_temp.b())],
  array[2, 2, 0, 0],
  'Given emails and photos of business A, when business B''s month is read, then it is 0');

select * from finish();
rollback;
