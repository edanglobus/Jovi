-- B06 acceptance: Audit log. Spec: agent-os/specs/2026-12-12-2315-audit-log
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Table and trigger

select columns_are(
  'audit', 'log',
  array['id', 'business_id', 'actor_user_id', 'action', 'table_name', 'row_id', 'before', 'after',
        'device', 'occurred_at'],
  'Given the audit schema, when it is listed, then it has the table log with business, who, action, table, row, before, after, device and time'
);

select is(
  (select coalesce(array_agg(format('%s.%s', n.nspname, c.relname) order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and n.nspname not in ('pg_catalog', 'information_schema', 'audit')
      and (exists (select 1 from pg_attribute a
                    where a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped)
           or (n.nspname, c.relname) = ('identity', 'businesses'))
      and not exists (select 1 from pg_trigger t
                       where t.tgrelid = c.oid and not t.tgisinternal
                         and t.tgfoid = 'audit.capture_change()'::regprocedure)),
  '{}'::text[],
  'Given any table with a business_id column, when its triggers are checked, then it has the audit trigger'
);

-- The trigger stores the row's id as a uuid, so an audited table without one would refuse writes.
select is(
  (select coalesce(array_agg(format('%s.%s', n.nspname, c.relname) order by 1), '{}')
     from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
    where t.tgfoid = 'audit.capture_change()'::regprocedure
      and not exists (select 1 from pg_attribute a
                       where a.attrelid = c.oid and a.attname = 'id' and not a.attisdropped
                         and a.atttypid = 'uuid'::regtype)),
  '{}'::text[],
  'Given any table with the audit trigger, when its columns are checked, then it has a uuid id'
);

-- Fixtures, written as the database owner with no token.
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000a0', '+15550000010');
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech');
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ae', 35);

select results_eq(
  $$select business_id, before is null, after ->> 'name'
      from audit.log where table_name = 'identity.businesses' and action = 'identity.businesses.insert'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, true, 'A Locks')$$,
  'Given a business row, when it is inserted, then the log holds a row for that business with no before row'
);

select is(
  (select actor_user_id from audit.log where table_name = 'identity.memberships' and action = 'identity.memberships.insert'),
  null,
  'Given no signed-in user, when a row changes, then the log row has no user'
);

-- The API sets the caller's token on its DB session before it writes.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a0","business_id":"00000000-0000-0000-0000-00000000000a"}',
  true);
update identity.memberships set tech_percent = 40 where id = '00000000-0000-0000-0000-0000000000f1';

select results_eq(
  $$select business_id, actor_user_id, row_id, (before ->> 'tech_percent')::int, (after ->> 'tech_percent')::int
      from audit.log where action = 'identity.memberships.update'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000a0'::uuid,
            '00000000-0000-0000-0000-0000000000f1'::uuid, 35, 40)$$,
  'Given a token for a user, when a membership is updated, then the log holds a row with the business, the user, the action, the before row and the after row'
);

delete from identity.memberships where id = '00000000-0000-0000-0000-0000000000f1';
select results_eq(
  $$select before ->> 'id', after is null from audit.log where action = 'identity.memberships.delete'$$,
  $$values ('00000000-0000-0000-0000-0000000000f1', true)$$,
  'Given a row, when it is deleted, then the log holds its before row and no after row'
);

-- Append-only

select throws_ok($$update audit.log set action = 'x.y'$$, 'P0001', null,
  'Given a log row, when anyone updates it, then the database refuses, even the table owner');
select throws_ok($$delete from audit.log$$, 'P0001', null,
  'Given a log row, when anyone deletes it, then the database refuses, even the table owner');
select throws_ok($$truncate audit.log$$, 'P0001', null,
  'Given the log, when anyone truncates it, then the database refuses');

set local role service_role;
select throws_ok($$update audit.log set action = 'x.y'$$, '42501', null,
  'Given the service role, when it updates or deletes a log row, then it is denied (update)');
select throws_ok($$delete from audit.log$$, '42501', null,
  'Given the service role, when it updates or deletes a log row, then it is denied (delete)');

-- record()

select lives_ok(
  $$select audit.record('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0',
      'export.run', 'jobs.jobs', '00000000-0000-0000-0000-0000000000c1',
      null, '{"rows": 12}', 'iPhone 15')$$,
  'Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row (call)'
);
reset role;
select results_eq(
  $$select business_id, actor_user_id, table_name, row_id, before, after, device
      from audit.log where action = 'export.run'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000a0'::uuid,
            'jobs.jobs', '00000000-0000-0000-0000-0000000000c1'::uuid, null::jsonb, '{"rows": 12}'::jsonb,
            'iPhone 15')$$,
  'Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row'
);

select throws_ok(
  $$select audit.record('00000000-0000-0000-0000-00000000000a', null, 'Export Run', 'jobs.jobs',
      '00000000-0000-0000-0000-0000000000c1', null, null, null)$$,
  '23514', null,
  'Given an action that is not lower case dotted words, when record() runs, then the database rejects it (spaces)');
select throws_ok(
  $$select audit.record('00000000-0000-0000-0000-00000000000a', null, 'export', 'jobs.jobs',
      '00000000-0000-0000-0000-0000000000c1', null, null, null)$$,
  '23514', null,
  'Given an action that is not lower case dotted words, when record() runs, then the database rejects it (one word)');

-- Permissions

set local role authenticated;
select throws_ok('select * from audit.log', '42501', null,
  'Given a signed-in user of business A, when they read the log, then they are denied');
select throws_ok(
  $$select audit.record('00000000-0000-0000-0000-00000000000a', null, 'export.run', 'jobs.jobs',
      '00000000-0000-0000-0000-0000000000c1', null, null, null)$$,
  '42501', null,
  'Given a signed-in user, when they call record(), then they are denied');
select throws_ok($$insert into audit.log (business_id, action, table_name, row_id) values
    ('00000000-0000-0000-0000-00000000000a', 'x.y', 'jobs.jobs', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null,
  'Given a signed-in user, when they insert into the log directly, then they are denied');
reset role;

set local role anon;
select throws_ok('select * from audit.log', '42501', null,
  'Given the anon role, when it reads the log, then it is denied');
select throws_ok(
  $$select audit.record('00000000-0000-0000-0000-00000000000a', null, 'export.run', 'jobs.jobs',
      '00000000-0000-0000-0000-0000000000c1', null, null, null)$$,
  '42501', null,
  'Given the anon role, when it calls record(), then it is denied');
reset role;

-- The trigger refuses even when grants are given by mistake.
grant update, delete on audit.log to service_role;
set local role service_role;
select throws_ok($$update audit.log set action = 'x.y'$$, 'P0001', null,
  'Given a log row, when anyone updates it, then the database refuses, (a grant given by mistake)');
select throws_ok($$delete from audit.log$$, 'P0001', null,
  'Given a log row, when anyone deletes it, then the database refuses, (a grant given by mistake)');
reset role;

select is((select count(*)::int from audit.log where action = 'identity.memberships.update'), 1,
  'Given a log row, when anyone updates or deletes it, then the database refuses, even the table owner (rows kept)');

select * from finish();
rollback;
