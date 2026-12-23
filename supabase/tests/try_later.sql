-- B467 acceptance "Waiting is not failing" and "Permissions" in the database: an event or a queue
-- item is moved to later without spending a try. The workers' side is in apps/api/src/platform.
-- Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures, written as the database owner.
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000004670a', 'Key Pro', 'America/New_York');

grant usage on schema extensions to jovi_api;

-- Runs one statement as a role with no person, then goes back to the owner. Answers 'ran' ('ok'
-- would read as a test line), or the SQLSTATE when it fails ('missing' while the function is not there yet).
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

create function pg_temp.later(fn text, id uuid, at timestamptz, r text default 'jovi_api')
returns text language sql as $$
  select pg_temp.as_role(r, format('select platform.%I(%L::uuid, %L::timestamptz)', fn, id, at))
$$;

create function pg_temp.add_event(tries int, state text default 'waiting') returns uuid
language sql as $$
  insert into platform.outbox (business_id, name, payload, occurred_at, attempts, state, next_try_at)
  values ('00000000-0000-0000-0000-00000004670a', 'JobDone', '{}', now(), tries, state,
          now() - interval '1 minute')
  returning id
$$;

create function pg_temp.add_item(tries int, state text default 'waiting') returns uuid
language sql as $$
  insert into platform.queue (business_id, kind, payload, tries, state, run_at)
  values ('00000000-0000-0000-0000-00000004670a', 'messaging.review_request', '{}', tries, state,
          now() - interval '1 minute')
  returning id
$$;

create function pg_temp.event(id uuid) returns text language sql as $$
  select concat_ws('/', o.state, o.attempts, o.next_try_at - now()) from platform.outbox o
   where o.id = event.id
$$;

create function pg_temp.item(id uuid) returns text language sql as $$
  select concat_ws('/', q.state, q.tries, q.run_at - now()) from platform.queue q
   where q.id = item.id
$$;

-- Moved to later ----------------------------------------------------------------------------------

create temp table claimed as select pg_temp.add_event(2) as event, pg_temp.add_item(2) as item;
select pg_temp.as_role('jovi_api', 'select platform.claim_events(10)');
select pg_temp.as_role('jovi_api', 'select platform.claim_queue(10)');
select is(
  array[pg_temp.later('event_later', event, now() + interval '10 hours'), pg_temp.event(event),
        pg_temp.later('queue_later', item, now() + interval '10 hours'), pg_temp.item(item)],
  array['ran', 'waiting/2/10:00:00', 'ran', 'waiting/2/10:00:00'],
  'Given a claimed event or queue item, when it is moved to later, then it is `waiting` until that time and its try is given back'
) from claimed;

create temp table unclaimed as select pg_temp.add_event(0) as event, pg_temp.add_item(0) as item;
select is(
  array[pg_temp.later('event_later', event, now() + interval '1 hour'), pg_temp.event(event),
        pg_temp.later('queue_later', item, now() + interval '1 hour'), pg_temp.item(item)],
  array['ran', 'waiting/0/01:00:00', 'ran', 'waiting/0/01:00:00'],
  'Given an event or queue item with 0 tries, when it is moved to later, then its tries stay 0, never under'
) from unclaimed;

-- Five days in a row ------------------------------------------------------------------------------

delete from platform.outbox;
delete from platform.queue;
create temp table daily as select pg_temp.add_event(0) as event, pg_temp.add_item(0) as item;

-- Each round is one day: the row is due, claimed and moved to the next day.
create function pg_temp.wait_days(days int) returns void language plpgsql as $$
begin
  for day in 1..days loop
    update platform.outbox set next_try_at = now() - interval '1 minute';
    update platform.queue set run_at = now() - interval '1 minute';
    perform pg_temp.as_role('jovi_api', 'select platform.claim_events(10)');
    perform pg_temp.as_role('jovi_api', 'select platform.claim_queue(10)');
    perform pg_temp.later('event_later', event, now() + interval '24 hours'),
            pg_temp.later('queue_later', item, now() + interval '24 hours')
       from daily;
  end loop;
  update platform.outbox set next_try_at = now() - interval '1 minute';
  update platform.queue set run_at = now() - interval '1 minute';
end
$$;

select pg_temp.wait_days(5);
select pg_temp.as_role('jovi_api', 'select platform.claim_queue(10)');
select is(
  (select concat_ws('/', q.state, q.tries) from platform.queue q),
  'waiting/1',
  'Given an item that waited 5 days in a row, when it runs, then it is not parked'
);

select pg_temp.wait_days(5);
select pg_temp.as_role('jovi_api', 'select platform.claim_events(10)');
select pg_temp.as_role('jovi_api', format('select platform.event_failed(%L, %L)', event, 'down'))
  from daily;
select is(
  (select concat_ws('/', o.state, o.attempts) from platform.outbox o),
  'waiting/1',
  'Given an event that waited 10 days in a row, when its next try fails, then it is its first try and it does not give up'
);

-- Rows that ended ---------------------------------------------------------------------------------

create temp table ended as
  select 'event_later' as fn, s as state, pg_temp.add_event(3, s) as id
    from unnest(array['delivered', 'failed']) s
  union all
  select 'queue_later', s, pg_temp.add_item(3, s) from unnest(array['done', 'parked', 'dropped']) s;
create temp table moved as
  select fn, state, id, pg_temp.later(fn, id, now() + interval '1 hour') as answer from ended;
select is(
  (select array_agg(answer || ' ' || case fn when 'event_later' then pg_temp.event(id)
                                             else pg_temp.item(id) end order by fn, state)
     from moved),
  array['ran delivered/3/-00:01:00', 'ran failed/3/-00:01:00',
        'ran done/3/-00:01:00', 'ran dropped/3/-00:01:00', 'ran parked/3/-00:01:00'],
  'Given a row that is delivered, done, parked or failed, when it is moved to later, then it does not change'
);

-- Too far ahead -----------------------------------------------------------------------------------

create temp table far as select pg_temp.add_event(1) as event, pg_temp.add_item(1) as item;
select is(
  array[pg_temp.later('event_later', event, now() + interval '25 hours 1 second'), pg_temp.event(event),
        pg_temp.later('queue_later', item, now() + interval '25 hours 1 second'), pg_temp.item(item)],
  array['22023', 'waiting/1/-00:01:00', '22023', 'waiting/1/-00:01:00'],
  'Given a time more than 25 hours ahead, when a row is moved to it, then it is refused with 22023'
) from far;
select is(
  array[pg_temp.later('event_later', event, now() + interval '25 hours'),
        pg_temp.later('queue_later', item, now() + interval '25 hours')],
  array['ran', 'ran'],
  'Given a time exactly 25 hours ahead, when a row is moved to it, then it is taken'
) from far;

-- Permissions -------------------------------------------------------------------------------------

-- Usage on the schema, so only the grant on the function can refuse.
grant usage on schema platform to anon, authenticated, service_role;
create temp table asked as select pg_temp.add_event(1) as event, pg_temp.add_item(1) as item;
select is(
  (select array_agg(pg_temp.later('event_later', event, now(), r) || ' '
                    || pg_temp.later('queue_later', item, now(), r) order by n)
     from asked, unnest(array['anon', 'authenticated', 'service_role', 'jovi_api'])
                   with ordinality as roles (r, n)),
  array['42501 42501', '42501 42501', '42501 42501', 'ran ran'],
  'Given `platform.event_later` and `platform.queue_later`, when anon, authenticated or service_role run them, then they are refused with 42501; `jovi_api` may'
);

select is(
  (select array_agg(p.proname || ' ' || p.prosecdef || ' ' || array_to_string(p.proconfig, ',')
                    order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'platform' and p.proname in ('event_later', 'queue_later')),
  array['event_later true search_path=""', 'queue_later true search_path=""'],
  'Given `platform.event_later` and `platform.queue_later`, when the catalog is read, then both are security definer with an empty search_path'
);

select * from finish();
rollback;
