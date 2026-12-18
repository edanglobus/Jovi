-- B29 acceptance: disabling a tech ends their sessions. Spec: agent-os/specs/2026-12-13-2205-disable-tech
-- The API calls identity.disable_member as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive and Oscar own Key Pro, Ann and Abe are its
-- techs, Rex was its tech and was removed. Bob owns Bob Locks. Cal is in no business.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000029a0', '+15550002910', now()),
  ('00000000-0000-0000-0000-0000000029a1', '+15550002911', now()),
  ('00000000-0000-0000-0000-0000000029a2', '+15550002912', now()),
  ('00000000-0000-0000-0000-0000000029a3', '+15550002913', now()),
  ('00000000-0000-0000-0000-0000000029a4', '+15550002914', now()),
  ('00000000-0000-0000-0000-0000000029b0', '+15550002920', now()),
  ('00000000-0000-0000-0000-0000000029c0', '+15550002930', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000029a0', '+15550002910', 'Olive'),
  ('00000000-0000-0000-0000-0000000029a1', '+15550002911', 'Ann'),
  ('00000000-0000-0000-0000-0000000029a2', '+15550002912', 'Abe'),
  ('00000000-0000-0000-0000-0000000029a3', '+15550002913', 'Oscar'),
  ('00000000-0000-0000-0000-0000000029a4', '+15550002914', 'Rex'),
  ('00000000-0000-0000-0000-0000000029b0', '+15550002920', 'Bob'),
  ('00000000-0000-0000-0000-0000000029c0', '+15550002930', 'Cal');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000290a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000290b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000029ad', '00000000-0000-0000-0000-00000000290a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000029ae', '00000000-0000-0000-0000-00000000290a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000029bd', '00000000-0000-0000-0000-00000000290b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000290a'::uuid, '00000000-0000-0000-0000-0000000029ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000290b', '00000000-0000-0000-0000-0000000029bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a0', '00000000-0000-0000-0000-0000000029ad', null, null),
  ('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a1', '00000000-0000-0000-0000-0000000029ae', 35, null),
  ('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a2', '00000000-0000-0000-0000-0000000029ae', 30, null),
  ('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a3', '00000000-0000-0000-0000-0000000029ad', null, null),
  ('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a4', '00000000-0000-0000-0000-0000000029ae', 30, now()),
  ('00000000-0000-0000-0000-00000000290b', '00000000-0000-0000-0000-0000000029b0', '00000000-0000-0000-0000-0000000029bd', null, null);

-- Ann is signed in on two phones (one with an old refresh token that has no session); Abe on one.
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000029f1', '00000000-0000-0000-0000-0000000029a1'),
  ('00000000-0000-0000-0000-0000000029f2', '00000000-0000-0000-0000-0000000029a1'),
  ('00000000-0000-0000-0000-0000000029f3', '00000000-0000-0000-0000-0000000029a2');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('ann-1', '00000000-0000-0000-0000-0000000029a1', '00000000-0000-0000-0000-0000000029f1'),
  ('ann-2', '00000000-0000-0000-0000-0000000029a1', '00000000-0000-0000-0000-0000000029f2'),
  ('ann-old', '00000000-0000-0000-0000-0000000029a1', null),
  ('abe-1', '00000000-0000-0000-0000-0000000029a2', '00000000-0000-0000-0000-0000000029f3');

-- An open invite for Ann's phone (made before, say, to send her link again).
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by)
  values ('00000000-0000-0000-0000-00000000290a', '+15550002911', 'Ann', 35, sha256('ann-link'),
          now() + interval '7 days', '00000000-0000-0000-0000-0000000029a0');

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Olive disables Ann.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000029a0');
create temp table first_answer as select identity.disable_member(
  '00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a1') as answer;
reset role;

select results_eq(
  $$select m.active, m.tech_percent::int, m.deleted_at is null, a.answer ->> 'outcome',
           (a.answer -> 'member' ->> 'active')::boolean
      from identity.memberships m, first_answer a
     where m.business_id = '00000000-0000-0000-0000-00000000290a'
       and m.user_id = '00000000-0000-0000-0000-0000000029a1'$$,
  $$values (false, 35, true, 'disabled', false)$$,
  'Given an owner and an active tech, when the owner disables the tech, then the tech''s membership is not active and its row and percent stay'
);

select results_eq(
  $$select (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000029a1'),
           (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000029a1')$$,
  $$values (0, 0)$$,
  'Given a tech with sessions and refresh tokens, when the owner disables them, then every session and refresh token of that person is gone'
);

select results_eq(
  $$select deleted_at is not null from identity.invites where token_hash = sha256('ann-link')$$,
  $$values (true)$$,
  'Given an open invite for the tech''s phone, when the owner disables them, then the invite stops working'
);

-- Ann's access token from before still says Key Pro; the database reads her membership live.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000029a1', 'role', 'authenticated',
  'businesses', json_build_object('00000000-0000-0000-0000-00000000290a', json_build_array('job.accept')))::text, true);
set local role authenticated;
create temp table ann_sees as select
  (select count(*)::int from identity.businesses) as businesses,
  (select count(*)::int from identity.roles) as roles,
  (select count(*)::int from identity.memberships) as memberships,
  platform.can('00000000-0000-0000-0000-00000000290a', 'job.accept') as can_accept;
reset role;
-- Control: Abe, still active, reads the same way and sees Key Pro.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000029a2', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table abe_sees as select
  (select count(*)::int from identity.businesses) as businesses,
  platform.can('00000000-0000-0000-0000-00000000290a', 'job.accept') as can_accept;
reset role;
select results_eq(
  $$select a.businesses, a.roles, a.memberships, a.can_accept, b.businesses, b.can_accept
      from ann_sees a, abe_sees b$$,
  $$values (0, 0, 0, false, 1, true)$$,
  'Given a disabled tech with a token issued before, when they read the business''s rows, then they get none'
);

-- Again: same answer, no second membership change in the audit log, and Ann's new session
-- (signed in since, say for another business) stays.
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000029f4', '00000000-0000-0000-0000-0000000029a1');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('ann-3', '00000000-0000-0000-0000-0000000029a1', '00000000-0000-0000-0000-0000000029f4');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000029a0');
create temp table second_answer as select identity.disable_member(
  '00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a1') as answer;
reset role;
select results_eq(
  $$select s.answer = f.answer,
           (select count(*)::int from audit.log l join identity.memberships m on m.id = l.row_id
             where l.action = 'identity.memberships.update'
               and m.user_id = '00000000-0000-0000-0000-0000000029a1'),
           (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000029a1')
      from first_answer f, second_answer s$$,
  $$values (true, 1, 1)$$,
  'Given a disabled tech, when the owner disables them again, then the answer is the same, nothing else changes and their new sessions stay'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000029a0');
create temp table owner_answers as select
  identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a3') ->> 'outcome' as other_owner,
  identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a0') ->> 'outcome' as self;
reset role;
select results_eq(
  $$select o.other_owner, o.self,
           (select bool_and(m.active) from identity.memberships m
             where m.user_id in ('00000000-0000-0000-0000-0000000029a0', '00000000-0000-0000-0000-0000000029a3'))
      from owner_answers o$$,
  $$values ('protected_member', 'protected_member', true)$$,
  'Given an owner, when they disable another owner or themselves, then the answer is protected_member and nothing changes'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000029a2');
select throws_ok(
  $$select identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a1')$$,
  '42501', null,
  'Given a tech of the business, when they disable another tech, then the database rejects it'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000029b0');
select throws_ok(
  $$select identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a2')$$,
  '42501', null,
  'Given an owner of another business, when they disable a tech of this one, then the database rejects it'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000029a0');
create temp table missing_answers as select
  identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029a4') ->> 'outcome' as removed,
  identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029c0') ->> 'outcome' as stranger,
  identity.disable_member('00000000-0000-0000-0000-00000000290a', '00000000-0000-0000-0000-0000000029b0') ->> 'outcome' as other_owner;
reset role;
select results_eq(
  $$select removed, stranger, other_owner from missing_answers$$,
  $$values ('not_found', 'not_found', 'not_found')$$,
  'Given a removed membership or a person not in the business, when the owner disables them, then the answer is not found'
);

-- Checked after every call above, so none of them touched Abe.
select results_eq(
  $$select (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000029a2'),
           (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000029a2'),
           (select m.active from identity.memberships m where m.user_id = '00000000-0000-0000-0000-0000000029a2')$$,
  $$values (1, 1, true)$$,
  'Given another person''s sessions, when the owner disables a tech, then those sessions stay'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'identity.disable_member(uuid,uuid)', 'EXECUTE')),
  array['jovi_api'],
  'Given the disable function, when its grants are checked, then only the API role can run it'
);

select results_eq(
  $$select l.actor_user_id, l.business_id, l.before ->> 'active', l.after ->> 'active'
      from audit.log l join identity.memberships m on m.id = l.row_id
     where l.action = 'identity.memberships.update'
       and m.user_id = '00000000-0000-0000-0000-0000000029a1'$$,
  $$values ('00000000-0000-0000-0000-0000000029a0'::uuid, '00000000-0000-0000-0000-00000000290a'::uuid, 'true', 'false')$$,
  'Given an owner who disables a tech, when the audit log is read, then the membership change names the owner'
);

select * from finish();
rollback;
