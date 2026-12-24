-- B526 acceptance "Who the owner is", "Fair order" and "Permissions".
-- Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures, written as the database owner. A and B move rows; C to F answer who the owner is.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-000%s-0000000526%s', kind, lpad(n, 2, '0'))::uuid
$$;

insert into auth.users (id, phone, phone_confirmed_at)
select pg_temp.u('1', n::text), '1555000526' || n, now() from generate_series(1, 3) n;
insert into identity.users (id, phone, name)
select pg_temp.u('1', n::text), '+1555000526' || n, 'Person ' || n from generate_series(1, 3) n;
insert into identity.businesses (id, name, time_zone)
select pg_temp.u('b', n), 'Shop ' || n, 'America/New_York'
  from unnest(array['a', 'b', 'c', 'd', 'e', 'f']) n;
insert into identity.roles (business_id, key, name)
select b.id, k.key, k.key
  from identity.businesses b, unnest(array['owner', 'technician']) k (key)
 where b.id in (select pg_temp.u('b', n) from unnest(array['c', 'd', 'e', 'f']) n)
    on conflict do nothing;

-- `days`: how long ago the person joined.
create function pg_temp.member(
  b text, person text, role text, days int, active boolean default true, removed boolean default false
) returns void language sql as $$
  insert into identity.memberships (business_id, user_id, role_id, active, created_at, deleted_at)
  select pg_temp.u('b', b), pg_temp.u('1', person), r.id, active,
         now() - make_interval(days => days), case when removed then now() end
    from identity.roles r where r.business_id = pg_temp.u('b', b) and r.key = role
$$;

-- C: one owner, and a tech who joined earlier.
select pg_temp.member('c', '1', 'technician', 30), pg_temp.member('c', '2', 'owner', 10);
-- D: two owners; the one who has been there longer is written second.
select pg_temp.member('d', '1', 'owner', 5), pg_temp.member('d', '2', 'owner', 20);
-- E: the first owner is disabled, the second removed.
select pg_temp.member('e', '1', 'owner', 30, false), pg_temp.member('e', '2', 'owner', 20, true, true),
       pg_temp.member('e', '3', 'owner', 10);
-- F: nobody active owns it.
select pg_temp.member('f', '1', 'owner', 30, false), pg_temp.member('f', '2', 'owner', 20, true, true),
       pg_temp.member('f', '3', 'technician', 10);

grant usage on schema extensions to jovi_api;

-- Runs one statement as a role with no person: 'ran', 'missing' or the SQLSTATE.
create function pg_temp.as_role(r text, stmt text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute format('set local role %I', r);
  execute stmt;
  reset role;
  return 'ran';
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- The owner for the cap, read as the API; 'missing' while the function is not there.
create function pg_temp.owner_of(b uuid) returns text language plpgsql as $$
declare
  found uuid;
begin
  set local role jovi_api;
  execute 'select platform.email_cap_owner($1)' into found using b;
  reset role;
  return found::text;
exception when undefined_function then
  reset role;
  return 'missing';
end
$$;

-- Who the owner is ---------------------------------------------------------------------------------

select is(
  pg_temp.owner_of(pg_temp.u('b', 'c')),
  pg_temp.u('1', '2')::text,
  'Given a business with one owner and a tech who joined earlier, when its owner for the cap is read, then it is the owner'
);
select is(
  pg_temp.owner_of(pg_temp.u('b', 'd')),
  pg_temp.u('1', '2')::text,
  'Given a business with two owners, when its owner for the cap is read, then it is the one who has been in it longest'
);
select is(
  pg_temp.owner_of(pg_temp.u('b', 'e')),
  pg_temp.u('1', '3')::text,
  'Given a first owner who is disabled or removed, when the owner is read, then it is the next one'
);
select is(
  array[pg_temp.owner_of(pg_temp.u('b', 'f')), pg_temp.owner_of(pg_temp.u('b', '99'))],
  array[pg_temp.u('b', 'f')::text, pg_temp.u('b', '99')::text],
  'Given a business with no active owner, or an unknown id, when the owner is read, then it is the business id'
);

-- Fair order ---------------------------------------------------------------------------------------

-- The time the rows are moved to.
create function pg_temp.at() returns timestamptz language sql stable as $$
  select now() + interval '1 hour'
$$;

create function pg_temp.add_event(
  b text, due timestamptz default now() - interval '1 minute', state text default 'waiting'
) returns uuid language sql as $$
  insert into platform.outbox (business_id, name, payload, occurred_at, state, next_try_at)
  values (pg_temp.u('b', b), 'JobDone', '{}', now(), state, due)
  returning id
$$;

create function pg_temp.add_item(
  b text, due timestamptz default now() - interval '1 minute', state text default 'waiting'
) returns uuid language sql as $$
  insert into platform.queue (business_id, kind, payload, state, run_at)
  values (pg_temp.u('b', b), 'messaging.review_request', '{}', state, due)
  returning id
$$;

-- Moves a row to pg_temp.at() as the API.
create function pg_temp.move(fn text, id uuid) returns text language sql as $$
  select pg_temp.as_role('jovi_api',
    format('select platform.%I(%L::uuid, %L::timestamptz)', fn, id, pg_temp.at()))
$$;

-- How long after that time a row is due.
create function pg_temp.event(id uuid) returns text language sql as $$
  select (o.next_try_at - pg_temp.at())::text from platform.outbox o where o.id = event.id
$$;
create function pg_temp.item(id uuid) returns text language sql as $$
  select (q.run_at - pg_temp.at())::text from platform.queue q where q.id = item.id
$$;

create temp table turns as
  select n, b, pg_temp.add_event(b) as event, pg_temp.add_item(b) as item
    from unnest(array['a', 'a', 'b', 'a']) with ordinality as t (b, n);

create temp table event_moves as
  select n, b, event, pg_temp.move('event_later', event) as answer from turns order by n;
select is(
  (select array_agg(b || ' ' || pg_temp.event(event) order by n) from event_moves),
  array['a 00:00:00', 'a 00:00:20', 'b 00:00:00', 'a 00:00:40'],
  'Given three events of business A and one of B, when they are moved to the same later time, then A''s wait until that time, 20 and 40 seconds after it, and B''s until that time'
);

create temp table item_moves as
  select n, b, item, pg_temp.move('queue_later', item) as answer from turns order by n;
select is(
  (select array_agg(b || ' ' || pg_temp.item(item) order by n) from item_moves),
  array['a 00:00:00', 'a 00:00:20', 'b 00:00:00', 'a 00:00:40'],
  'Given three queue items of A and one of B, when they are moved to the same later time, then they take turns the same way'
);

delete from platform.outbox;
delete from platform.queue;
create temp table twice as
  select n, pg_temp.add_event('a') as event, pg_temp.add_item('a') as item
    from generate_series(1, 2) n;
create temp table twice_moves as
  select pg_temp.move('event_later', event) as e, pg_temp.move('queue_later', item) as q
    from twice order by n;
create temp table twice_again as
  select pg_temp.move('event_later', event) as e, pg_temp.move('queue_later', item) as q
    from twice where n = 2;
select is(
  (select array[pg_temp.event(event), pg_temp.item(item)] from twice where n = 2),
  array['00:00:20', '00:00:20'],
  'Given a row that is moved to the same time twice, when its time is read, then it did not count itself'
);

-- One row that does take a place (waiting for that time), among rows that don't.
delete from platform.outbox;
delete from platform.queue;
create temp table no_place as
  select array[pg_temp.add_event('a', pg_temp.at(), 'delivered'),
         pg_temp.add_event('a', pg_temp.at(), 'failed'),
         pg_temp.add_event('a', pg_temp.at() - interval '1 second'),
         pg_temp.add_event('a'),
         pg_temp.add_event('a', pg_temp.at() + interval '34 minutes'),
         pg_temp.add_event('b', pg_temp.at()),
         pg_temp.add_event('a', pg_temp.at()),
         pg_temp.add_item('a', pg_temp.at(), 'done'),
         pg_temp.add_item('a', pg_temp.at(), 'parked'),
         pg_temp.add_item('a', pg_temp.at(), 'dropped'),
         pg_temp.add_item('a', pg_temp.at() - interval '1 second'),
         pg_temp.add_item('a'),
         pg_temp.add_item('a', pg_temp.at() + interval '34 minutes'),
         pg_temp.add_item('b', pg_temp.at()),
         pg_temp.add_item('a', pg_temp.at())] as ids;
create temp table another as select pg_temp.add_event('a') as event, pg_temp.add_item('a') as item;
create temp table another_moves as
  select pg_temp.move('event_later', event) as e, pg_temp.move('queue_later', item) as q from another;
select is(
  (select array[pg_temp.event(event), pg_temp.item(item)] from another),
  array['00:00:20', '00:00:20'],
  'Given rows of a business that are delivered, or due before that time, when another is moved, then they take no place'
);

delete from platform.outbox;
delete from platform.queue;
create temp table crowd as
  select pg_temp.add_event('a', pg_temp.at()) as event, pg_temp.add_item('a', pg_temp.at()) as item
    from generate_series(1, 105);
create temp table late as select pg_temp.add_event('a') as event, pg_temp.add_item('a') as item;
create temp table late_moves as
  select pg_temp.move('event_later', event) as e, pg_temp.move('queue_later', item) as q from late;
select is(
  (select array[pg_temp.event(event), pg_temp.item(item)] from late),
  array['00:33:20', '00:33:20'],
  'Given over 100 rows of a business that wait for the same time, when one more is moved, then it waits 100 places (33 minutes 20 seconds) and not longer'
);

-- Late wake: the API slept past every time, so all rows are due at once ----------------------------

-- Writes one waiting event, `written` and `due` minutes ago.
create function pg_temp.old_event(b text, n int, written int, due int) returns void
language sql as $$
  insert into platform.outbox (business_id, name, payload, occurred_at, created_at, next_try_at)
  values (pg_temp.u('b', b), 'JobDone', jsonb_build_object('n', n), now(),
          now() - make_interval(mins => written), now() - make_interval(mins => due))
$$;

-- Claims as the API. Answers 'business n' in the order answered.
create function pg_temp.claimed(max int) returns text[] language plpgsql as $$
declare
  found text[];
begin
  set local role jovi_api;
  select array_agg(right(c.business_id::text, 1) || ' ' || (c.payload ->> 'n') order by c.place)
    into found
    from platform.claim_events(claimed.max) with ordinality
           as c (id, business_id, name, payload, occurred_at, created_at, state, attempts,
                 next_try_at, delivered_at, last_error, place);
  reset role;
  return found;
end
$$;

delete from platform.outbox;
select pg_temp.old_event('a', 1, 600, 60), pg_temp.old_event('a', 2, 599, 59),
       pg_temp.old_event('a', 3, 598, 58), pg_temp.old_event('b', 1, 500, 60);
select is(
  array[pg_temp.claimed(2)::text, pg_temp.claimed(10)::text],
  array['{"a 1","b 1"}', '{"a 2","a 3"}'],
  'Given held events that are all overdue, when `platform.claim_events` runs, then it takes and answers them by the time they waited for, so B has its turn before A''s second'
);

delete from platform.outbox;
select pg_temp.old_event('a', 3, 1, 1), pg_temp.old_event('b', 2, 2, 2),
       pg_temp.old_event('a', 1, 3, 3);
select is(
  pg_temp.claimed(10),
  array['a 1', 'b 2', 'a 3'],
  'Given events that were never moved, when `platform.claim_events` runs, then they come in the order they were written'
);

-- Permissions --------------------------------------------------------------------------------------

-- Usage on the schema, so only the grant on the function can refuse.
grant usage on schema platform to anon, authenticated, service_role;

select is(
  (select array_agg(pg_temp.as_role(r, format('select platform.email_cap_owner(%L)', pg_temp.u('b', 'c')))
                    order by n)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api'])
            with ordinality as roles (r, n)),
  array['42501', '42501', '42501', 'ran'],
  'Given `platform.email_cap_owner`, when anon, authenticated or service_role run it, then it is refused with 42501; `jovi_api` may'
);

-- "After this migration": the new function must be there, else nothing was migrated yet.
select is(
  array[(to_regprocedure('platform.email_cap_owner(uuid)') is not null)::text]
  || (select array_agg(pg_temp.as_role(r, format('select platform.%I(%L, now())', fn, pg_temp.u('1', '9')))
                       order by fn, r)
        from unnest(array['anon', 'authenticated', 'service_role']) r,
             unnest(array['event_later', 'queue_later']) fn),
  array['true', '42501', '42501', '42501', '42501', '42501', '42501'],
  'Given `platform.event_later` and `platform.queue_later` after this migration, when anon, authenticated or service_role run them, then they are still refused with 42501'
);

select * from finish();
rollback;
