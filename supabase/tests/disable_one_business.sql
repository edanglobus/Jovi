-- B117 acceptance: disabling a tech closes only that business; their sessions end only when no
-- other active business is left. Spec: agent-os/specs/2026-12-15-1030-disable-one-business
-- The API calls identity.disable_member as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive owns Key Pro; Tia, Dan, Rae, Gil, Pat and Ria
-- are its techs. Bob owns Bob Locks: Tia is active there, Dan is disabled there, Rae was removed
-- there, Pat only has an open invite there, Ria is active there with a removed role. Gus owned Gone Co, a removed business where Gil
-- is still an active tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000117a0', '+15550117000', now()),
  ('00000000-0000-0000-0000-0000000117a1', '+15550117001', now()),
  ('00000000-0000-0000-0000-0000000117a2', '+15550117002', now()),
  ('00000000-0000-0000-0000-0000000117a3', '+15550117003', now()),
  ('00000000-0000-0000-0000-0000000117a4', '+15550117004', now()),
  ('00000000-0000-0000-0000-0000000117a5', '+15550117005', now()),
  ('00000000-0000-0000-0000-0000000117a6', '+15550117006', now()),
  ('00000000-0000-0000-0000-0000000117b0', '+15550117010', now()),
  ('00000000-0000-0000-0000-0000000117c0', '+15550117020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000117a0', '+15550117000', 'Olive'),
  ('00000000-0000-0000-0000-0000000117a1', '+15550117001', 'Tia'),
  ('00000000-0000-0000-0000-0000000117a2', '+15550117002', 'Dan'),
  ('00000000-0000-0000-0000-0000000117a3', '+15550117003', 'Rae'),
  ('00000000-0000-0000-0000-0000000117a4', '+15550117004', 'Gil'),
  ('00000000-0000-0000-0000-0000000117a5', '+15550117005', 'Pat'),
  ('00000000-0000-0000-0000-0000000117a6', '+15550117006', 'Ria'),
  ('00000000-0000-0000-0000-0000000117b0', '+15550117010', 'Bob'),
  ('00000000-0000-0000-0000-0000000117c0', '+15550117020', 'Gus');
insert into identity.businesses (id, name, time_zone, deleted_at) values
  ('00000000-0000-0000-0000-00000001170a', 'Key Pro', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000001170b', 'Bob Locks', 'America/Chicago', null),
  ('00000000-0000-0000-0000-00000001170c', 'Gone Co', 'America/Denver', now());
insert into identity.roles (id, business_id, key, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000117ad', '00000000-0000-0000-0000-00000001170a', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000117ae', '00000000-0000-0000-0000-00000001170a', 'technician', 'Technician', null),
  ('00000000-0000-0000-0000-0000000117bd', '00000000-0000-0000-0000-00000001170b', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000117be', '00000000-0000-0000-0000-00000001170b', 'technician', 'Technician', null),
  ('00000000-0000-0000-0000-0000000117bf', '00000000-0000-0000-0000-00000001170b', 'helper', 'Helper', now()),
  ('00000000-0000-0000-0000-0000000117cd', '00000000-0000-0000-0000-00000001170c', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000117ce', '00000000-0000-0000-0000-00000001170c', 'technician', 'Technician', null);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001170a'::uuid, '00000000-0000-0000-0000-0000000117ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001170c', '00000000-0000-0000-0000-0000000117cd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117ae', 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117be', 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000001170c', '00000000-0000-0000-0000-0000000117ce', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  -- Key Pro
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a0', '00000000-0000-0000-0000-0000000117ad', null, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a1', '00000000-0000-0000-0000-0000000117ae', 35, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a2', '00000000-0000-0000-0000-0000000117ae', 30, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a3', '00000000-0000-0000-0000-0000000117ae', 30, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a4', '00000000-0000-0000-0000-0000000117ae', 30, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a5', '00000000-0000-0000-0000-0000000117ae', 30, true, null),
  ('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a6', '00000000-0000-0000-0000-0000000117ae', 30, true, null),
  -- Bob Locks: Tia active, Dan disabled, Rae removed, Ria active with a removed role
  ('00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117b0', '00000000-0000-0000-0000-0000000117bd', null, true, null),
  ('00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117a1', '00000000-0000-0000-0000-0000000117be', 40, true, null),
  ('00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117a2', '00000000-0000-0000-0000-0000000117be', 40, false, null),
  ('00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117a3', '00000000-0000-0000-0000-0000000117be', 40, true, now()),
  ('00000000-0000-0000-0000-00000001170b', '00000000-0000-0000-0000-0000000117a6', '00000000-0000-0000-0000-0000000117bf', 40, true, null),
  -- Gone Co (removed): Gil still active
  ('00000000-0000-0000-0000-00000001170c', '00000000-0000-0000-0000-0000000117c0', '00000000-0000-0000-0000-0000000117cd', null, true, null),
  ('00000000-0000-0000-0000-00000001170c', '00000000-0000-0000-0000-0000000117a4', '00000000-0000-0000-0000-0000000117ce', 40, true, null);

-- Every tech is signed in on one phone and holds an old refresh token with no session. Tia is
-- also signed in on the web.
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000117f1', '00000000-0000-0000-0000-0000000117a1'),
  ('00000000-0000-0000-0000-0000000117f6', '00000000-0000-0000-0000-0000000117a1'),
  ('00000000-0000-0000-0000-0000000117f2', '00000000-0000-0000-0000-0000000117a2'),
  ('00000000-0000-0000-0000-0000000117f3', '00000000-0000-0000-0000-0000000117a3'),
  ('00000000-0000-0000-0000-0000000117f4', '00000000-0000-0000-0000-0000000117a4'),
  ('00000000-0000-0000-0000-0000000117f5', '00000000-0000-0000-0000-0000000117a5'),
  ('00000000-0000-0000-0000-0000000117f7', '00000000-0000-0000-0000-0000000117a6');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('tia-1', '00000000-0000-0000-0000-0000000117a1', '00000000-0000-0000-0000-0000000117f1'),
  ('tia-web', '00000000-0000-0000-0000-0000000117a1', '00000000-0000-0000-0000-0000000117f6'),
  ('tia-old', '00000000-0000-0000-0000-0000000117a1', null),
  ('dan-1', '00000000-0000-0000-0000-0000000117a2', '00000000-0000-0000-0000-0000000117f2'),
  ('dan-old', '00000000-0000-0000-0000-0000000117a2', null),
  ('rae-1', '00000000-0000-0000-0000-0000000117a3', '00000000-0000-0000-0000-0000000117f3'),
  ('rae-old', '00000000-0000-0000-0000-0000000117a3', null),
  ('gil-1', '00000000-0000-0000-0000-0000000117a4', '00000000-0000-0000-0000-0000000117f4'),
  ('gil-old', '00000000-0000-0000-0000-0000000117a4', null),
  ('pat-1', '00000000-0000-0000-0000-0000000117a5', '00000000-0000-0000-0000-0000000117f5'),
  ('pat-old', '00000000-0000-0000-0000-0000000117a5', null),
  ('ria-1', '00000000-0000-0000-0000-0000000117a6', '00000000-0000-0000-0000-0000000117f7'),
  ('ria-old', '00000000-0000-0000-0000-0000000117a6', null);

-- Tia's web session is remembered (B118); the answer is its end time.
create temp table tia_web as select identity.remember_web_session(
  '00000000-0000-0000-0000-0000000117f6', '00000000-0000-0000-0000-0000000117a1') as ends_at;

-- An open Key Pro invite for Tia's phone, and Pat's only tie to Bob Locks: an open invite.
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  ('00000000-0000-0000-0000-00000001170a', '+15550117001', 'Tia', 35, sha256('tia-link'),
   now() + interval '7 days', '00000000-0000-0000-0000-0000000117a0'),
  ('00000000-0000-0000-0000-00000001170b', '+15550117005', 'Pat', 40, sha256('pat-link'),
   now() + interval '7 days', '00000000-0000-0000-0000-0000000117b0');

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Counts a person's sessions and refresh tokens, as the owner.
create function pg_temp.sign_ins(person uuid) returns table (sessions int, refresh_tokens int)
language sql as $$
  select (select count(*)::int from auth.sessions where user_id = person),
         (select count(*)::int from auth.refresh_tokens where user_id = person::text)
$$;

-- Permissions first, while Tia is still active everywhere: Bob, her other owner, tries.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000117b0');
select throws_ok(
  $$select identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a1')$$,
  '42501', null,
  'Given the owner of the tech''s other business, when they disable the tech in this business, then the database rejects it'
);
reset role;
select results_eq(
  $$select (select bool_and(m.active) from identity.memberships m
             where m.user_id = '00000000-0000-0000-0000-0000000117a1'),
           s.sessions, s.refresh_tokens
      from pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a1') s$$,
  $$values (true, 2, 3)$$,
  'Given the owner of the tech''s other business, when they disable the tech in this business, then the membership and sessions stay'
);

-- Olive disables every tech of Key Pro.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000117a0');
create temp table answers as select
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a1') as tia,
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a2') as dan,
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a3') as rae,
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a4') as gil,
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a5') as pat,
  identity.disable_member('00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a6') as ria;
reset role;

select results_eq(
  $$select m.active, s.sessions, s.refresh_tokens
      from identity.memberships m, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a1') s
     where m.business_id = '00000000-0000-0000-0000-00000001170a'
       and m.user_id = '00000000-0000-0000-0000-0000000117a1'$$,
  $$values (false, 2, 3)$$,
  'Given a tech also active in another business, when the owner disables them, then their membership in this business is not active and every session and refresh token of that person stays'
);

-- Tia's access token from before still lists both businesses; the database reads live.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000117a1', 'role', 'authenticated',
  'businesses', json_build_object(
    '00000000-0000-0000-0000-00000001170a', json_build_array('job.accept'),
    '00000000-0000-0000-0000-00000001170b', json_build_array('job.accept')))::text, true);
set local role authenticated;
create temp table tia_sees as select
  (select array_agg(name order by name) from identity.businesses) as businesses,
  (select count(*)::int from identity.memberships
    where business_id = '00000000-0000-0000-0000-00000001170a') as key_pro_members,
  (select count(*)::int from identity.memberships
    where business_id = '00000000-0000-0000-0000-00000001170b') as bob_locks_members,
  platform.can('00000000-0000-0000-0000-00000001170a', 'job.accept') as can_key_pro,
  platform.can('00000000-0000-0000-0000-00000001170b', 'job.accept') as can_bob_locks;
reset role;
-- "Old token" means her session and its refresh token are still there to use.
select results_eq(
  $$select t.businesses, t.key_pro_members, t.bob_locks_members > 0, t.can_key_pro, t.can_bob_locks,
           exists (select 1 from auth.refresh_tokens r
                    where r.token = 'tia-1' and r.session_id = '00000000-0000-0000-0000-0000000117f1')
      from tia_sees t$$,
  $$values (array['Bob Locks']::text[], 0, true, false, true, true)$$,
  'Given a tech also active in another business, when the owner disables them, then with their old token they read no rows of this business and still read the other business''s rows'
);

select results_eq(
  $$select a.tia ->> 'outcome', a.tia -> 'member' ->> 'business_id', a.tia -> 'member' ->> 'user_id',
           (a.tia -> 'member' ->> 'active')::boolean,
           (select i.deleted_at is not null from identity.invites i where i.token_hash = sha256('tia-link'))
      from answers a$$,
  $$values ('disabled', '00000000-0000-0000-0000-00000001170a', '00000000-0000-0000-0000-0000000117a1', false, true)$$,
  'Given a tech also active in another business, when the owner disables them, then the answer is the same as B29 (disabled, member not active) and the open invite for their phone in this business stops working'
);

select results_eq(
  $$select a.dan ->> 'outcome', s.sessions, s.refresh_tokens
      from answers a, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a2') s$$,
  $$values ('disabled', 0, 0)$$,
  'Given a tech whose only other membership is disabled, when the owner disables them, then every session and refresh token of that person is gone'
);

select results_eq(
  $$select a.rae ->> 'outcome', s.sessions, s.refresh_tokens
      from answers a, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a3') s$$,
  $$values ('disabled', 0, 0)$$,
  'Given a tech whose only other membership is removed, when the owner disables them, then every session and refresh token of that person is gone'
);

select results_eq(
  $$select a.gil ->> 'outcome', s.sessions, s.refresh_tokens
      from answers a, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a4') s$$,
  $$values ('disabled', 0, 0)$$,
  'Given a tech whose only other business is removed, when the owner disables them, then every session and refresh token of that person is gone'
);

select results_eq(
  $$select a.pat ->> 'outcome', s.sessions, s.refresh_tokens,
           (select i.deleted_at is null and i.used_at is null from identity.invites i
             where i.token_hash = sha256('pat-link'))
      from answers a, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a5') s$$,
  $$values ('disabled', 0, 0, true)$$,
  'Given a tech with only a pending invite to another business, when the owner disables them, then every session and refresh token of that person is gone'
);

select results_eq(
  $$select a.ria ->> 'outcome', s.sessions, s.refresh_tokens
      from answers a, pg_temp.sign_ins('00000000-0000-0000-0000-0000000117a6') s$$,
  $$values ('disabled', 0, 0)$$,
  'Given a tech whose only other membership has a removed role, when the owner disables them, then every session and refresh token of that person is gone'
);

-- Asked as the API, like the web login does.
set local role jovi_api;
create temp table tia_web_after as select identity.web_session_ends_at(
  '00000000-0000-0000-0000-0000000117f6', '00000000-0000-0000-0000-0000000117a1') as ends_at;
reset role;
select results_eq(
  $$select a.ends_at is not null, a.ends_at = w.ends_at from tia_web_after a, tia_web w$$,
  $$values (true, true)$$,
  'Given a tech also active in another business with a remembered web session, when the owner disables them, then identity.web_session_ends_at still answers its end time'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'identity.disable_member(uuid,uuid)', 'EXECUTE')),
  array['jovi_api'],
  'Given the disable function after this change, when its grants are checked, then only the API role can run it'
);

select * from finish();
rollback;
