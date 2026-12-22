-- B360 acceptance (database side): Expo push tickets kept per business, the 15 minute plan of
-- 'messaging.read_push_receipts' queue items, the due and settle functions, and who may run them.
-- Spec: agent-os/specs/2026-12-22-1603-push-receipts
-- The API calls keep, due and settle as jovi_api with no claims (asSystem); pg_cron runs the plan
-- as the owner. now() is fixed in the transaction, so sent_at is set relative to it. Every
-- statement that touches a new object goes through a guarded helper, so each line fails alone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

grant usage on schema extensions to jovi_api, authenticated, anon, service_role;

-- Ids end in 000000360xxx.
create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000360' || tag)::uuid
$$;
create function pg_temp.token(n text) returns text language sql immutable as $$
  select 'ExponentPushToken[b360-' || n || ']'
$$;

-- Ann owns A (b01), Ben owns B (b02); Cal (C, b03: young tickets), Dot (D, b04: no ticket),
-- Eve (E, b05: a waiting read item), Fay (F, b06: 1001 due tickets), Dee (no business, deletes
-- her account). Memberships are not needed: tickets come from the notification's business.
insert into auth.users (id)
  select pg_temp.id(t) from unnest(array['a01', 'a02', 'a03', 'a04', 'a05', 'a06', 'a07']) t;
insert into identity.users (id, name) values
  (pg_temp.id('a01'), 'Ann'), (pg_temp.id('a02'), 'Ben'), (pg_temp.id('a03'), 'Cal'),
  (pg_temp.id('a04'), 'Dot'), (pg_temp.id('a05'), 'Eve'), (pg_temp.id('a06'), 'Fay'),
  (pg_temp.id('a07'), 'Dee');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('b01'), 'A Keys', 'America/New_York'),
  (pg_temp.id('b02'), 'B Keys', 'America/New_York'),
  (pg_temp.id('b03'), 'C Keys', 'America/New_York'),
  (pg_temp.id('b04'), 'D Keys', 'America/New_York'),
  (pg_temp.id('b05'), 'E Keys', 'America/New_York'),
  (pg_temp.id('b06'), 'F Keys', 'America/New_York');
-- One notification per person, in their business (Dee's in A).
insert into messaging.notifications (id, business_id, user_id, category) values
  (pg_temp.id('e01'), pg_temp.id('b01'), pg_temp.id('a01'), 'evening_summary'),
  (pg_temp.id('e02'), pg_temp.id('b02'), pg_temp.id('a02'), 'evening_summary'),
  (pg_temp.id('e03'), pg_temp.id('b03'), pg_temp.id('a03'), 'evening_summary'),
  (pg_temp.id('e05'), pg_temp.id('b05'), pg_temp.id('a05'), 'evening_summary'),
  (pg_temp.id('e06'), pg_temp.id('b06'), pg_temp.id('a06'), 'evening_summary'),
  (pg_temp.id('e07'), pg_temp.id('b01'), pg_temp.id('a07'), 'evening_summary');
insert into messaging.push_tokens (id, user_id, token) values
  (pg_temp.id('c11'), pg_temp.id('a01'), pg_temp.token('ann-phone')),
  (pg_temp.id('c12'), pg_temp.id('a01'), pg_temp.token('ann-tablet')),
  (pg_temp.id('c13'), pg_temp.id('a01'), pg_temp.token('ann-watch')),
  (pg_temp.id('c14'), pg_temp.id('a01'), pg_temp.token('ann-old')),
  (pg_temp.id('c21'), pg_temp.id('a02'), pg_temp.token('ben-phone')),
  (pg_temp.id('c22'), pg_temp.id('a02'), pg_temp.token('ben-tablet')),
  (pg_temp.id('c31'), pg_temp.id('a03'), pg_temp.token('cal-phone')),
  (pg_temp.id('c51'), pg_temp.id('a05'), pg_temp.token('eve-phone')),
  (pg_temp.id('c61'), pg_temp.id('a06'), pg_temp.token('fay-phone')),
  (pg_temp.id('c71'), pg_temp.id('a07'), pg_temp.token('dee-phone'));
-- Eve's business already has a waiting read item.
insert into platform.queue (business_id, kind, payload, run_at, state, tries, requested_by)
  values (pg_temp.id('b05'), 'messaging.read_push_receipts', '{}', now(), 'waiting', 0, null);

-- Runs one statement as a role, with that person's claims (null: no caller). SQLSTATE or 'ok'.
create function pg_temp.state_as(who text, person uuid, statement text) returns text
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute format('set local role %I', who);
  execute statement;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'ok';
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;

-- A statement's jsonb answer as jovi_api with no caller, or its SQLSTATE.
create function pg_temp.system(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute statement into result;
  reset role;
  return result;
exception when others then
  reset role;
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- One boolean query as the database owner; false when it fails.
create function pg_temp.yes(query text) returns boolean language plpgsql as $$
declare
  answer boolean;
begin
  execute query into answer;
  return coalesce(answer, false);
exception when others then
  return false;
end
$$;

-- A ticket row added as the owner, sent `age` ago. False when it fails (no table yet).
create function pg_temp.ticket(id text, bb text, token_tag text, age interval) returns boolean
language sql as $$
  select pg_temp.yes(format(
    'with t as (insert into messaging.push_tickets (id, business_id, token_id, sent_at)
                values (%L, %L, %L, now() - %L::interval) returning 1)
     select count(*) = 1 from t', id, pg_temp.id('b' || bb), pg_temp.id(token_tag), age))
$$;

-- The kept tickets of a business: [[id, token row id]] by id; null when it fails.
create function pg_temp.tickets(bb text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select coalesce(jsonb_agg(jsonb_build_array(id, token_id) order by id collate "C"), ''[]'')
             from messaging.push_tickets where business_id = $1'
    into answer using pg_temp.id('b' || bb);
  return answer;
exception when others then
  return null;
end
$$;

-- The read items of a business: [[state, payload, requested_by]].
create function pg_temp.read_items(bb text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_array(q.state, q.payload, q.requested_by)
                            order by q.created_at, q.id), '[]')
    from platform.queue q
   where q.business_id = pg_temp.id('b' || bb) and q.kind = 'messaging.read_push_receipts'
$$;

-- Runs the planner as the owner (pg_cron does); null while the function is missing.
create function pg_temp.plan() returns int language plpgsql as $$
declare
  result int;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select messaging.plan_push_receipt_reads()' into result;
  return result;
exception when others then
  return null;
end
$$;

-- Keep tickets ---------------------------------------------------------------------------------

select is(
  jsonb_build_array(
    pg_temp.state_as('jovi_api', null, format(
      'select messaging.keep_push_tickets(%L, %L::jsonb)',
      pg_temp.id('e01'),
      jsonb_build_array(
        jsonb_build_object('id', 'b360-keep-1', 'token', pg_temp.token('ann-phone')),
        jsonb_build_object('id', 'b360-keep-2', 'token', pg_temp.token('ann-tablet'))))),
    pg_temp.tickets('01')),
  jsonb_build_array('ok', jsonb_build_array(
    jsonb_build_array('b360-keep-1', pg_temp.id('c11')),
    jsonb_build_array('b360-keep-2', pg_temp.id('c12')))),
  'Given a push to a person with 2 tokens, when Expo answers 2 ok tickets with ids, then both tickets are kept with the notification''s business and their token'
);

select is(
  jsonb_build_array(
    pg_temp.state_as('jovi_api', null, format(
      'select messaging.keep_push_tickets(%L, %L::jsonb)',
      pg_temp.id('e02'),
      jsonb_build_array(
        jsonb_build_object('id', 'b360-removed', 'token', pg_temp.token('ben-removed-in-between')),
        jsonb_build_object('id', 'b360-ben-1', 'token', pg_temp.token('ben-phone'))))),
    pg_temp.tickets('02')),
  jsonb_build_array('ok', jsonb_build_array(jsonb_build_array('b360-ben-1', pg_temp.id('c21')))),
  'Given a ticket for a token removed in between, when tickets are kept, then that ticket is skipped and the others are kept'
);

select is(
  jsonb_build_array(
    pg_temp.state_as('jovi_api', null, format(
      'select messaging.keep_push_tickets(%L, %L::jsonb)',
      pg_temp.id('e02'),
      jsonb_build_array(jsonb_build_object('id', 'b360-ben-1', 'token', pg_temp.token('ben-phone'))))),
    pg_temp.tickets('02')),
  jsonb_build_array('ok', jsonb_build_array(jsonb_build_array('b360-ben-1', pg_temp.id('c21')))),
  'Given the same ticket id kept twice, when the second keep runs, then there is still one row'
);

select is(
  jsonb_build_array(
    pg_temp.state_as('jovi_api', null, format(
      'select messaging.keep_push_tickets(%L, %L::jsonb)',
      pg_temp.id('e01'),
      jsonb_build_array(jsonb_build_object('id', 'b360-cross', 'token', pg_temp.token('ben-phone'))))),
    pg_temp.yes($$select not exists (select 1 from messaging.push_tickets where id = 'b360-cross')$$)),
  '["ok", true]'::jsonb,
  'Given a ticket whose token now belongs to another person than the notification''s, when tickets are kept, then that ticket is skipped (a gone receipt can never forget another person''s token)'
);

-- Plan the reads -------------------------------------------------------------------------------

-- A: one ticket 20 minutes old (and the two just kept). C: only a 14 minute old ticket. D: none.
-- E: an old ticket and a waiting item. F: 1001 due tickets plus one young.
select pg_temp.ticket('b360-a-due', '01', 'c11', interval '20 minutes');
select pg_temp.ticket('b360-c-young', '03', 'c31', interval '14 minutes');
select pg_temp.ticket('b360-e-due', '05', 'c51', interval '30 minutes');
select pg_temp.yes(format($q$
  with t as (
    insert into messaging.push_tickets (id, business_id, token_id, sent_at)
    select 'b360-f-' || lpad(n::text, 4, '0'), %L, %L, now() - interval '20 minutes' - n * interval '1 second'
      from generate_series(1, 1001) n
    returning 1)
  select count(*) = 1001 from t$q$, pg_temp.id('b06'), pg_temp.id('c61')));
select pg_temp.ticket('b360-f-young', '06', 'c61', interval '1 minute');

create temp table plan_runs (name text, answer int);
insert into plan_runs values ('first', pg_temp.plan());

select is(
  jsonb_build_object('a', pg_temp.read_items('01'), 'f', pg_temp.read_items('06')),
  jsonb_build_object('a', '[["waiting", {}, null]]'::jsonb, 'f', '[["waiting", {}, null]]'::jsonb),
  'Given a business with a ticket sent 15 minutes ago or more, when the plan runs, then one waiting `messaging.read_push_receipts` item is added for it with payload `{}`'
);

select is(
  jsonb_build_object('ran', (select answer from plan_runs where name = 'first') is not null,
                     'young', pg_temp.read_items('03'), 'none', pg_temp.read_items('04')),
  '{"ran": true, "young": [], "none": []}'::jsonb,
  'Given a business whose tickets are all younger than 15 minutes, or with no ticket, when the plan runs, then no item is added'
);

insert into plan_runs values ('second', pg_temp.plan());
select is(
  jsonb_build_object('second', (select answer from plan_runs where name = 'second'),
                     'a', jsonb_array_length(pg_temp.read_items('01')),
                     'e', jsonb_array_length(pg_temp.read_items('05'))),
  '{"second": 0, "a": 1, "e": 1}'::jsonb,
  'Given a business already has a waiting read item, when the plan runs again, then no second item is added'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'plan-push-receipt-reads'$$,
  $$values ('plan-push-receipt-reads', '4-59/15 * * * *',
            'select messaging.plan_push_receipt_reads()')$$,
  'Given the migrations ran, when `cron.job` is read, then `plan-push-receipt-reads` runs `messaging.plan_push_receipt_reads()` at `4-59/15 * * * *`'
);

-- Holds before B360 too: the kind must never get a queue_kinds row.
select is(
  array(select pg_temp.state_as(r, pg_temp.id('a01'), format(
          'select platform.enqueue(%L, ''messaging.read_push_receipts'', ''{}''::jsonb)',
          pg_temp.id('b01')))
          from unnest(array['authenticated', 'anon', 'jovi_api']) r)
  || array[(not exists (select 1 from platform.queue_kinds
                         where kind = 'messaging.read_push_receipts'))::text],
  array['42501', '42501', '42501', 'true'],
  'Given a caller, when they add a `messaging.read_push_receipts` item through the queue request path, then it is refused (no `platform.queue_kinds` row)'
);

-- Read the receipts (database side) ----------------------------------------------------------

create temp table due_f as
  select pg_temp.system(format('select to_jsonb(messaging.due_push_tickets(%L, 1000))',
                               pg_temp.id('b06'))) as ids;
select is(
  (select jsonb_build_object(
     'count', case when jsonb_typeof(ids) = 'array' then jsonb_array_length(ids) end,
     'oldest_first', ids = (select jsonb_agg('b360-f-' || lpad(n::text, 4, '0') order by n desc)
                              from generate_series(2, 1001) n),
     'first', ids -> 0, 'last', ids -> -1) from due_f),
  '{"count": 1000, "oldest_first": true, "first": "b360-f-1001", "last": "b360-f-0002"}'::jsonb,
  'Given more than 1000 due tickets, when the read item runs, then it reads the 1000 oldest and the rest stay for the next item'
);

-- A's tickets for the settle: ok, waiting, gone (watch, plus a second watch ticket), expired.
select pg_temp.ticket('b360-a-ok', '01', 'c11', interval '20 minutes');
select pg_temp.ticket('b360-a-wait', '01', 'c11', interval '20 minutes');
select pg_temp.ticket('b360-a-gone', '01', 'c13', interval '20 minutes');
select pg_temp.ticket('b360-a-gone-2', '01', 'c13', interval '16 minutes');
select pg_temp.ticket('b360-a-expired', '01', 'c14', interval '24 hours');
-- B's tickets that A's item names.
select pg_temp.ticket('b360-b-done', '02', 'c21', interval '20 minutes');
select pg_temp.ticket('b360-b-gone', '02', 'c22', interval '20 minutes');

create temp table settled as
  select pg_temp.system(format(
    'select messaging.settle_push_tickets(%L, %L::text[], %L::text[])', pg_temp.id('b01'),
    array['b360-a-ok', 'b360-b-done'], array['b360-a-gone', 'b360-b-gone'])) as answer;

select ok(
  pg_temp.yes($$select not exists (select 1 from messaging.push_tickets where id = 'b360-a-ok')$$)
  and (select answer ? 'forgotten' from settled),
  'Given an ok receipt, when the item ends, then that ticket is gone'
);

select is(
  jsonb_build_object(
    'forgotten', (select answer -> 'forgotten' from settled),
    'watch_token', (select count(*) from messaging.push_tokens where id = pg_temp.id('c13')),
    'watch_tickets', pg_temp.yes($$select not exists (select 1 from messaging.push_tickets
                                    where id in ('b360-a-gone', 'b360-a-gone-2'))$$),
    'other_tokens', (select count(*) from messaging.push_tokens
                      where id in (pg_temp.id('c11'), pg_temp.id('c12'), pg_temp.id('c14')))),
  '{"forgotten": 1, "watch_token": 0, "watch_tickets": true, "other_tokens": 3}'::jsonb,
  'Given a `DeviceNotRegistered` receipt, when the item ends, then the token of that ticket is forgotten (its other tickets go with it) and the person''s other tokens stay'
);

select ok(
  pg_temp.yes($$select exists (select 1 from messaging.push_tickets where id = 'b360-a-wait')$$)
  and pg_temp.system(format('select to_jsonb(messaging.due_push_tickets(%L, 1000))',
                            pg_temp.id('b01'))) ? 'b360-a-wait',
  'Given a due ticket with no receipt yet, when the item ends, then the ticket stays and is read again next time'
);

select is(
  jsonb_build_object(
    'expired', (select answer -> 'expired' from settled),
    'gone', pg_temp.yes($$select not exists (select 1 from messaging.push_tickets
                           where id = 'b360-a-expired')$$),
    'token', (select count(*) from messaging.push_tokens where id = pg_temp.id('c14'))),
  '{"expired": 1, "gone": true, "token": 1}'::jsonb,
  'Given a ticket sent 24 hours ago or more, when the item ends, then it is gone and counted as expired'
);

-- G (b07, Gus): only a ticket past 24 hours. The plan picks G; the item settles with nothing due.
insert into auth.users (id) values (pg_temp.id('a08'));
insert into identity.users (id, name) values (pg_temp.id('a08'), 'Gus');
insert into identity.businesses (id, name, time_zone)
  values (pg_temp.id('b07'), 'G Keys', 'America/New_York');
insert into messaging.push_tokens (id, user_id, token)
  values (pg_temp.id('c81'), pg_temp.id('a08'), pg_temp.token('gus-phone'));
select pg_temp.ticket('b360-g-old', '07', 'c81', interval '25 hours');
insert into plan_runs values ('third', pg_temp.plan());
create temp table settled_g as
  select pg_temp.system(format('select to_jsonb(messaging.due_push_tickets(%L, 1000))',
                               pg_temp.id('b07'))) as due,
         pg_temp.system(format(
           'select messaging.settle_push_tickets(%L, ''{}''::text[], ''{}''::text[])',
           pg_temp.id('b07'))) as answer;
update platform.queue set state = 'done', done_at = now()
 where business_id = pg_temp.id('b07') and kind = 'messaging.read_push_receipts';
insert into plan_runs values ('fourth', pg_temp.plan());

select is(
  jsonb_build_object(
    'due', (select due from settled_g),
    'expired', (select answer -> 'expired' from settled_g),
    'tickets', pg_temp.tickets('07'),
    'items', pg_temp.read_items('07')),
  '{"due": [], "expired": 1, "tickets": [], "items": [["done", {}, null]]}'::jsonb,
  'Given a business whose only tickets were sent 24 hours ago or more, when the read item runs, then they are gone and counted as expired, no request goes to Expo, and the next plan adds no item'
);

-- Permissions ------------------------------------------------------------------------------------

select ok(
  to_regclass('messaging.push_tickets') is not null
  and not exists (
    select 1
      from (values ('anon'), ('authenticated'), ('jovi_api')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
     where has_table_privilege(r.who, 'messaging.push_tickets', p.action)
  )
  and (select c.relrowsecurity from pg_class c where c.oid = to_regclass('messaging.push_tickets'))
  and not exists (select 1 from pg_policies
                   where schemaname = 'messaging' and tablename = 'push_tickets')
  and pg_temp.state_as('jovi_api', null, 'select * from messaging.push_tickets') = '42501'
  and pg_temp.state_as('authenticated', pg_temp.id('a01'),
        'select * from messaging.push_tickets') = '42501'
  and pg_temp.state_as('authenticated', pg_temp.id('a01'),
        'delete from messaging.push_tickets') = '42501',
  'Given the `jovi_api` role or a signed-in person, when they read or write `messaging.push_tickets` directly, then it is refused (RLS on, no policy, no grant)'
);

select is(
  array[
    pg_temp.state_as('authenticated', pg_temp.id('a01'), format(
      'select messaging.keep_push_tickets(%L, ''[]''::jsonb)', pg_temp.id('e01'))),
    pg_temp.state_as('authenticated', pg_temp.id('a01'), format(
      'select messaging.due_push_tickets(%L, 1000)', pg_temp.id('b01'))),
    pg_temp.state_as('authenticated', pg_temp.id('a01'), format(
      'select messaging.settle_push_tickets(%L, ''{}''::text[], ''{}''::text[])', pg_temp.id('b01'))),
    pg_temp.state_as('authenticated', pg_temp.id('a01'),
      'select messaging.plan_push_receipt_reads()'),
    (to_regprocedure('messaging.plan_push_receipt_reads()') is not null
     and not has_function_privilege('jovi_api',
           to_regprocedure('messaging.plan_push_receipt_reads()'), 'EXECUTE'))::text],
  array['42501', '42501', '42501', '42501', 'true'],
  'Given a signed-in person, when they call `keep_push_tickets`, `due_push_tickets`, `settle_push_tickets` or `plan_push_receipt_reads`, then it is refused'
);

create temp table before_claims as select pg_temp.tickets('02') as b, pg_temp.tickets('01') as a;
select is(
  array[
    pg_temp.state_as('jovi_api', pg_temp.id('a02'), format(
      'select messaging.keep_push_tickets(%L, %L::jsonb)', pg_temp.id('e02'),
      jsonb_build_array(jsonb_build_object('id', 'b360-claims', 'token', pg_temp.token('ben-phone'))))),
    pg_temp.state_as('jovi_api', pg_temp.id('a02'), format(
      'select messaging.due_push_tickets(%L, 1000)', pg_temp.id('b02'))),
    pg_temp.state_as('jovi_api', pg_temp.id('a01'), format(
      'select messaging.settle_push_tickets(%L, %L::text[], ''{}''::text[])', pg_temp.id('b01'),
      array['b360-a-wait'])),
    ((select b from before_claims) = pg_temp.tickets('02')
     and (select a from before_claims) = pg_temp.tickets('01'))::text],
  array['42501', '42501', '42501', 'true'],
  'Given `jovi_api` with a caller''s claims, when it calls `keep_push_tickets`, `due_push_tickets` or `settle_push_tickets`, then it is refused and nothing changes'
);

select is(
  jsonb_build_object(
    'settled', (select answer ? 'forgotten' from settled),
    'b_tickets', pg_temp.tickets('02'),
    'b_tokens', (select count(*) from messaging.push_tokens
                  where id in (pg_temp.id('c21'), pg_temp.id('c22')))),
  jsonb_build_object(
    'settled', true,
    'b_tickets', jsonb_build_array(
      jsonb_build_array('b360-b-done', pg_temp.id('c21')),
      jsonb_build_array('b360-b-gone', pg_temp.id('c22')),
      jsonb_build_array('b360-ben-1', pg_temp.id('c21'))),
    'b_tokens', 2),
  'Given business A''s read item, when it settles ticket ids of business B (done or gone), then B''s tickets and tokens do not change'
);

-- The real delete (B323) of Dee, who has no business; her ticket is in A.
select pg_temp.ticket('b360-dee', '01', 'c71', interval '5 minutes');
create temp table dee_before as
  select pg_temp.yes($$select exists (select 1 from messaging.push_tickets where id = 'b360-dee')$$)
    as kept;
select count(pg_temp.state_as('jovi_api', pg_temp.id('a07'), 'select identity.delete_my_account(true)'));
select ok(
  (select kept from dee_before)
  and pg_temp.yes($$
    select (select deleted_at is not null from identity.users where id = pg_temp.id('a07'))
       and not exists (select 1 from messaging.push_tickets where id = 'b360-dee')
       and exists (select 1 from messaging.push_tickets where id = 'b360-a-wait')
  $$),
  'Given a person deleted their account, when the delete commits, then their tickets are gone with their tokens'
);

select ok(
  pg_temp.yes($$
    select c.confdeltype = 'c'
      from pg_constraint c
     where c.conrelid = 'messaging.push_tickets'::regclass and c.contype = 'f'
       and c.confrelid = 'messaging.push_tokens'::regclass
  $$)
  and pg_temp.yes($$
    select c.confdeltype = 'r'
      from pg_constraint c
     where c.conrelid = 'messaging.push_tickets'::regclass and c.contype = 'f'
       and c.confrelid = 'identity.businesses'::regclass
  $$),
  'Given messaging.push_tickets, when its foreign keys are read, then a token takes its tickets (on delete cascade) and the business is on delete restrict'
);

select * from finish();
rollback;
