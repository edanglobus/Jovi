-- B06 acceptance: Audit log. Spec: agent-os/specs/2026-12-12-2315-audit-log
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- Table and trigger

select columns_are(
  'audit', 'log',
  array['id', 'business_id', 'actor_user_id', 'action', 'table_name', 'row_id', 'changed_columns',
        'before', 'after', 'device', 'occurred_at'],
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
      -- B122: a "board changed" signal row per business, bumped by the audited jobs.jobs write.
      and (n.nspname, c.relname) <> ('jobs', 'board_changes')
      -- B177: the month summary is derived from audited job rows (counts and cents, no person).
      and (n.nspname, c.relname) <> ('analytics', 'monthly_stats')
      -- B677: usage counts are counters; an audit row per paid call would only be noise.
      and (n.nspname, c.relname) not in (('billing', 'usage'), ('billing', 'usage_keys'))
      -- B679: the history of the switches is a log itself, append-only for every role.
      and (n.nspname, c.relname) <> ('billing', 'admin_changes')
      -- B76: the event outbox is a signal-like table (ids only); every claim would write an audit row.
      and (n.nspname, c.relname) <> ('platform', 'outbox')
      -- B172: the work queue is signal-like too (ids only); every claim would write an audit row.
      and (n.nspname, c.relname) <> ('platform', 'queue')
      -- B209: the offer distance count is signal-like (ids and a count); each measure would write an audit row.
      and (n.nspname, c.relname) <> ('dispatch', 'offer_measures')
      -- B230: the list of erased customers is signal-like (ids and a time, append-only); no audit trigger.
      and (n.nspname, c.relname) <> ('platform', 'erased_customers')
      -- B232: the list of erased members is signal-like too (ids and a time, append-only); no audit trigger.
      and (n.nspname, c.relname) <> ('identity', 'erased_members')
      -- B360: kept Expo push tickets are signal-like (ids and a time, gone within 24 hours); no audit trigger.
      and (n.nspname, c.relname) <> ('messaging', 'push_tickets')
      -- B357: the list of deleted accounts is signal-like too (ids and a time, append-only; no
      -- business_id, so this line only names it); no audit trigger.
      and (n.nspname, c.relname) <> ('identity', 'deleted_accounts')
      -- B386: the list of closed businesses is signal-like too (an id and a time, append-only).
      and (n.nspname, c.relname) <> ('identity', 'closed_businesses')
      and not exists (select 1 from pg_trigger t
                       where t.tgrelid = c.oid and not t.tgisinternal
                         and t.tgfoid in ('audit.capture_change()'::regprocedure, 'identity.audit_user_change()'::regprocedure))),
  '{}'::text[],
  'Given any table with a business_id column, when its triggers are checked, then it has the audit trigger'
);

-- The trigger stores the row's id as a uuid, so an audited table without one would refuse writes.
select is(
  (select coalesce(array_agg(format('%s.%s', n.nspname, c.relname) order by 1), '{}')
     from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
    where t.tgfoid in ('audit.capture_change()'::regprocedure, 'identity.audit_user_change()'::regprocedure)
      and not exists (select 1 from pg_attribute a
                       where a.attrelid = c.oid and a.attname = 'id' and not a.attisdropped
                         and a.atttypid = 'uuid'::regtype)),
  '{}'::text[],
  'Given any table with the audit trigger, when its columns are checked, then it has a uuid id'
);

-- ADR 0011: a new column must be sorted into personal or not personal before it ships.
select is(
  (select coalesce(array_agg(format('%s.%s.%s', n.nspname, c.relname, a.attname) order by 1), '{}')
     from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
     join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where t.tgfoid in ('audit.capture_change()'::regprocedure, 'identity.audit_user_change()'::regprocedure)
      and not exists (select 1 from audit.columns ac
                       where ac.table_name = format('%s.%s', n.nspname, c.relname)
                         and ac.column_name = a.attname)),
  '{}'::text[],
  'Given any table with the audit trigger, when its columns are checked, then each one is listed as personal or not personal'
);

select is(
  (select coalesce(array_agg(x order by x), '{}') from (
     (select ac.table_name || '.' || ac.column_name from audit.columns ac
      except
      select format('%s.%s.%s', n.nspname, c.relname, a.attname)
        from pg_attribute a join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
       where a.attnum > 0 and not a.attisdropped)
     union
     (select format('%s.%s.%s', n.nspname, c.relname, a.attname)
        from pg_attribute a join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
       where a.attnum > 0 and not a.attisdropped and c.relkind in ('r', 'p')
         and format('%s.%s', n.nspname, c.relname) in (select table_name from audit.columns)
      except
      select ac.table_name || '.' || ac.column_name from audit.columns ac)) d(x)),
  '{}'::text[],
  'Given any table listed in audit.columns, when its columns are checked, then the list and the table have the same columns'
);

-- Fixtures, written as the database owner with no token.
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-0000000000a0', '+15550000010', now());
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', '+15550000099', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech');
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ae', 35);

select results_eq(
  $$select business_id, before is null
      from audit.log where table_name = 'identity.businesses' and action = 'identity.businesses.insert'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, true)$$,
  'Given a business row, when it is inserted, then the log holds a row for that business with no before row'
);

-- Personal data (ADR 0011)

select results_eq(
  $$select after ->> 'name', after ->> 'phone', after ->> 'time_zone'
      from audit.log where action = 'identity.businesses.insert'$$,
  $$values ('changed', 'changed', 'America/New_York')$$,
  'Given a column listed as personal, when its row is inserted, then the after row has "changed" for it and the real value for a column that is not personal'
);

update identity.businesses set phone = '+15550000098' where id = '00000000-0000-0000-0000-00000000000a';
select results_eq(
  $$select 'phone' = any(changed_columns), before ->> 'phone', after ->> 'phone',
           position('5550000098' in after::text) + position('5550000099' in coalesce(before::text, ''))
      from audit.log where action = 'identity.businesses.update'$$,
  $$values (true, 'changed', 'changed', 0)$$,
  'Given a business phone, when it is updated, then the log keeps the column name and "changed" before and after, never the number'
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

update identity.memberships set tech_percent = 40 where id = '00000000-0000-0000-0000-0000000000f1';
select is((select count(*)::int from audit.log where action = 'identity.memberships.update'), 1,
  'Given an update that changes no value, when it runs, then the log gets no row');

delete from identity.memberships where id = '00000000-0000-0000-0000-0000000000f1';
select results_eq(
  $$select changed_columns, (select array_agg(k order by k) from jsonb_object_keys(before) k),
           (select array_agg(k order by k) from jsonb_object_keys(after) k)
      from audit.log where action = 'identity.memberships.update'$$,
  -- updated_at keeps its value: now() is fixed inside the test's one transaction.
  $$values (array['tech_percent'], array['tech_percent'], array['tech_percent'])$$,
  'Given an update, when the log row is written, then it lists the changed columns and keeps only those in before and after'
);

select results_eq(
  $$select before ->> 'id', after is null from audit.log where action = 'identity.memberships.delete'$$,
  $$values ('00000000-0000-0000-0000-0000000000f1', true)$$,
  'Given a row, when it is deleted, then the log holds its before row and no after row'
);

insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000af', '00000000-0000-0000-0000-00000000000a', 'helper', 'Helper');
delete from identity.roles where id = '00000000-0000-0000-0000-0000000000af';
select results_eq(
  $$select before ->> 'name', before ->> 'key' from audit.log where action = 'identity.roles.delete'$$,
  $$values ('Helper', 'helper')$$,
  'Given a row, when it is deleted, then the before row keeps the values of columns that are not personal'
);

-- An unlisted column is written as "changed" (safe default), even before the list test fails.
alter table identity.roles add column note text;
insert into identity.roles (id, business_id, key, name, note) values
  ('00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-00000000000a', 'other', 'Other', 'Call Bob');
select is(
  (select after ->> 'note' from audit.log where action = 'identity.roles.insert'
      and row_id = '00000000-0000-0000-0000-0000000000b0'),
  'changed',
  'Given a column that is not listed, when its row is written, then the log has "changed" for it'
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
      'export.run', 'identity.businesses', '00000000-0000-0000-0000-00000000000a',
      null, '{"time_zone": "America/Chicago"}', 'iPhone 15')$$,
  'Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row (call)'
);
reset role;
select results_eq(
  $$select business_id, actor_user_id, table_name, row_id, before, after, device
      from audit.log where action = 'export.run'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000a0'::uuid,
            'identity.businesses', '00000000-0000-0000-0000-00000000000a'::uuid, null::jsonb,
            '{"time_zone": "America/Chicago"}'::jsonb, 'iPhone 15')$$,
  'Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row'
);

set local role service_role;
select audit.record('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0',
  'identity.users.update', 'identity.users', '00000000-0000-0000-0000-0000000000a0',
  '{"name": "Olive", "nickname": "Liv"}', '{"name": "Ola", "nickname": "Ola"}', null);
reset role;
select results_eq(
  $$select before, after, changed_columns, position('Olive' in before::text) + position('Ola' in after::text)
      from audit.log where action = 'identity.users.update'$$,
  $$values ('{"name": "changed", "nickname": "changed"}'::jsonb, '{"name": "changed", "nickname": "changed"}'::jsonb,
            array['name', 'nickname'], 0)$$,
  'Given record() with a personal or unknown key, when it runs, then that key is written as "changed", never the value, and the keys are its changed columns'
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
  'Given a log row, when anyone updates or deletes it, then the database refuses, even the table owner (a grant given by mistake, update)');
select throws_ok($$delete from audit.log$$, 'P0001', null,
  'Given a log row, when anyone updates or deletes it, then the database refuses, even the table owner (a grant given by mistake, delete)');
reset role;

select is((select count(*)::int from audit.log where action = 'identity.memberships.update'), 1,
  'Given a log row, when anyone updates or deletes it, then the database refuses, even the table owner (rows kept)');

select * from finish();
rollback;
