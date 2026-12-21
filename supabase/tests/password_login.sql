-- B37 acceptance: password login on the database. Username lookup, lockout rows, their cleanup
-- job, the Supabase direct-password guard on auth.users, and the new definer functions.
-- Specs: agent-os/specs/2026-12-13-0840-login (acceptance.md, "Email or username and password
-- API"), agent-os/specs/2026-12-15-0510-login-without-sms (Permissions line 4, shape "B37 build").
-- Rows that need B37 columns are written through pg_temp helpers that catch errors, so a red run
-- keeps going and each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

grant usage on schema extensions to jovi_api, anon, authenticated;

-- Key Pro: owner Olive (team.manage) and tech Tom, who has a username. Olive can read Tom's
-- users row (team list), so only the username column is in question.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000037a1'), ('00000000-0000-0000-0000-0000000037a2'),
  ('00000000-0000-0000-0000-0000000037a3'), ('00000000-0000-0000-0000-0000000037a4');
insert into identity.users (id, name) values
  ('00000000-0000-0000-0000-0000000037a1', 'Olive'), ('00000000-0000-0000-0000-0000000037a2', 'Tom');
insert into identity.user_logins (user_id, email) values
  ('00000000-0000-0000-0000-0000000037a1', 'olive-b37@example.com'),
  ('00000000-0000-0000-0000-0000000037a2', 'tom-b37@example.com');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000037b', 'Key Pro', 'America/New_York', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000037d1', '00000000-0000-0000-0000-00000000037b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000037d2', '00000000-0000-0000-0000-00000000037b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000037b'::uuid, '00000000-0000-0000-0000-0000000037d1'::uuid, key
    from identity.permissions
  union all select '00000000-0000-0000-0000-00000000037b', '00000000-0000-0000-0000-0000000037d2', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000000037b', '00000000-0000-0000-0000-0000000037a1', '00000000-0000-0000-0000-0000000037d1', null, true),
  ('00000000-0000-0000-0000-00000000037b', '00000000-0000-0000-0000-0000000037a2', '00000000-0000-0000-0000-0000000037d2', null, true);

-- Runs one statement as the owner and answers its SQLSTATE, or 'ok'.
create function pg_temp.state_of(statement text) returns text
language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Runs one query as a role (with a caller when `sub` is set) and answers its text, or the
-- SQLSTATE prefixed with 'error '.
create function pg_temp.as_role(who text, sub uuid, query text) returns text
language plpgsql as $$
declare
  answer text;
begin
  if sub is not null then
    perform set_config('request.jwt.claims',
      json_build_object('sub', sub, 'role', 'authenticated')::text, true);
  end if;
  execute format('set local role %I', who);
  execute query into answer;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'error ' || sqlstate;
end
$$;

-- Tom's username, saved as the API saves it (lower case).
create temp table tom_saved as
  select pg_temp.state_of($$update identity.users set username = 'tom_keys' where id = '00000000-0000-0000-0000-0000000037a2'$$) as state;

-- Username lookup

select is(
  array[
    pg_temp.as_role('jovi_api', null, $$select identity.user_login_by_username('tom_keys')::text$$),
    (select pg_get_function_result(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'identity' and p.proname = 'user_login_by_username')
  ],
  array['00000000-0000-0000-0000-0000000037a2', 'uuid'],
  'Given the username lookup function, when the API''s DB user calls it, then it returns only a user id'
);

select is(
  array[
    pg_temp.as_role('anon', null, $$select identity.user_login_by_username('tom_keys')::text$$),
    pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1',
      $$select identity.user_login_by_username('tom_keys')::text$$),
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'identity' and p.proname = 'user_login_by_username')
  ],
  array['error 42501', 'error 42501', '1'],
  'Given the `anon` or `authenticated` role, when it calls the username lookup function, then it is refused'
);

-- Olive can read Tom's name (team list), never his username: refused (42501) or no row.
select is(
  array[
    (select state from tom_saved),
    pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1',
      $$select name from identity.users where id = '00000000-0000-0000-0000-0000000037a2'$$),
    coalesce(nullif(pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1',
      $$select username from identity.users where id = '00000000-0000-0000-0000-0000000037a2'$$),
      'error 42501'), 'nothing')
  ],
  array['ok', 'Tom', 'nothing'],
  'Given person A, when they read person B''s username row, then nothing is returned'
);

-- Lockout rows

create temp table attempt_saved as
  select pg_temp.state_of($$insert into identity.login_attempts (name_hmac, ip_hmac, at) values (repeat('a', 64), repeat('b', 64), now())$$) as state;

select is(
  array[
    (select state from attempt_saved),
    (select relrowsecurity::text from pg_class where oid = to_regclass('identity.login_attempts')),
    (select bool_or(has_table_privilege(r.who, 'identity.login_attempts', p.action))::text
       from (values ('anon'), ('authenticated')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
      where to_regclass('identity.login_attempts') is not null),
    replace(pg_temp.as_role('anon', null, $$select count(*)::text from identity.login_attempts$$),
      'error 42501', '0'),
    replace(pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1',
      $$select count(*)::text from identity.login_attempts$$), 'error 42501', '0')
  ],
  array['ok', 'true', 'false', '0', '0'],
  'Given any client role, when it reads `identity.login_attempts`, then nothing is returned'
);

-- The hourly job: runs its command as pg_cron would (the database owner, no caller).
create function pg_temp.cleanup_leaves() returns text[]
language plpgsql as $$
declare
  job record;
  kept text[];
begin
  select jobname, schedule, command into job from cron.job where command ~ 'login_attempts';
  if job.command is null then
    return array['no job'];
  end if;
  delete from identity.login_attempts;
  insert into identity.login_attempts (name_hmac, ip_hmac, at) values
    (repeat('1', 64), repeat('b', 64), now() - interval '2 hours'),
    (repeat('2', 64), repeat('b', 64), now() - interval '61 minutes'),
    (repeat('3', 64), repeat('b', 64), now() - interval '30 minutes');
  execute job.command;
  select array_agg(left(a.name_hmac, 1) order by a.name_hmac) into kept from identity.login_attempts a;
  return array[(job.schedule ~ '^[0-9]{1,2} \* \* \* \*$')::text] || kept;
exception when others then
  return array['error ' || sqlstate];
end
$$;

select is(
  pg_temp.cleanup_leaves(),
  array['true', '3'],
  'Given lockout rows older than 1 hour, when the cleanup job runs, then they are deleted'
);

-- Supabase direct path: GoTrue keeps a password in auth.users.encrypted_password. A trigger
-- refuses any non-empty value, so no client can set one and no direct sign-in can match.

select is(
  array[
    pg_temp.state_of($$update auth.users set email = 'a3-b37@login.invalid' where id = '00000000-0000-0000-0000-0000000037a3'$$),
    pg_temp.state_of($$update auth.users set encrypted_password = '' where id = '00000000-0000-0000-0000-0000000037a3'$$),
    pg_temp.state_of($$update auth.users set encrypted_password = 'set-by-the-client' where id = '00000000-0000-0000-0000-0000000037a3'$$) = 'ok'
  ]::text[],
  array['ok', 'ok', 'false'],
  'Given a logged-in client, when it asks Supabase to set a password on its own user, then the write is refused'
);

select is(
  array[
    pg_temp.state_of($$insert into auth.users (id, encrypted_password) values ('00000000-0000-0000-0000-0000000037a5', '')$$),
    -- Supabase Auth sends its own random hash on every new user: kept as blank, never usable.
    pg_temp.state_of($$insert into auth.users (id, encrypted_password) values ('00000000-0000-0000-0000-0000000037a6', 'a-direct-password')$$),
    pg_temp.state_of($$update auth.users set encrypted_password = 'a-direct-password' where id = '00000000-0000-0000-0000-0000000037a4'$$) = 'ok'
  ]::text[],
  array['ok', 'ok', 'false'],
  'Given a person with a password, when a client signs in to Supabase directly with it, then it fails'
);
select is(
  (select encrypted_password from auth.users where id = '00000000-0000-0000-0000-0000000037a6'),
  '',
  'Given Supabase Auth makes a user with its own random password hash, then the hash is kept blank'
);

-- Audit rows without a business: only a person's own login change, with no values.

select is(
  array[
    pg_temp.state_of($$select audit.record(null, '00000000-0000-0000-0000-0000000037a1', 'export.run', 'identity.users', '00000000-0000-0000-0000-0000000037a1', null, null, null)$$),
    pg_temp.state_of($$select audit.record(null, '00000000-0000-0000-0000-0000000037a1', 'identity.user_logins.password_change', 'identity.user_logins', '00000000-0000-0000-0000-0000000037a2', null, null, null)$$),
    pg_temp.state_of($$select audit.record(null, '00000000-0000-0000-0000-0000000037a1', 'identity.user_logins.password_change', 'identity.user_logins', '00000000-0000-0000-0000-0000000037a1', null, '{"password_hash": "x"}', null)$$),
    pg_temp.state_of($$select audit.record(null, '00000000-0000-0000-0000-0000000037a1', 'identity.user_logins.password_change', 'identity.user_logins', '00000000-0000-0000-0000-0000000037a1', null, null, null)$$),
    (select convalidated::text from pg_constraint where conname = 'log_business_or_own_login')
  ],
  array['23514', '23514', '23514', 'ok', 'true'],
  'Given an audit row with no business, when it is not the person''s own login change with no values, then it is refused'
);

select is(
  array[
    replace(pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1',
      $$select count(*)::text from audit.log where business_id is null$$), 'error 42501', '0'),
    replace(pg_temp.as_role('jovi_api', null,
      $$select count(*)::text from audit.log where business_id is null$$), 'error 42501', '0'),
    (select count(*)::text from audit.log where business_id is null)
  ],
  array['0', '0', '1'],
  'Given an audit row with no business, when `authenticated` or `jovi_api` reads `audit.log`, then nothing is returned'
);

-- Permissions: every new definer function, by name, refused to client roles.

select is(
  array(
    select f.name || ' ' || coalesce((
      select bool_or(has_function_privilege(r.who, p.oid, 'EXECUTE'))::text
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       cross join (values ('anon'), ('authenticated')) r(who)
       where n.nspname = 'identity' and p.proname = f.name and p.prosecdef), 'missing')
      from unnest(array['email_add_code', 'email_newest_code', 'user_login_by_username',
                        'user_login_of', 'login_attempt_take', 'login_attempt_forget',
                        'login_attempts_clear', 'save_username', 'change_password',
                        'change_login_email', 'password_reset_save']) f(name)
     order by f.name),
  array['change_login_email false', 'change_password false', 'email_add_code false',
        'email_newest_code false', 'login_attempt_forget false', 'login_attempt_take false',
        'login_attempts_clear false', 'password_reset_save false', 'save_username false',
        'user_login_by_username false', 'user_login_of false'],
  'Given the `anon` or `authenticated` role, when it calls the new definer functions, then it is refused'
);

-- B274: login lockout hardening (spec agent-os/specs/2026-12-19-0829-login-lockout-hardening).
-- The IP cap is hard: login_attempt_take locks the IP before any name, so parallel tries for
-- different names from one IP can't each see the same count.

select ok(
  coalesce((
    select substring(pg_get_functiondef(p.oid) from 'hashtextextended\(([^,]*),') ~ ':ip:'
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'identity' and p.proname = 'login_attempt_take'), false),
  'Given `identity.login_attempt_take`, when it runs, then it takes the IP advisory lock before any name lock'
);

-- 30 tries from one IP, each for another name, then a 31st for a new name, as jovi_api.
create function pg_temp.thirty_first() returns text[]
language plpgsql as $$
declare
  outcome text;
  before bigint;
begin
  delete from identity.login_attempts;
  insert into identity.login_attempts (name_hmac, ip_hmac, at)
    select lpad(to_hex(i), 64, 'c'), repeat('e', 64), now() - interval '5 minutes'
      from generate_series(1, 30) i;
  select count(*) into before from identity.login_attempts;
  outcome := pg_temp.as_role('jovi_api', null, $q$
    select outcome from identity.login_attempt_take(array[repeat('f', 64)], repeat('e', 64),
      now(), now() - interval '15 minutes', 5, 30)$q$);
  return array[outcome, ((select count(*) from identity.login_attempts) - before)::text];
end
$$;

select is(
  pg_temp.thirty_first(),
  array['ip_limited', '0'],
  'Given 30 wrong tries from one IP within 15 minutes, when a try for a new name comes, then it answers 429 `rate_limited` and takes no row'
);

select is(
  array[
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'identity' and p.proname = 'login_attempt_take'),
    (select bool_or(has_function_privilege(r.who, p.oid, 'EXECUTE'))::text
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      cross join (values ('anon'), ('authenticated')) r(who)
      where n.nspname = 'identity' and p.proname = 'login_attempt_take'),
    (select bool_or(a.grantee = 0)::text
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
            aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where n.nspname = 'identity' and p.proname = 'login_attempt_take'),
    pg_temp.as_role('anon', null, $$select count(*)::text from identity.login_attempt_take(array[repeat('1', 64)], repeat('2', 64), now(), now() - interval '15 minutes', 5, 30)$$),
    pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1', $$select count(*)::text from identity.login_attempt_take(array[repeat('1', 64)], repeat('2', 64), now(), now() - interval '15 minutes', 5, 30)$$),
    pg_temp.as_role('anon', null, $$select count(*)::text from identity.login_attempts$$),
    pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a1', $$select count(*)::text from identity.login_attempts$$)
  ],
  array['1', 'false', 'false', 'error 42501', 'error 42501', 'error 42501', 'error 42501'],
  'Given any client role, when it calls `identity.login_attempt_take` or reads `identity.login_attempts`, then it is refused (unchanged after the replace)'
);

-- B281: the reset log in sends the device id (spec agent-os/specs/2026-12-19-1145-reset-device-id).
-- identity.password_reset_save gains a four-argument overload that passes the device HMAC to
-- audit.record_login; the three-argument door stays and passes null. Each call runs in its own
-- statement first, so the checks after it see what it wrote.

create temp table b281_four as select array[
  pg_temp.as_role('anon', null,
    $$select identity.password_reset_save('00000000-0000-0000-0000-0000000037a2'::uuid, '$argon2id$b281-anon', '{}'::text[], repeat('a', 64))::text$$),
  pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000037a2',
    $$select identity.password_reset_save('00000000-0000-0000-0000-0000000037a2'::uuid, '$argon2id$b281-auth', '{}'::text[], repeat('a', 64))::text$$),
  pg_temp.as_role('jovi_api', null,
    $$select identity.password_reset_save('00000000-0000-0000-0000-0000000037a2'::uuid, '$argon2id$b281-api', '{}'::text[], repeat('b', 64))::text$$)
] as answers;

select is(
  (select answers from b281_four) || array[
    (select password_hash from identity.user_logins where user_id = '00000000-0000-0000-0000-0000000037a2'),
    (select string_agg(method || ' ' || coalesce(device_hmac, 'none'), ',') from audit.login_events
      where user_id = '00000000-0000-0000-0000-0000000037a2'),
    has_function_privilege('service_role', 'identity.password_reset_save(uuid, text, text[], text)', 'EXECUTE')::text,
    has_function_privilege('service_role', 'identity.password_reset_save(uuid, text, text[])', 'EXECUTE')::text,
    has_function_privilege('service_role', 'identity.password_reset_save(uuid, text)', 'EXECUTE')::text
  ],
  array['error 42501', 'error 42501', 'true', '$argon2id$b281-api', 'password_reset ' || repeat('b', 64), 'false', 'false', 'false'],
  'Given anon, authenticated or service_role, when they run identity.password_reset_save with a device hmac, then they are refused; jovi_api may run it'
);

create temp table b281_three as select
  pg_temp.as_role('jovi_api', null,
    $$select identity.password_reset_save('00000000-0000-0000-0000-0000000037a1'::uuid, '$argon2id$b281-three', '{}'::text[])::text$$) as answer;

select is(
  array[
    (select answer from b281_three),
    (select password_hash from identity.user_logins where user_id = '00000000-0000-0000-0000-0000000037a1'),
    (select string_agg(method || ' ' || coalesce(device_hmac, 'none'), ',') from audit.login_events
      where user_id = '00000000-0000-0000-0000-0000000037a1')
  ],
  array['true', '$argon2id$b281-three', 'password_reset none'],
  'Given the three-argument identity.password_reset_save, when it runs, then the password is saved and the login row has no device'
);

select * from finish();
rollback;
