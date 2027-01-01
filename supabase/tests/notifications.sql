-- B21 acceptance: notification center, category settings and job offer notifications.
-- Spec: agent-os/specs/2026-12-14-0900-notifications
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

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
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c1'), array[pg_temp.ann(), pg_temp.dan()], null);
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
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c2'), array[pg_temp.ann()], null);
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
select dispatch.send_offers(pg_temp.bob_locks(), pg_temp.job('c0'), array[pg_temp.dan()], null);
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

-- Titles (B141): job type name and business name on each row.
-- Spec: agent-os/specs/2026-12-14-2355-notification-titles
-- Eve is a tech in both businesses. Her jobs in Key Pro, by state:
-- d1 accepted, d2 on the way, d3 arrived, d4 open offer, d5 declined offer, d6 taken by Ann,
-- d7 done, d8 canceled, d9 deleted with an open offer, db accepted but its job type deleted;
-- da is Ann's own accepted job.
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.bob_locks(), '00000000-0000-0000-0000-0000000043a4', '00000000-0000-0000-0000-0000000043be', null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, created_by, deleted_at)
  select pg_temp.job(v.n), pg_temp.key_pro(), '00000000-0000-0000-0000-0000000043f1',
         '00000000-0000-0000-0000-0000000043e1', v.status,
         case v.who when 'eve' then '00000000-0000-0000-0000-0000000043a4'::uuid
                    when 'ann' then pg_temp.ann() end,
         '1 Main St', pg_temp.olive(), case when v.n = 'd9' then now() end
    from (values ('d1', 'accepted', 'eve'), ('d2', 'on_the_way', 'eve'), ('d3', 'arrived', 'eve'),
                 ('d4', 'offered', null), ('d5', 'offered', null), ('d6', 'accepted', 'ann'),
                 ('d7', 'done', 'eve'), ('d8', 'canceled', 'eve'), ('d9', 'offered', null),
                 ('da', 'accepted', 'ann')) v(n, status, who);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at) values
  ('00000000-0000-0000-0000-0000000043e9', pg_temp.key_pro(), 'old_safe', 'Old safe', 'safe', 30, now());
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, created_by)
  values (pg_temp.job('db'), pg_temp.key_pro(), '00000000-0000-0000-0000-0000000043f1',
          '00000000-0000-0000-0000-0000000043e9', 'accepted', '00000000-0000-0000-0000-0000000043a4',
          '1 Main St', pg_temp.olive());
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at)
  select pg_temp.key_pro(), pg_temp.job(v.n), '00000000-0000-0000-0000-0000000043a4', pg_temp.olive(),
         v.answer, case when v.answer is not null then now() end
    from (values ('d4', null), ('d5', 'declined'), ('d6', 'taken'), ('d9', null)) v(n, answer);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  values (pg_temp.bob_locks(), pg_temp.job('c0'), '00000000-0000-0000-0000-0000000043a4', pg_temp.bob());
insert into messaging.notifications (business_id, user_id, category, job_id)
  select pg_temp.key_pro(), '00000000-0000-0000-0000-0000000043a4',
         case when v.n in ('d4', 'd5', 'd6', 'd9') then 'job_offer' else 'job_changed' end, pg_temp.job(v.n)
    from unnest(array['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'db']) v(n);
insert into messaging.notifications (business_id, user_id, category, job_id) values
  (pg_temp.key_pro(), '00000000-0000-0000-0000-0000000043a4', 'week_closed', null),
  (pg_temp.key_pro(), '00000000-0000-0000-0000-0000000043a4', 'evening_summary', null),
  (pg_temp.bob_locks(), '00000000-0000-0000-0000-0000000043a4', 'job_offer', pg_temp.job('c0')),
  (pg_temp.key_pro(), pg_temp.olive(), 'job_closed', pg_temp.job('d1')),
  (pg_temp.key_pro(), pg_temp.ann(), 'job_changed', pg_temp.job('d1')),
  (pg_temp.key_pro(), pg_temp.ann(), 'job_changed', pg_temp.job('da'));

create function pg_temp.eve() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000043a4'::uuid $$;
-- The row of a saved answer for a job (suffix like 'd1') and category; no suffix = a row with no job.
create function pg_temp.row_of(answer_name text, job_suffix text, cat text) returns jsonb language sql as $$
  select n from answers, jsonb_array_elements(answer -> 'notifications') n
   where name = answer_name and n ->> 'category' = cat
     and n ->> 'job_id' is not distinct from (case when job_suffix is null then null else pg_temp.job(job_suffix)::text end)
$$;

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('t_olive', messaging.notifications_page(null, null, null, 25));
select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('t_eve', messaging.notifications_page(null, null, null, 25));
insert into answers values ('t_eve_a', messaging.notifications_page(pg_temp.key_pro(), null, null, 25));
select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('t_ann', messaging.notifications_page(null, null, null, 25));
select pg_temp.as_owner();

select is(
  array[pg_temp.row_of('t_olive', 'd1', 'job_closed') ->> 'business_name', pg_temp.row_of('t_olive', 'd1', 'job_closed') ->> 'job_title'],
  array['Key Pro', 'Car lockout'],
  'Given an owner with a notification about a job, when the page is read, then the row has the business name and the job''s type name'
);

select is(
  array[pg_temp.row_of('t_eve', 'd4', 'job_offer') ->> 'job_title', pg_temp.row_of('t_eve', 'd4', 'job_offer') ->> 'business_name'],
  array['Car lockout', 'Key Pro'],
  'Given a tech with an open offer notification, when the page is read, then the row has the job''s type name'
);

select is(
  array[pg_temp.row_of('t_eve', 'd1', 'job_changed') ->> 'job_title', pg_temp.row_of('t_eve', 'd2', 'job_changed') ->> 'job_title',
        pg_temp.row_of('t_eve', 'd3', 'job_changed') ->> 'job_title'],
  array['Car lockout', 'Car lockout', 'Car lockout'],
  'Given a tech holding the job (accepted, on the way, arrived), when the page is read, then the row has the job''s type name'
);

select is(
  array[pg_temp.row_of('t_eve', 'd5', 'job_offer') ->> 'job_title', pg_temp.row_of('t_eve', 'd6', 'job_offer') ->> 'job_title',
        pg_temp.row_of('t_eve', 'd5', 'job_offer') ->> 'business_name', pg_temp.row_of('t_eve', 'd6', 'job_offer') ->> 'business_name'],
  array[null, null, 'Key Pro', 'Key Pro'],
  'Given a tech whose offer was declined or taken by another tech, when the page is read, then the row''s job title is null and the business name is there'
);

select is(
  array[pg_temp.row_of('t_eve', 'd7', 'job_changed') ->> 'job_title', pg_temp.row_of('t_eve', 'd8', 'job_changed') ->> 'job_title'],
  array[null, null]::text[],
  'Given a tech whose job is done or canceled, when the page is read, then the row''s job title is null'
);

select is(
  array[pg_temp.row_of('t_eve', null, 'week_closed') ->> 'job_title', pg_temp.row_of('t_eve', null, 'evening_summary') ->> 'job_title',
        pg_temp.row_of('t_eve', null, 'week_closed') ->> 'business_name', pg_temp.row_of('t_eve', null, 'evening_summary') ->> 'business_name'],
  array[null, null, 'Key Pro', 'Key Pro'],
  'Given a notification with no job (week closed, evening summary), when the page is read, then the job title is null and the business name is there'
);

select is(
  array[(pg_temp.row_of('t_eve', 'd9', 'job_offer') is not null)::text, pg_temp.row_of('t_eve', 'd9', 'job_offer') ->> 'job_title'],
  array['true', null],
  'Given a deleted job, when the page is read, then the job title is null'
);

select is(
  array[(pg_temp.row_of('t_eve', 'db', 'job_changed') is not null)::text, pg_temp.row_of('t_eve', 'db', 'job_changed') ->> 'job_title'],
  array['true', 'Old safe'],
  -- B112 (spec 2026-12-15-2100-edit-job-types): an archived or renamed type keeps its name on old jobs.
  'Given a job whose job type was archived, when the page is read, then the job title is the archived type''s name'
);

select is(
  (select array_agg(distinct k order by k)
     from answers, jsonb_array_elements(answer -> 'notifications') n, jsonb_object_keys(n) k
    where name in ('t_eve', 't_olive')),
  array['amount_cents', 'business_id', 'business_name', 'category', 'created_at', 'id', 'job', 'job_change', 'job_id', 'job_number', 'job_title', 'read_at', 'tax_cents', 'user_id'],
  'Given a row, when the page is read, then it carries no customer name, phone, address or notes'
);

-- B218 (spec 2026-12-18-1600-job-closed-notice): only a job_closed row may carry an amount.
select is(
  (select count(*)::integer
     from answers, jsonb_array_elements(answer -> 'notifications') n
    where name in ('t_eve', 't_olive') and n ->> 'category' <> 'job_closed'
      and (n -> 'amount_cents' <> 'null'::jsonb or n -> 'job_number' <> 'null'::jsonb)),
  0,
  'Given a row that is not job_closed, when the page is read, then it carries no amount and no job number'
);

select ok(
  (select bool_and(answer::text !~ '(Carla|5551112222|1 Main St|Austin)') from answers where name in ('t_eve', 't_olive', 't_ann')),
  'Given pages of an owner and techs, when they are read, then no customer value shows in any row'
);

select is(
  (select array_agg(distinct n ->> 'business_name') || array_agg(distinct n ->> 'job_title') filter (where n ->> 'job_title' is not null)
     from answers, jsonb_array_elements(answer -> 'notifications') n where name = 't_eve_a'),
  array['Key Pro', 'Car lockout', 'Old safe'],
  'Given a person in business A and B, when the page is read with a filter on A, then no row, business name or job title of B comes back'
);

select is(
  array[pg_temp.row_of('t_ann', 'd1', 'job_changed') ->> 'job_title', pg_temp.row_of('t_ann', 'da', 'job_changed') ->> 'job_title'],
  array[null, 'Car lockout'],
  'Given a tech in business A, when the page is read, then no job title of a job given to another tech of A comes back'
);

-- Eve is disabled in Key Pro: only Bob Locks is left.
update identity.memberships set active = false
 where user_id = pg_temp.eve() and business_id = pg_temp.key_pro();
select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('t_eve_off', messaging.notifications_page(null, null, null, 25));
select pg_temp.as_owner();
select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 't_eve_off')::text,
        (select (answer::text ~ 'Key Pro|Car lockout')::text from answers where name = 't_eve_off')],
  array['1', 'false'],
  'Given a tech removed or disabled in business A, when the page is read, then no row of A comes back (no name, no title)'
);

-- Eve is removed from Bob Locks (membership deleted): nothing is left.
update identity.memberships set deleted_at = now()
 where user_id = pg_temp.eve() and business_id = pg_temp.bob_locks();
select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('t_eve_gone', messaging.notifications_page(null, null, null, 25));
insert into answers values ('t_eve_gone_b', messaging.notifications_page(pg_temp.bob_locks(), null, null, 25));
select pg_temp.as_owner();
select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 't_eve_gone')::text,
        (select answer ->> 'outcome' from answers where name = 't_eve_gone_b')],
  array['0', 'not_found'],
  'Given a tech whose membership was removed, when the page is read, then no row of that business comes back (no name, no title)'
);

-- Bob Locks is deleted (soft): Dan's Bob Locks offer row must go, name and all.
update identity.businesses set deleted_at = now() where id = pg_temp.bob_locks();
select pg_temp.as_caller(pg_temp.dan());
insert into answers values ('t_dan_deleted', messaging.notifications_page(null, null, null, 25));
insert into answers values ('t_dan_deleted_b', messaging.notifications_page(pg_temp.bob_locks(), null, null, 25));
select pg_temp.as_owner();
select is(
  array[(select count(*) from answers, jsonb_array_elements(answer -> 'notifications') n
          where name = 't_dan_deleted' and n ->> 'business_id' = pg_temp.bob_locks()::text)::text,
        (select (answer::text ~ 'Bob Locks')::text from answers where name = 't_dan_deleted'),
        (select answer ->> 'outcome' from answers where name = 't_dan_deleted_b')],
  array['0', 'false', 'not_found'],
  'Given a deleted business, when a member reads the page, then no row of it comes back (no name, no title)'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['identity.business_name(uuid)', 'jobs.title_seen_by_caller(uuid,uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure(f) is null or has_function_privilege(r, to_regprocedure(f), 'EXECUTE')),
  '{}'::text[],
  'Given the two new doors, when their grants are checked, then no role runs them and they exist'
);

-- B511: an app saves one kind at a time, so a kind it leaves out keeps its saved value.
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('kept_off', messaging.set_setting(pg_temp.key_pro(), 'job_stuck', false));
insert into answers values ('other_on', messaging.set_setting(pg_temp.key_pro(), 'job_taken', true));
select pg_temp.as_owner();
select is(
  (select array_agg(category || '=' || enabled::text order by category) from messaging.settings
    where business_id = pg_temp.key_pro() and user_id = pg_temp.olive()
      and category in ('job_stuck', 'job_taken')),
  array['job_stuck=false', 'job_taken=true'],
  'Given a saved choice of one kind, when another kind is changed in the database, then the first keeps its value (guard, pgTAP)'
);

select * from finish();
rollback;
