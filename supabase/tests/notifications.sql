-- B21 acceptance: notification center, category settings and job offer notifications.
-- Spec: agent-os/specs/2026-12-14-0900-notifications
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixtures, written as the database owner (same people as settlement.sql). Olive owns Key Pro;
-- Ann and Dan are its techs. Bob owns Bob Locks; Dan is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000043a0', '+15550004310', now()),
  ('00000000-0000-0000-0000-0000000043a1', '+15550004311', now()),
  ('00000000-0000-0000-0000-0000000043a3', '+15550004313', now()),
  ('00000000-0000-0000-0000-0000000043a4', '+15550004314', now()),
  ('00000000-0000-0000-0000-0000000043a5', '+15550004315', now()),
  ('00000000-0000-0000-0000-0000000043a6', '+15550004316', now()),
  ('00000000-0000-0000-0000-0000000043b0', '+15550004320', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000043a0', '+15550004310', 'Olive'),
  ('00000000-0000-0000-0000-0000000043a1', '+15550004311', 'Ann'),
  ('00000000-0000-0000-0000-0000000043a3', '+15550004313', 'Dan'),
  ('00000000-0000-0000-0000-0000000043a4', '+15550004314', 'Eve'),
  ('00000000-0000-0000-0000-0000000043a5', '+15550004315', 'Hal'),
  ('00000000-0000-0000-0000-0000000043b0', '+15550004320', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000430a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000430b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000043ad', '00000000-0000-0000-0000-00000000430a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000043ae', '00000000-0000-0000-0000-00000000430a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000043af', '00000000-0000-0000-0000-00000000430a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000043bd', '00000000-0000-0000-0000-00000000430b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000043be', '00000000-0000-0000-0000-00000000430b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000430a'::uuid, '00000000-0000-0000-0000-0000000043ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000430b', '00000000-0000-0000-0000-0000000043bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000430b', '00000000-0000-0000-0000-0000000043be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a0', '00000000-0000-0000-0000-0000000043ad', null),
  ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a1', '00000000-0000-0000-0000-0000000043ae', 30),
  ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a3', '00000000-0000-0000-0000-0000000043ae', null),
  ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a4', '00000000-0000-0000-0000-0000000043ae', null),
  ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a5', '00000000-0000-0000-0000-0000000043af', null),
  ('00000000-0000-0000-0000-00000000430b', '00000000-0000-0000-0000-0000000043b0', '00000000-0000-0000-0000-0000000043bd', null),
  ('00000000-0000-0000-0000-00000000430b', '00000000-0000-0000-0000-0000000043a3', '00000000-0000-0000-0000-0000000043be', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000043e1', '00000000-0000-0000-0000-00000000430a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000043e3', '00000000-0000-0000-0000-00000000430b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000043f1', '00000000-0000-0000-0000-00000000430a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000043f3', '00000000-0000-0000-0000-00000000430b', '+15553334444', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000043' || n)::uuid, '00000000-0000-0000-0000-00000000430a',
         '00000000-0000-0000-0000-0000000043f1', '00000000-0000-0000-0000-0000000043e1', '1 Main St',
         '00000000-0000-0000-0000-0000000043a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000043c0', '00000000-0000-0000-0000-00000000430b', '00000000-0000-0000-0000-0000000043f3',
   '00000000-0000-0000-0000-0000000043e3', '9 Elm St', '00000000-0000-0000-0000-0000000043b0');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;
create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000043' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000430a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000430b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000043a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000043a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000043a3'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000043b0'::uuid $$;
-- Reads as the database owner, for checks while running as someone else.
create function pg_temp.sent(person uuid, category text) returns bigint language sql security definer as $$
  select count(*) from messaging.notifications n where n.user_id = person and n.category = sent.category
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Sending: job offers

select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c1'), array[pg_temp.ann(), pg_temp.dan()]);
insert into answers values ('first', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c1')));
insert into answers values ('again', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c1')));
select pg_temp.as_owner();

select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 'first'),
        (select jsonb_array_length(answer -> 'notifications') from answers where name = 'again')::int,
        pg_temp.sent(pg_temp.ann(), 'job_offer')::int, pg_temp.sent(pg_temp.dan(), 'job_offer')::int],
  array[2, 0, 1, 1],
  'Given a tech with open offers on a job, when the offers are notified, then each offered tech gets one job_offer notification for that job, and notifying again adds none'
);

select is(
  (select array_agg(n ->> 'user_id' order by n ->> 'user_id') from answers, jsonb_array_elements(answer -> 'notifications') n
    where name = 'first' and n ->> 'job_id' = pg_temp.job('c1')::text and n ->> 'category' = 'job_offer'),
  array[pg_temp.ann()::text, pg_temp.dan()::text],
  'Given notified offers, when the answer is read, then each notification names its tech, the job and job_offer'
);

-- Ann turns every category off; an offer still reaches her.
insert into messaging.settings (business_id, user_id, category, enabled)
  select pg_temp.key_pro(), pg_temp.ann(), c, false
    from unnest(array['job_offer', 'job_reminder', 'job_changed', 'week_closed', 'job_taken',
                      'job_not_taken', 'job_closed', 'job_stuck', 'evening_summary']) c;
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c2'), array[pg_temp.ann()]);
select messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c2'));
select pg_temp.as_owner();

select is(
  pg_temp.sent(pg_temp.ann(), 'job_offer'), 2::bigint,
  'Given a tech who turned every category off, when they get an offer, then the job_offer notification is still written'
);

-- Settings: off stops it at once

select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('off', messaging.set_setting(pg_temp.key_pro(), 'job_closed', false));
select pg_temp.as_owner();
insert into answers values ('off_record', coalesce(to_jsonb((messaging.record(pg_temp.key_pro(), pg_temp.dan(), 'job_closed', pg_temp.job('c1'))).id), 'null'));
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('on', messaging.set_setting(pg_temp.key_pro(), 'job_closed', true));
select pg_temp.as_owner();
insert into answers values ('on_record', coalesce(to_jsonb((messaging.record(pg_temp.key_pro(), pg_temp.dan(), 'job_closed', pg_temp.job('c1'))).id), 'null'));

select is(
  array[(select answer from answers where name = 'off'), (select answer from answers where name = 'off_record'),
        (select answer from answers where name = 'on'), to_jsonb(pg_temp.sent(pg_temp.dan(), 'job_closed'))],
  array['{"outcome": "ok", "enabled": false}'::jsonb, 'null', '{"outcome": "ok", "enabled": true}', '1'],
  'Given a category turned off, when a notification of it is recorded, then nothing is written; turned on again, the next one is written'
);

select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('locked', messaging.set_setting(pg_temp.key_pro(), 'job_offer', false));
insert into answers values ('dan_settings', messaging.settings_of(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'locked'),
        (select answer from answers where name = 'dan_settings')],
  array['{"outcome": "locked"}'::jsonb,
        '{"outcome": "ok", "settings": [{"category": "job_closed", "enabled": true}]}'],
  'Given job_offer, when someone turns it off, then the answer is locked and nothing is saved'
);

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_bob_settings', messaging.settings_of(pg_temp.bob_locks()));
insert into answers values ('ann_bob_set', messaging.set_setting(pg_temp.bob_locks(), 'job_closed', false));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'ann_bob_settings'), (select answer from answers where name = 'ann_bob_set'),
        to_jsonb((select count(*) from messaging.settings where business_id = pg_temp.bob_locks()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}', '0'],
  'Given a business the caller is not in, when they read or change its settings, then the answer is not found'
);

select ok(
  pg_temp.fails_with($$select pg_temp.as_caller(pg_temp.ann()); select messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c1'))$$, '42501'),
  'Given a caller without job.assign, when they notify offers, then the database refuses'
);
select pg_temp.as_owner();

-- Center: list and read

select pg_temp.as_caller(pg_temp.bob());
select dispatch.send_offers(pg_temp.bob_locks(), pg_temp.job('c0'), array[pg_temp.dan()]);
select messaging.notify_offers(pg_temp.bob_locks(), pg_temp.job('c0'));
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('dan_all', messaging.notifications_page(null, null, null, 25));
insert into answers values ('dan_bob', messaging.notifications_page(pg_temp.bob_locks(), null, null, 25));
select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_all', messaging.notifications_page(null, null, null, 25));
insert into answers values ('ann_bob', messaging.notifications_page(pg_temp.bob_locks(), null, null, 25));
select pg_temp.as_owner();

select is(
  (select array_agg(n ->> 'category' || ' ' || (n ->> 'job_id') order by o)
     from answers, jsonb_array_elements(answer -> 'notifications') with ordinality x(n, o) where name = 'dan_all'),
  array['job_offer ' || pg_temp.job('c0'), 'job_closed ' || pg_temp.job('c1'), 'job_offer ' || pg_temp.job('c1')],
  'Given notifications in two businesses, when a user lists theirs, then they get only their own, newest first'
);

select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 'dan_bob'),
        (select jsonb_array_length(answer -> 'notifications') from answers where name = 'ann_all')],
  array[1, 2],
  'Given a business filter, when a user lists, then only that business''s come; another person sees only their own'
);

select is(
  (select answer from answers where name = 'ann_bob'), '{"outcome": "not_found"}'::jsonb,
  'Given a business filter the caller is not in, when they list, then the answer is not found'
);

-- Page two: after the newest one.
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('dan_page2', messaging.notifications_page(null,
  ((select answer -> 'notifications' -> 0 ->> 'created_at' from answers where name = 'dan_all'))::timestamptz,
  ((select answer -> 'notifications' -> 0 ->> 'id' from answers where name = 'dan_all'))::uuid, 1));
select pg_temp.as_owner();
select is(
  (select answer -> 'notifications' -> 0 ->> 'category' from answers where name = 'dan_page2'), 'job_closed',
  'Given a cursor, when the next page is asked, then it starts after the last row of the first'
);

create temp table dan_offer as
  select id from messaging.notifications where user_id = pg_temp.dan() and job_id = pg_temp.job('c1') and category = 'job_offer';
grant select on dan_offer to public;
select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_reads_dan', messaging.mark_read((select id from dan_offer)));
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from answers where name = 'ann_reads_dan'),
        (select (read_at is null)::text from messaging.notifications where id = (select id from dan_offer))],
  array['not_found', 'true'],
  'Given another person''s notification, when a user marks it read, then the answer is not found and it stays unread'
);
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('dan_reads', messaging.mark_read((select id from dan_offer)));
select pg_sleep(0.01);
insert into answers values ('dan_reads_again', messaging.mark_read((select id from dan_offer)));
select pg_temp.as_owner();

select is(
  array[(select answer -> 'notification' ->> 'read_at' is not null from answers where name = 'dan_reads')::text,
        ((select answer -> 'notification' ->> 'read_at' from answers where name = 'dan_reads')
          = (select answer -> 'notification' ->> 'read_at' from answers where name = 'dan_reads_again'))::text],
  array['true', 'true'],
  'Given their own notification, when a user marks it read, then it gets a read time that a second call keeps'
);

-- Direct reads, audit, grants

select pg_temp.as_user(pg_temp.ann());
select is(
  array[(select count(*) from messaging.notifications), (select count(*) from messaging.notifications where user_id <> pg_temp.ann()),
        (select count(*) from messaging.settings)],
  array[2::bigint, 0, 9],
  'Given signed-in users, when they read the tables directly, then they see only their own rows'
);
select ok(
  pg_temp.fails_with($$update messaging.notifications set read_at = now()$$, '42501')
  and pg_temp.fails_with($$insert into messaging.settings (business_id, user_id, category, enabled) values ('00000000-0000-0000-0000-00000000430a', '00000000-0000-0000-0000-0000000043a1', 'job_stuck', true)$$, '42501'),
  'Given signed-in users, when they write the tables directly, then the database refuses'
);
select pg_temp.as_owner();

select ok(
  (select count(*) from audit.log where table_name = 'messaging.notifications') > 0
  and (select count(*) from audit.log where table_name = 'messaging.settings') > 0,
  'Given a notification and a setting, when the audit log is read, then both are there'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['messaging.notify_offers(uuid,uuid)', 'messaging.notifications_page(uuid,timestamptz,uuid,integer)',
                       'messaging.mark_read(uuid)', 'messaging.settings_of(uuid)', 'messaging.set_setting(uuid,text,boolean)',
                       'messaging.record(uuid,uuid,text,uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f not like '%record%')),
  '{}'::text[],
  'Given the new functions, when their grants are checked, then only the API role runs the API''s ones and messaging.record is run by no role'
);

-- Membership ends: Dan is disabled in Key Pro.

select pg_temp.as_owner();
update identity.memberships set active = false
 where user_id = pg_temp.dan() and business_id = pg_temp.key_pro();
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('dan_disabled', messaging.notifications_page(null, null, null, 25));
insert into answers values ('dan_disabled_read', messaging.mark_read((select id from dan_offer)));
select pg_temp.as_owner();
select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 'dan_disabled')::text,
        (select answer ->> 'outcome' from answers where name = 'dan_disabled_read')],
  array['1', 'not_found'],
  'Given a disabled member, when they read their center, then the rows of that business are gone'
);

-- Dan still has an open offer on c3 from before he was disabled.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  values (pg_temp.key_pro(), pg_temp.job('c3'), pg_temp.dan(), pg_temp.olive());
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('disabled_offer', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c3')));
select pg_temp.as_owner();
select is(
  (select jsonb_array_length(answer -> 'notifications') from answers where name = 'disabled_offer'), 0,
  'Given a disabled tech with an open offer, when offers are notified, then they get none'
);

select ok(
  has_function_privilege('service_role', 'messaging.is_category(text)', 'EXECUTE'),
  'Given the category check, when a service job writes a notification, then it may run the check'
);

select * from finish();
rollback;
