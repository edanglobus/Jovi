-- B262 acceptance: a login from a device the person has not used before sends them a notice.
-- Spec: agent-os/specs/2026-12-18-2330-new-device-login
-- The API runs audit.record_login as jovi_api after a right code and a minted session. Calls go
-- through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

grant usage on schema extensions to jovi_api;

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000262' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
-- Nina: in Key Pro, and in Bob Locks since a day earlier (her first business).
create function pg_temp.nina() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
-- Pia: logged in before devices were sent.
create function pg_temp.pia() returns uuid language sql immutable as $$ select pg_temp.id('0000a2') $$;
-- Quinn: inside quiet hours all day.
create function pg_temp.quinn() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
-- Ned: in no business.
create function pg_temp.ned() returns uuid language sql immutable as $$ select pg_temp.id('0000a4') $$;
-- Oto: another person in Key Pro.
create function pg_temp.oto() returns uuid language sql immutable as $$ select pg_temp.id('0000a5') $$;
-- Device hmacs as the API sends them: 64 lower case hex.
create function pg_temp.device(c text) returns text language sql immutable as $$ select repeat(c, 64) $$;

-- Runs one statement as a role and answers its SQLSTATE, or 'ok'.
create function pg_temp.state_as(who text, statement text) returns text
language plpgsql as $$
begin
  execute format('set local role %I', who);
  execute statement;
  reset role;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- One login as the API: 'ok' or the SQLSTATE.
create function pg_temp.login(person uuid, device text) returns text
language sql as $$
  select pg_temp.state_as('jovi_api',
    format('select audit.record_login(%L::uuid, %L, %L::text)', person, 'sms_code', device))
$$;

-- Each step's logins run in their own statements before its check reads them (an AND's order is
-- not fixed). Answers 'ok' or the first SQLSTATE.
create temp table done (step integer, state text);
create function pg_temp.done(n integer) returns boolean
language sql as $$
  select coalesce(bool_and(state = 'ok'), false) from done where step = n
$$;

create function pg_temp.notices(person uuid) returns integer
language sql as $$
  select count(*)::integer from messaging.notifications
   where user_id = person and category = 'new_device_login'
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.nina(), '+15552620001', now()),
  (pg_temp.pia(), '+15552620002', now()),
  (pg_temp.quinn(), '+15552620003', now()),
  (pg_temp.ned(), '+15552620004', now()),
  (pg_temp.oto(), '+15552620005', now());
insert into identity.users (id, phone, name) values
  (pg_temp.nina(), '+15552620001', 'Nina'),
  (pg_temp.pia(), '+15552620002', 'Pia'),
  (pg_temp.quinn(), '+15552620003', 'Quinn'),
  (pg_temp.ned(), '+15552620004', 'Ned'),
  (pg_temp.oto(), '+15552620005', 'Oto');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.memberships (business_id, user_id, role_id, active, created_at) values
  (pg_temp.key_pro(), pg_temp.nina(), pg_temp.id('0000ae'), true, now()),
  (pg_temp.bob_locks(), pg_temp.nina(), pg_temp.id('0000be'), true, now() - interval '1 day'),
  (pg_temp.key_pro(), pg_temp.pia(), pg_temp.id('0000ae'), true, now()),
  (pg_temp.key_pro(), pg_temp.quinn(), pg_temp.id('0000ae'), true, now()),
  (pg_temp.key_pro(), pg_temp.oto(), pg_temp.id('0000ae'), true, now());
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.quinn(), '00:00', '23:59:59.999999');

insert into done values (1, pg_temp.state_as(current_user, format(
  'insert into audit.login_events (user_id, method, device_hmac) values (%L, %L, %L)',
  pg_temp.id('0000f1'), 'sms_code', repeat('a', 64))));
select ok(
  exists (select 1 from information_schema.columns
           where table_schema = 'audit' and table_name = 'login_events'
             and column_name = 'device_hmac' and is_nullable = 'YES')
  and pg_temp.state_as(current_user, format(
        'insert into audit.login_events (user_id, method, device_hmac) values (%L, %L, %L)',
        pg_temp.id('0000f1'), 'sms_code', repeat('A', 64))) = '23514'
  and pg_temp.state_as(current_user, format(
        'insert into audit.login_events (user_id, method, device_hmac) values (%L, %L, %L)',
        pg_temp.id('0000f1'), 'sms_code', 'abc')) = '23514'
  and pg_temp.done(1),
  'Given audit.login_events, when its columns are read, then device_hmac is there, nullable, and only 64 lower case hex is accepted'
);

select ok(
  to_regprocedure('audit.record_login(uuid,text,text)') is not null
  and not has_function_privilege('anon', 'audit.record_login(uuid,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'audit.record_login(uuid,text,text)', 'execute')
  and has_function_privilege('jovi_api', 'audit.record_login(uuid,text,text)', 'execute'),
  'Given anon or authenticated, when they run audit.record_login with a device, then they are refused; jovi_api may run it'
);

insert into done values (3, pg_temp.login(pg_temp.nina(), pg_temp.device('a')));
select ok(
  pg_temp.done(3)
  and (select array_agg(device_hmac) from audit.login_events where user_id = pg_temp.nina())
      = array[pg_temp.device('a')]
  and pg_temp.notices(pg_temp.nina()) = 0,
  'Given a person''s first login with a device, when it is recorded, then the row keeps the device hmac and no notice is made'
);

insert into done values
  (4, pg_temp.state_as('jovi_api', format('select audit.record_login(%L::uuid, %L)', pg_temp.pia(), 'sms_code')));
insert into done values (4, pg_temp.login(pg_temp.pia(), pg_temp.device('b')));
select ok(
  pg_temp.done(4)
  and pg_temp.notices(pg_temp.pia()) = 0,
  'Given a person whose earlier logins had no device, when they log in with a device, then no notice is made'
);

insert into done values (5, pg_temp.login(pg_temp.nina(), pg_temp.device('a')));
select ok(
  pg_temp.done(5)
  and pg_temp.notices(pg_temp.nina()) = 0,
  'Given a person who logged in from device A, when they log in again from device A, then no notice is made'
);

insert into done values (6, pg_temp.login(pg_temp.nina(), pg_temp.device('b')));
select ok(
  pg_temp.done(6)
  and (select count(*) = 1 and bool_and(n.business_id = pg_temp.bob_locks() and n.job_id is null)
         from messaging.notifications n
        where n.user_id = pg_temp.nina() and n.category = 'new_device_login')
  and (select count(*) = 1
              and bool_and(o.name = 'NotificationSaved'
                           and o.business_id = pg_temp.bob_locks()
                           and o.payload = jsonb_build_object(
                                 'notificationId', n.id, 'userId', pg_temp.nina(),
                                 'jobId', null, 'category', 'new_device_login'))
         from platform.outbox o
         join messaging.notifications n on n.id::text = o.payload ->> 'notificationId'
        where n.user_id = pg_temp.nina() and n.category = 'new_device_login'),
  'Given a person who logged in from device A, when they log in from device B, then one new_device_login notice is made for that person, in their first business, with no job, and one NotificationSaved outbox row with no personal data'
);

insert into done values (7, pg_temp.login(pg_temp.quinn(), pg_temp.device('a')));
insert into done values (7, pg_temp.login(pg_temp.quinn(), pg_temp.device('c')));
select ok(
  pg_temp.done(7)
  and pg_temp.notices(pg_temp.quinn()) = 1
  and exists (select 1 from platform.outbox o
               where o.name = 'NotificationSaved' and o.payload ->> 'userId' = pg_temp.quinn()::text
                 and o.payload ->> 'category' = 'new_device_login'),
  'Given that person is inside quiet hours, when they log in from a new device, then the notice still queues a push'
);

insert into done values (8, pg_temp.login(pg_temp.nina(), null));
select ok(
  pg_temp.done(8)
  and (select count(*) from audit.login_events
        where user_id = pg_temp.nina() and device_hmac is null) = 1
  and pg_temp.notices(pg_temp.nina()) = 1,
  'Given a login with no device, when it is recorded, then no notice is made'
);

insert into done values (9, pg_temp.login(pg_temp.ned(), pg_temp.device('a')));
insert into done values (9, pg_temp.login(pg_temp.ned(), pg_temp.device('b')));
select ok(
  pg_temp.done(9)
  and (select count(*) from audit.login_events where user_id = pg_temp.ned()) = 2
  and (select count(*) from messaging.notifications where user_id = pg_temp.ned()) = 0,
  'Given a person in no business, when they log in from a new device, then the login row is written and no notice is made'
);

insert into done values (10, pg_temp.login(pg_temp.oto(), pg_temp.device('d')));
insert into done values (10, pg_temp.login(pg_temp.nina(), pg_temp.device('d')));
select ok(
  pg_temp.done(10)
  and pg_temp.notices(pg_temp.nina()) = 2
  and pg_temp.notices(pg_temp.oto()) = 0,
  'Given another person used device B, when this person logs in from device B for the first time after device A, then the notice is still made (devices are per person)'
);

-- Always on: a saved "off" for the category, were one ever written, changes nothing.
-- Step 0: not checked (the settings rules may refuse it); only the login after it counts.
insert into done values (0, pg_temp.state_as(current_user, format(
  'insert into messaging.settings (business_id, user_id, category, enabled) values (%L, %L, %L, false)',
  pg_temp.bob_locks(), pg_temp.nina(), 'new_device_login')));
insert into done values (11, pg_temp.login(pg_temp.nina(), pg_temp.device('e')));
select ok(
  pg_temp.done(11)
  and pg_temp.notices(pg_temp.nina()) = 3,
  'Given new_device_login has no switch, when a login from a new device is recorded, then the notice is always made'
);

select * from finish();
rollback;
