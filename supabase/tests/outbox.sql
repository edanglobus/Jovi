-- B76 acceptance: event outbox. Spec: agent-os/specs/2026-12-15-0450-event-outbox
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Ann owns business A, Bob owns business B.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000076a1', '+15550007601', now()),
  ('00000000-0000-0000-0000-0000000076b1', '+15550007602', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000076a1', '+15550007601', 'Ann'),
  ('00000000-0000-0000-0000-0000000076b1', '+15550007602', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000760a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000760b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000076ad', '00000000-0000-0000-0000-00000000760a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000076bd', '00000000-0000-0000-0000-00000000760b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000760a'::uuid, '00000000-0000-0000-0000-0000000076ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000760b', '00000000-0000-0000-0000-0000000076bd', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000000760a', '00000000-0000-0000-0000-0000000076a1', '00000000-0000-0000-0000-0000000076ad'),
  ('00000000-0000-0000-0000-00000000760b', '00000000-0000-0000-0000-0000000076b1', '00000000-0000-0000-0000-0000000076bd');

grant usage on schema extensions to jovi_api;

-- Runs one statement as a role signed in as a person, then goes back to the owner. Answers the
-- result text, or the SQLSTATE when it fails ('missing' while the function is not there yet).
create function pg_temp.as_role(r text, person uuid, stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', r)::text, true);
  execute format('set local role %I', r);
  execute stmt into result;
  reset role;
  return result;
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Adds a row as the owner of the database. Answers its id.
create function pg_temp.seed(business uuid, n int, attempts int, next_try interval) returns uuid
language sql as $$
  insert into platform.outbox (business_id, name, payload, occurred_at, created_at, attempts, next_try_at)
  values (business, 'OffersSent', json_build_object('n', n)::jsonb,
          now() - make_interval(mins => 100 - n), now() - make_interval(mins => 100 - n),
          attempts, now() + next_try)
  returning id
$$;

-- Claims as the API role. Answers the claimed ids in the order answered.
create function pg_temp.claim(max int) returns uuid[] language plpgsql as $$
declare
  ids uuid[];
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute format('select coalesce(array_agg(id), ''{}'') from platform.claim_events(%s)', max) into ids;
  reset role;
  return ids;
exception when undefined_function then
  reset role;
  return null;
end
$$;

create function pg_temp.api(stmt text) returns text language sql as $$
  select pg_temp.as_role('jovi_api', null, stmt)
$$;

-- Outbox ----------------------------------------------------------------------------------------

-- Ann signs in; the result row is read back as the owner of the database.
select pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000076a1',
  $$select platform.add_event('00000000-0000-0000-0000-00000000760a', 'OffersSent', now(),
      '{"jobId": "j1"}')::text$$);
select results_eq(
  $$select business_id::text, name, state, attempts, payload::text from platform.outbox$$,
  $$values ('00000000-0000-0000-0000-00000000760a', 'OffersSent', 'waiting', 0, '{"jobId": "j1"}')$$,
  'Given an owner of business A, when `platform.add_event` runs for A, then one `waiting` row with 0 attempts is saved'
);

delete from platform.outbox;
create temp table seeded as
  select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 3, 0, interval '-1 minute') as newest,
         pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 0, interval '-1 minute') as oldest,
         pg_temp.seed('00000000-0000-0000-0000-00000000760b', 2, 0, interval '-1 minute') as middle;
create temp table first_claim as select pg_temp.claim(10) as ids;
select is(
  array[(select ids::text from first_claim),
        (select string_agg(concat_ws('/', attempts, (next_try_at = now() + interval '60 seconds')::text), ',' order by created_at)
           from platform.outbox)],
  array[(select array[oldest, middle, newest]::text from seeded),
        '1/true,1/true,1/true'],
  'Given waiting rows, when `platform.claim_events` runs, then it answers the due rows oldest first, adds one attempt and moves `next_try_at` 60 seconds ahead'
);

select is(
  pg_temp.claim(10),
  '{}'::uuid[],
  'Given a row claimed a moment ago, when `platform.claim_events` runs again, then that row is not answered'
);

delete from platform.outbox;
select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 0, interval '1 hour');
select is(
  pg_temp.claim(10),
  '{}'::uuid[],
  'Given a row whose `next_try_at` is in the future, when `platform.claim_events` runs, then it is not answered'
);

delete from platform.outbox;
create temp table one as select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 0, interval '-1 minute') as id;
select pg_temp.claim(10);
select pg_temp.api(format('select platform.event_delivered(%L)::text', (select id from one)));
update platform.outbox set next_try_at = now() - interval '1 minute';
select is(
  array[(select state || '/' || (delivered_at is not null)::text from platform.outbox),
        pg_temp.claim(10)::text],
  array['delivered/true', '{}'],
  'Given a claimed row, when `platform.event_delivered` runs, then the row is `delivered` with `delivered_at` set and is never claimed again'
);

delete from platform.outbox;
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 3, interval '1 minute');
select pg_temp.api(format('select platform.event_failed(%L, %L)::text', (select id from one), 'push down'));
select is(
  (select concat_ws('/', state, last_error, (next_try_at = now() + interval '8 seconds')::text)
     from platform.outbox),
  'waiting/push down/true',
  'Given a claimed row with 3 attempts, when `platform.event_failed` runs, then the error is saved and `next_try_at` is 8 seconds ahead'
);

delete from platform.outbox;
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 10, interval '1 minute');
select pg_temp.api(format('select platform.event_failed(%L, %L)::text', (select id from one), 'push down'));
update platform.outbox set next_try_at = now() - interval '1 minute';
select is(
  array[(select state from platform.outbox), pg_temp.claim(10)::text],
  array['failed', '{}'],
  'Given a claimed row with 10 attempts, when `platform.event_failed` runs, then the row is `failed` and is never claimed again'
);

delete from platform.outbox;
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 2, interval '1 minute');
select is(
  array[pg_temp.api(format('select platform.event_failed(%L, %L)', (select id from one), 'push down')),
        (select state from platform.outbox)],
  array['waiting', 'waiting'],
  'Given a waiting row, when `platform.event_failed` runs, then it answers the new state'
);

delete from platform.outbox;
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 2, interval '1 minute');
update platform.outbox set state = 'delivered', delivered_at = now();
select is(
  array[coalesce(pg_temp.api(format('select platform.event_failed(%L, %L)', (select id from one), 'late')), 'null'),
        (select concat_ws('/', state, coalesce(last_error, 'none')) from platform.outbox),
        pg_temp.claim(10)::text],
  array['null', 'delivered/none', '{}'],
  'Given a row another deliverer already delivered, when a late `platform.event_failed` runs, then the row stays `delivered` and is never claimed again'
);

delete from platform.outbox;
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000000760a', 1, 10, interval '1 minute');
update platform.outbox set state = 'failed';
select pg_temp.api(format('select platform.event_delivered(%L)::text', (select id from one)));
select is(
  (select concat_ws('/', state, (delivered_at is null)::text) from platform.outbox),
  'failed/true',
  'Given a `failed` row, when `platform.event_delivered` runs, then the row stays `failed`'
);

select is(
  pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000076a1',
    format($$select platform.add_event('00000000-0000-0000-0000-00000000760a', 'OffersSent', now(),
      %L)::text$$, json_build_object('note', repeat('x', 2000))::text)),
  '23514',
  'Given a payload over 1 KB, when `platform.add_event` runs, then it is refused (ids only)'
);

select is(
  array[pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000076a1', 'select count(*)::text from platform.outbox'),
        pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000076a1',
          $$insert into platform.outbox (business_id, name, payload, occurred_at)
            values ('00000000-0000-0000-0000-00000000760a', 'OffersSent', '{}', now())$$),
        pg_temp.api('select count(*)::text from platform.outbox'),
        pg_temp.api($$insert into platform.outbox (business_id, name, payload, occurred_at)
            values ('00000000-0000-0000-0000-00000000760a', 'OffersSent', '{}', now())$$)],
  array['42501', '42501', '42501', '42501'],
  'Given `platform.outbox`, when `authenticated` or `jovi_api` selects or inserts directly, then it is refused'
);

-- Permissions -----------------------------------------------------------------------------------

select is(
  pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000076a1',
    $$select platform.add_event('00000000-0000-0000-0000-00000000760b', 'OffersSent', now(), '{}')::text$$),
  '42501',
  'Given a caller who is not a member of business B, when `platform.add_event` runs for B, then it is refused with 42501'
);

select is(
  (select array_agg(pg_temp.as_role(r, '00000000-0000-0000-0000-0000000076a1', stmt) order by r, stmt)
     from (values ('anon'), ('authenticated')) roles(r)
    cross join (values ('select count(*)::text from platform.claim_events(5)'),
                       ('select platform.event_delivered(gen_random_uuid())::text'),
                       ('select platform.event_failed(gen_random_uuid(), ''x'')::text')) calls(stmt)),
  array_fill('42501'::text, array[6]),
  'Given `anon` or `authenticated`, when they call `platform.claim_events`, `event_delivered` or `event_failed`, then it is refused'
);

select * from finish();
rollback;
