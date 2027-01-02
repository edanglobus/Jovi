-- B319 acceptance: the receipt send is saved (messaging.receipt_sends, mark_receipt_sent,
-- receipt_sent_at) and jobs.job_money answers receipt_sent_at for Past job's Timeline card.
-- Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark
-- The JobDone listener marks the send as jovi_api with no caller (asSystem); the owner reads
-- jobs.job_money as jovi_api with their token claims. Every statement that touches a new object
-- goes through pg_temp.answer or pg_temp.run, so a missing one fails its test, not the file.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000003190' || s)::uuid
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- Runs a statement: 'ok', or the SQLSTATE it fails with.
create function pg_temp.run(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Fixtures, as the database owner. Olive owns Bright Home; Dani is its tech at 35%. Bob owns
-- Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550031900', now()),
  (pg_temp.id('a1'), '+15550031901', now()),
  (pg_temp.id('b0'), '+15550031910', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550031900', 'Olive'),
  (pg_temp.id('a1'), '+15550031901', 'Dani'),
  (pg_temp.id('b0'), '+15550031910', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Bright Home', 'America/Chicago', 35),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 35),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e3'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551319555', 'Carla', '1 Main St', 3),
  (pg_temp.id('f3'), pg_temp.id('0b'), '+15553319777', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
         pg_temp.id('a0')
    from unnest(array['c1', 'c2', 'c5']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c0'), pg_temp.id('0b'), pg_temp.id('f3'), pg_temp.id('e3'), '9 Elm St', pg_temp.id('b0'));

grant usage on schema extensions to jovi_api;

create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

create function pg_temp.walk(n text, tech uuid) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.id(n);
  foreach s in array array['accepted', 'on_the_way', 'arrived'] loop
    update jobs.jobs set status = s where id = pg_temp.id(n);
  end loop;
end
$$;

-- jobs.job_money as Olive (the owner of Bright Home).
create function pg_temp.money(business text, n text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform pg_temp.as_api(pg_temp.id('a0'));
  result := pg_temp.answer(format('select jobs.job_money(%L, %L)', pg_temp.id(business), pg_temp.id(n)));
  perform pg_temp.as_owner();
  return result;
end
$$;

-- messaging.mark_receipt_sent as the API with no caller (the JobDone listener).
create function pg_temp.mark(business text, n text) returns text language plpgsql as $$
declare
  result text;
begin
  perform pg_temp.as_api(null);
  result := pg_temp.run(format('select messaging.mark_receipt_sent(%L, %L)', pg_temp.id(business), pg_temp.id(n)));
  perform pg_temp.as_owner();
  return result;
end
$$;

-- The job's receipt_sends rows (as the database owner).
create function pg_temp.sends(n text) returns jsonb language sql as $$
  select pg_temp.answer(format(
    $q$select coalesce(jsonb_agg(jsonb_build_object('business', s.business_id, 'job', s.job_id,
                                                    'sent_at', s.sent_at) order by s.sent_at), '[]'::jsonb)
         from messaging.receipt_sends s where s.job_id = %L$q$, pg_temp.id(n)))
$$;

-- messaging.receipt_sent_at as the database owner (only jobs.job_money calls it).
create function pg_temp.sent_at(business text, n text) returns jsonb language sql as $$
  select pg_temp.answer(format('select to_jsonb(messaging.receipt_sent_at(%L, %L))',
                               pg_temp.id(business), pg_temp.id(n)))
$$;

-- c1, c2, c5 done in Bright Home ($150 cash to Dani, $25 parts of hers, 35%); Bob's c0 done.
select pg_temp.walk(n, pg_temp.id('a1')) from unnest(array['c1', 'c2', 'c5']) n;
select pg_temp.walk('c0', pg_temp.id('b0'));
select pg_temp.as_api(pg_temp.id('a0'));
select jobs.close_job(pg_temp.id('0a'), pg_temp.id(n), 'done', jsonb_build_object(
  'amount_cents', 15000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[{"name": "Pins", "quantity": 1, "cost_cents": 2500, "paid_by": "tech"}]'::jsonb,
  'tech_share_cents', 6875, 'business_share_cents', 8125, 'balance_change_cents', -8125), null)
  from unnest(array['c1', 'c2', 'c5']) n;
select pg_temp.as_api(pg_temp.id('b0'));
select jobs.close_job(pg_temp.id('0b'), pg_temp.id('c0'), 'done', jsonb_build_object(
  'amount_cents', 8000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 2800, 'business_share_cents', 5200,
  'balance_change_cents', -5200), null);
select pg_temp.as_owner();

-- Messaging: the receipt send is saved

select is(
  jsonb_build_object('mark', pg_temp.mark('0a', 'c1'), 'sends', pg_temp.sends('c1'),
                     'sent_at', pg_temp.sent_at('0a', 'c1')),
  jsonb_build_object('mark', 'ok',
                     'sends', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'), 'job', pg_temp.id('c1'), 'sent_at', now())),
                     'sent_at', to_jsonb(now())),
  'Given a done job whose customer gave an email, when the JobDone listener sends the receipt, then the job is marked receipt sent after the send'
);

-- c2 was marked at 03:31:05 UTC on Dec 18 by an earlier send of the same JobDone. The prefix
-- keeps the printed 'ok' from reading as a TAP test line.
select 'fixture: ' || pg_temp.run(format(
  $q$insert into messaging.receipt_sends (id, business_id, job_id, sent_at)
     values (%L, %L, %L, '2026-12-18 03:31:05+00')$q$,
  pg_temp.id('d2'), pg_temp.id('0a'), pg_temp.id('c2')));
select is(
  jsonb_build_object('mark', pg_temp.mark('0a', 'c2'), 'sends', pg_temp.sends('c2')),
  jsonb_build_object('mark', 'ok',
                     'sends', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'), 'job', pg_temp.id('c2'),
                       'sent_at', '2026-12-18 03:31:05+00'::timestamptz))),
  'Given the same JobDone twice, when the listener sends both times, then one mark is saved, with the first time'
);

select is(
  jsonb_build_object('own', pg_temp.sent_at('0a', 'c1'), 'other', pg_temp.sent_at('0b', 'c1'),
                     'bob_job', pg_temp.sent_at('0b', 'c0')),
  jsonb_build_object('own', to_jsonb(now()), 'other', 'null'::jsonb, 'bob_job', 'null'::jsonb),
  'Given a mark for a job of business A, when business B''s job with the same id is read, then it has no mark'
);

-- API: getJobMoney (jobs.job_money)

select is(
  jsonb_build_object(
    'sent_at', (pg_temp.money('0a', 'c1') -> 'money' ->> 'receipt_sent_at')::timestamptz,
    'rest', (pg_temp.money('0a', 'c1') -> 'money') - 'receipt_sent_at'),
  jsonb_build_object(
    'sent_at', now(),
    'rest', jsonb_build_object(
      'amount_cents', 15000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
      'tech_name', 'Dani', 'business_name', 'Bright Home',
      'tech_share_cents', 6875, 'business_share_cents', 8125,
      'parts_by_tech_cents', 2500, 'parts_by_business_cents', 0,
    'customer_lines', null, 'parts', '[{"name": "Pins", "quantity": 1, "cost_cents": 2500, "paid_by": "tech", "customer_cents": null}]'::jsonb,
      'tax_basis_points', null, 'tax_cents', 0)),
  'Given a done job whose receipt email was sent, when the owner asks for its money, then receipt_sent_at is the time it was sent'
);

select is(
  pg_temp.money('0a', 'c5'),
  jsonb_build_object('outcome', 'found', 'money', jsonb_build_object(
    'amount_cents', 15000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
    'tech_name', 'Dani', 'business_name', 'Bright Home',
    'tech_share_cents', 6875, 'business_share_cents', 8125,
    'parts_by_tech_cents', 2500, 'parts_by_business_cents', 0,
    'customer_lines', null, 'parts', '[{"name": "Pins", "quantity": 1, "cost_cents": 2500, "paid_by": "tech", "customer_cents": null}]'::jsonb,
    'receipt_sent_at', null, 'tax_basis_points', null, 'tax_cents', 0)),
  'Given a done job with no receipt sent, when the owner asks, then receipt_sent_at is null and the rest of the money is as before'
);

-- Permissions

select is(
  jsonb_build_object('mark', pg_temp.mark('0b', 'c0'), 'sends', case when jsonb_typeof(pg_temp.sends('c0')) = 'array'
                                              then jsonb_array_length(pg_temp.sends('c0')) end,
                     'in_own', pg_temp.money('0a', 'c0'), 'in_other', pg_temp.money('0b', 'c0')),
  jsonb_build_object('mark', 'ok', 'sends', 1,
                     'in_own', '{"outcome": "not_found"}'::jsonb,
                     'in_other', '{"outcome": "not_found"}'::jsonb),
  'Given an owner of business A, when they ask for the money of a business B job with a receipt sent, then not_found'
);

-- Reads a table as a role: the number of rows seen, or the SQLSTATE it is refused with.
create function pg_temp.read_as(r text, statement text) returns text language plpgsql as $$
declare
  seen bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a0'), 'business_id', pg_temp.id('0a'),
                      'permissions', (select json_agg(key) from identity.permissions),
                      'role', r)::text, true);
  execute format('set local role %I', r);
  execute statement into seen;
  reset role;
  return seen::text;
exception when others then
  reset role;
  return sqlstate;
end
$$;

select is(
  jsonb_build_object(
    'rls', (select c.relrowsecurity from pg_class c
             where c.oid = to_regclass('messaging.receipt_sends')),
    'business_id', (select a.attnotnull from pg_attribute a
                     where a.attrelid = to_regclass('messaging.receipt_sends')
                       and a.attname = 'business_id' and not a.attisdropped),
    'authenticated', pg_temp.read_as('authenticated', 'select count(*) from messaging.receipt_sends'),
    'anon', pg_temp.read_as('anon', 'select count(*) from messaging.receipt_sends'),
    'jovi_api', pg_temp.read_as('jovi_api', 'select count(*) from messaging.receipt_sends')),
  '{"rls": true, "business_id": true, "authenticated": "42501", "anon": "42501",
    "jovi_api": "42501"}'::jsonb,
  'Given the app''s roles (authenticated, anon), when they read messaging.receipt_sends, then they are refused (RLS on, no grant)'
);

select is(
  jsonb_build_object(
    'mark_receipt_sent', pg_temp.runners('messaging.mark_receipt_sent(uuid,uuid)'),
    'receipt_sent_at', pg_temp.runners('messaging.receipt_sent_at(uuid,uuid)'),
    'job_money', pg_temp.runners('jobs.job_money(uuid,uuid)')),
  '{"mark_receipt_sent": ["jovi_api"], "receipt_sent_at": [], "job_money": ["jovi_api"]}'::jsonb,
  'Given the app''s roles (authenticated, anon), when they run messaging.mark_receipt_sent or messaging.receipt_sent_at, then they are refused; only jovi_api marks a send and runs jobs.job_money'
);

select is(
  (select jsonb_object_agg(p.oid::regprocedure::text,
                           jsonb_build_object('definer', p.prosecdef, 'config', p.proconfig))
     from pg_proc p
    where p.oid in (to_regprocedure('messaging.mark_receipt_sent(uuid,uuid)'),
                    to_regprocedure('messaging.receipt_sent_at(uuid,uuid)'),
                    to_regprocedure('jobs.job_money(uuid,uuid)'))),
  '{"messaging.mark_receipt_sent(uuid,uuid)": {"definer": true, "config": ["search_path=\"\""]},
    "messaging.receipt_sent_at(uuid,uuid)": {"definer": true, "config": ["search_path=\"\""]},
    "jobs.job_money(uuid,uuid)": {"definer": true, "config": ["search_path=\"\""]}}'::jsonb,
  'Given the new functions, when they are read, then each is security definer with an empty search_path'
);

select is(
  jsonb_build_object(
    'columns', pg_temp.answer($$select to_jsonb(array_agg(column_name || ':' || personal
                                                          order by column_name))
                                  from audit.columns
                                 where table_name = 'messaging.receipt_sends'$$),
    'audit_trigger', exists (select 1 from pg_trigger t
                              where t.tgrelid = to_regclass('messaging.receipt_sends')
                                and t.tgname = 'audit')),
  '{"columns": ["asked_at:false", "business_id:false", "created_at:false", "failed_at:false", "id:false", "job_id:false",
                "sent_at:false", "waits_until:false"], "audit_trigger": true}'::jsonb,
  'Given messaging.receipt_sends, when the audit lists are read, then every column is listed (none personal) and the audit trigger is on'
);

select is(
  pg_temp.run(format(
    $q$insert into messaging.receipt_sends (id, business_id, job_id, sent_at)
       values (%L, %L, %L, now())$q$, pg_temp.id('d9'), pg_temp.id('0b'), pg_temp.id('c1'))),
  '23503',
  'Given a job of business A, when a mark names business B, then it is refused (the job must be of that business)'
);

select * from finish();
rollback;
