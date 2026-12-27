-- B680: who is an admin, and the 2-step code the database checks by itself (ADR 0025).
-- Spec: agent-os/specs/2026-12-26-2140-admin-door
-- now() stands still in this transaction, so "exactly 12 hours" is exact.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

grant usage on schema extensions to anon, authenticated, service_role, jovi_api;

-- The first value of a query, or its sqlstate and message: a missing part fails one test, not all.
create function pg_temp.q(query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute query into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate || ' ' || sqlerrm;
end
$$;
create function pg_temp.q_as(role_name text, query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute format('set local role %I', role_name);
  answer := pg_temp.q(query);
  reset role;
  return answer;
end
$$;
-- Runs a write as the owner: 'ok', or its error.
create function pg_temp.run(command text) returns text language plpgsql as $$
begin
  execute command;
  return 'ok';
exception when others then
  return 'error ' || sqlstate || ' ' || sqlerrm;
end
$$;

-- People and sessions by a short name.
create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select overlay(overlay(md5('b680 ' || name) placing '4' from 13) placing '8' from 17)::uuid
$$;
-- As the API: role jovi_api with the person's claims (null: no caller).
create function pg_temp.as_person(person text, query text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when person is null then ''
    else json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text end, true);
  return pg_temp.q_as('jovi_api', query);
end
$$;
create function pg_temp.is_admin(person text) returns text language sql as $$
  select pg_temp.as_person(person, 'select platform.is_admin()::text')
$$;
create function pg_temp.check_admin(person text, session text) returns text language sql as $$
  select pg_temp.as_person(person, format('select platform.check_admin(%L::uuid)::text', pg_temp.id(session)))
$$;

-- Fixtures, as Auth writes them.
create function pg_temp.add_device(
  person text, device_status text, device_type text default 'totp', device text default null)
returns text language sql as $$
  select pg_temp.run(format(
    'insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
     values (%L, %L, %L, %L, now(), now())',
    pg_temp.id(coalesce(device, person || ' device')), pg_temp.id(person), device_type, device_status))
$$;
create function pg_temp.add_admin(person text) returns text language sql as $$
  select pg_temp.run(format('insert into platform.admins (user_id) values (%L)', pg_temp.id(person)))
$$;
-- factor_id: the device whose code the session took last.
create function pg_temp.add_session(
  session text, person text, aal text, ends timestamptz default null, device text default null)
returns text language sql as $$
  select pg_temp.run(format('insert into auth.sessions (id, user_id, aal, created_at, not_after, factor_id)
                             values (%L, %L, %L, now() - interval ''2 days'', %L, %L)',
                            pg_temp.id(session), pg_temp.id(person), aal, ends,
                            pg_temp.id(coalesce(device, person || ' device'))))
$$;
-- Auth moves updated_at to the newest code and leaves created_at at the first one.
create function pg_temp.add_step(session text, step text, at timestamptz) returns text language sql as $$
  select pg_temp.run(format(
    'insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
     values (gen_random_uuid(), %L, %L, now() - interval ''2 days'', %L)', pg_temp.id(session), step, at))
$$;

-- ada, bea: admins. nia: an admin with no business. dee: her devices get deleted. una: her device is
-- not confirmed. rem: gets removed. lou: the login gets deleted. olive: an owner, no admin row.
-- two: one of the two devices gets removed. ban, was: the login is banned, and was until a second ago.
insert into auth.users (id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'nia', 'dee', 'una', 'rem', 'lou', 'olive', 'new', 'two', 'ban', 'was']) p;
insert into identity.users (id, name) values
  (pg_temp.id('ada'), 'Ada'), (pg_temp.id('rem'), 'Rem'), (pg_temp.id('olive'), 'Olive');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('key pro'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner role'), pg_temp.id('key pro'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('key pro'), pg_temp.id('owner role'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id('key pro'), pg_temp.id(p), pg_temp.id('owner role') from unnest(array['ada', 'olive']) p;

create temp table fixtures (n serial, answer text);
insert into fixtures (answer)
  select pg_temp.add_device(p, 'verified')
    from unnest(array['ada', 'bea', 'nia', 'dee', 'una', 'rem', 'lou', 'olive', 'two', 'ban', 'was']) p;
insert into fixtures (answer) values (pg_temp.add_device('two', 'verified', 'totp', 'lost device'));
insert into fixtures (answer)
  select pg_temp.add_admin(p) from unnest(array['ada', 'bea', 'nia', 'dee', 'una', 'rem', 'lou', 'two', 'ban', 'was']) p;
insert into fixtures (answer)
  select pg_temp.add_session(p, p, 'aal2')
    from unnest(array['ada', 'bea', 'nia', 'dee', 'una', 'olive', 'two', 'ban', 'was']) p;
insert into fixtures (answer)
  select pg_temp.add_step(p, step, now())
    from unnest(array['ada', 'bea', 'nia', 'dee', 'una', 'olive', 'two', 'ban', 'was']) p, unnest(array['otp', 'totp']) step;
insert into fixtures (answer) values
  (pg_temp.add_session('ada 12h', 'ada', 'aal2')),
  (pg_temp.add_session('ada too old', 'ada', 'aal2')),
  (pg_temp.add_session('ada otp only', 'ada', 'aal2')),
  (pg_temp.add_session('ada aal1', 'ada', 'aal1')),
  (pg_temp.add_session('ada ended', 'ada', 'aal2', now() - interval '1 second')),
  (pg_temp.add_session('una phone', 'una', 'aal2', null, 'una phone')),
  (pg_temp.add_session('two lost', 'two', 'aal2', null, 'lost device'));
insert into fixtures (answer) values
  (pg_temp.add_step('ada 12h', 'totp', now() - interval '12 hours')),
  (pg_temp.add_step('ada too old', 'totp', now() - interval '12 hours 1 second')),
  (pg_temp.add_step('ada otp only', 'otp', now())),
  (pg_temp.add_step('ada aal1', 'totp', now() - interval '1 hour')),
  (pg_temp.add_step('ada ended', 'totp', now())),
  (pg_temp.add_step('una phone', 'totp', now())),
  (pg_temp.add_step('two lost', 'totp', now()));
-- Only after the row, which needs a confirmed device. Una's confirmed phone is not an authenticator app.
insert into fixtures (answer) values
  (pg_temp.run(format('delete from auth.mfa_factors where user_id = %L', pg_temp.id('dee')))),
  (pg_temp.run(format('update auth.mfa_factors set status = ''unverified'' where user_id = %L', pg_temp.id('una')))),
  (pg_temp.add_device('una', 'verified', 'phone', 'una phone')),
  (pg_temp.run(format('delete from auth.mfa_factors where id = %L', pg_temp.id('lost device')))),
  (pg_temp.run(format('update auth.users set banned_until = now() + interval ''1 day'' where id = %L', pg_temp.id('ban')))),
  (pg_temp.run(format('update auth.users set banned_until = now() - interval ''1 second'' where id = %L', pg_temp.id('was'))));

select is(
  (select coalesce(array_agg(distinct answer), '{}') from fixtures where answer <> 'ok'),
  '{}'::text[],
  'Fixtures: every device, admin row, session and code is saved'
);

-- The database's check
select is(
  pg_temp.check_admin('ada', 'ada'), (now() + interval '12 hours')::text,
  'Given an admin, their session and a code from now, when `check_admin` runs, then it answers the time of the code plus 12 hours'
);
select is(
  pg_temp.check_admin('ada', 'ada 12h'), now()::text,
  'Given a code exactly 12 hours old, when `check_admin` runs, then it answers'
);
select is(
  pg_temp.check_admin('ada', 'ada too old'), 'error 42501 second_step_needed',
  'Given a code one second older than 12 hours, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  pg_temp.check_admin('ada', 'ada otp only'), 'error 42501 second_step_needed',
  'Given a session with a log in `otp` and no `totp`, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  pg_temp.check_admin('ada', 'ada aal1'), 'error 42501 second_step_needed',
  'Given a session at `aal1` with an old `totp` row, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  pg_temp.check_admin('dee', 'dee'), 'error 42501 second_step_needed',
  'Given the devices were deleted and the session is still `aal2`, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  array[pg_temp.check_admin('una', 'una'), pg_temp.check_admin('una', 'una phone')],
  array_fill('error 42501 second_step_needed'::text, array[2]),
  'Given a device that was never confirmed or is no authenticator app, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  array[pg_temp.check_admin('two', 'two lost'), pg_temp.check_admin('two', 'two')],
  array['error 42501 second_step_needed', (now() + interval '12 hours')::text],
  'Given one of two devices was removed, when `check_admin` runs, then it refuses the session with a code of that device and answers for the other device'
);
select is(
  array[pg_temp.check_admin('ada', 'no such session'), pg_temp.check_admin('ada', 'ada ended'),
        pg_temp.check_admin('ada', null)],
  array_fill('error 42501 second_step_needed'::text, array[3]),
  'Given a session that is gone, past its end or null, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  pg_temp.check_admin('ada', 'bea'), 'error 42501 second_step_needed',
  'Given another admin''s session id, when `check_admin` runs, then it refuses with `second_step_needed`'
);
select is(
  pg_temp.check_admin('nia', 'nia'), (now() + interval '12 hours')::text,
  'Given an admin with no business, when `check_admin` runs, then it answers'
);

-- Who is an admin
select is(
  pg_temp.check_admin('olive', 'olive'), 'error 42501 not_admin',
  'Given an owner with a fresh code and no row, when `check_admin` runs, then it refuses with `not_admin`'
);
select is(
  array[pg_temp.is_admin('ada'), pg_temp.is_admin('nia'), pg_temp.is_admin('olive')],
  array['true', 'true', 'false'],
  'Given an admin, an admin with no business and an owner with no row, when `is_admin` runs, then only the first two are admins'
);

select is(
  array[pg_temp.is_admin('ban'), pg_temp.check_admin('ban', 'ban'),
        pg_temp.is_admin('was'), pg_temp.check_admin('was', 'was')],
  array['false', 'error 42501 not_admin', 'true', (now() + interval '12 hours')::text],
  'Given a banned login with a row, when `is_admin` runs, then it is false and `check_admin` refuses with `not_admin`; a ban that is over changes nothing'
);

create temp table before_removed as select pg_temp.is_admin('rem') as rem;
update identity.users set deleted_at = now() where id = pg_temp.id('rem');
-- Removing a person ends their sessions; a new one with a fresh code leaves only `not_admin` to say.
select pg_temp.add_session('rem', 'rem', 'aal2'), pg_temp.add_step('rem', 'totp', now()) \gset
select is(
  array[(select rem from before_removed), pg_temp.is_admin('rem'), pg_temp.check_admin('rem', 'rem')],
  array['true', 'false', 'error 42501 not_admin'],
  'Given a removed person (`deleted_at`) with a row, when `is_admin` runs, then it is false and `check_admin` refuses with `not_admin`'
);
select is(
  array[pg_temp.is_admin(null), pg_temp.check_admin(null, 'ada')],
  array['false', 'error 42501 not_admin'],
  'Given no caller, when `is_admin` or `check_admin` runs, then it is false, and it refuses with `not_admin`'
);

select ok(
  pg_temp.add_admin('new') ~* '^error .*set up the code.* first',
  'Given a person with no device, when their row is added, then the database refuses and says to set up the code first'
);
select pg_temp.add_device('new', 'unverified') \gset
select ok(
  pg_temp.add_admin('new') ~* '^error .*set up the code.* first',
  'Given a person with no confirmed device, when their row is added, then the database refuses and says to set up the code first'
);

create function pg_temp.lou_rows() returns text language sql as $$
  select pg_temp.q(format('select count(*)::text from platform.admins where user_id = %L', pg_temp.id('lou')))
$$;
create temp table before_deleted as select pg_temp.lou_rows() as lou;
delete from auth.users where id = pg_temp.id('lou');
select is(
  array[(select lou from before_deleted), pg_temp.lou_rows()], array['1', '0'],
  'Given a login that is deleted, when the admins are read, then its row is gone'
);

-- Permissions
create temp table tries (command text, query text);
insert into tries values
  ('select', 'select count(*)::text from platform.admins'),
  ('insert', format('insert into platform.admins (user_id) values (%L) returning ''done''', pg_temp.id('olive'))),
  ('update', 'update platform.admins set created_at = now() returning ''done'''),
  ('delete', 'delete from platform.admins returning ''done''');
select is(
  (select array_agg(format('%s %s', r, t.command) order by r, t.command)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r, tries t
    where to_regclass('platform.admins') is null
       or has_table_privilege(r, to_regclass('platform.admins')::oid, t.command)
       or pg_temp.q_as(r, t.query) not like 'error 42501 permission denied%'),
  null::text[],
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when it reads, adds, changes or deletes a row of `platform.admins`, then the database refuses'
);
select is(
  (select format('rls %s, policies %s', c.relrowsecurity,
                 (select count(*) from pg_policy p where p.polrelid = c.oid))
     from pg_class c where c.oid = to_regclass('platform.admins')),
  'rls t, policies 0',
  'Given `platform.admins`, when its row level security is read, then it is on with no policy'
);

create temp table doors (door text, query text);
insert into doors values
  ('platform.is_admin()', 'select platform.is_admin()::text'),
  ('platform.check_admin(uuid)', format('select platform.check_admin(%L)::text', pg_temp.id('ada')));
select is(
  (select array_agg(format('%s %s', r, d.door) order by r, d.door)
     from unnest(array['anon', 'authenticated', 'service_role']) r, doors d
    where to_regprocedure(d.door) is null
       or has_function_privilege(r, to_regprocedure(d.door)::oid, 'execute')
       or pg_temp.q_as(r, d.query) not like 'error 42501 permission denied%'),
  null::text[],
  'Given `anon`, `authenticated` or `service_role`, when it runs `is_admin` or `check_admin`, then the database refuses'
);
select is(
  (select array_agg(d.door order by d.door) from doors d
    where has_function_privilege('jovi_api', to_regprocedure(d.door)::oid, 'execute')),
  array['platform.check_admin(uuid)', 'platform.is_admin()'],
  'Given `jovi_api`, when the grants are read, then it may run `is_admin` and `check_admin`'
);

select * from finish();
rollback;
