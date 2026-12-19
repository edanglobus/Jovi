-- B111 acceptance: re-enable a disabled tech; disable checks permissions, not the role name.
-- Spec: agent-os/specs/2026-12-15-0600-re-enable-tech
-- The API calls identity.enable_member and identity.disable_member as jovi_api, with the caller's claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixtures, written as the database owner. Key Pro (A): owner Olive, techs Ann (disabled, 40%),
-- Abe (active), Tess (disabled, phone changes later), Rex (removed membership), Gus (removed person),
-- Dan (disabled), Pat (disabled, partner role holds business.manage), Hal (helper, job.accept),
-- Lea (lead: team.manage, not business.manage). Zed is a tech in A and B, disabled in both.
-- Bob Locks (B): owner Bob. C Locks (C): owner Cora, Tina has a role named technician with business.manage.

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003100', now()),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003101', now()),
  ('00000000-0000-0000-0000-0000000031a2', '+15550003102', now()),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003103', now()),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003104', now()),
  ('00000000-0000-0000-0000-0000000031a5', '+15550003105', now()),
  ('00000000-0000-0000-0000-0000000031a6', '+15550003106', now()),
  ('00000000-0000-0000-0000-0000000031a7', '+15550003107', now()),
  ('00000000-0000-0000-0000-0000000031a8', '+15550003108', now()),
  ('00000000-0000-0000-0000-0000000031a9', '+15550003109', now()),
  ('00000000-0000-0000-0000-0000000031aa', '+15550003110', now()),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003111', now()),
  ('00000000-0000-0000-0000-0000000031c0', '+15550003112', now()),
  ('00000000-0000-0000-0000-0000000031c1', '+15550003113', now()),
  ('00000000-0000-0000-0000-0000000031d0', '+15550003114', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003100', 'Olive'),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003101', 'Ann'),
  ('00000000-0000-0000-0000-0000000031a2', '+15550003102', 'Abe'),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003103', 'Tess'),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003104', 'Rex'),
  ('00000000-0000-0000-0000-0000000031a5', '+15550003105', 'Gus'),
  ('00000000-0000-0000-0000-0000000031a6', '+15550003106', 'Pat'),
  ('00000000-0000-0000-0000-0000000031a7', '+15550003107', 'Zed'),
  ('00000000-0000-0000-0000-0000000031a8', '+15550003108', 'Hal'),
  ('00000000-0000-0000-0000-0000000031a9', '+15550003109', 'Lea'),
  ('00000000-0000-0000-0000-0000000031aa', '+15550003110', 'Dan'),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003111', 'Bob'),
  ('00000000-0000-0000-0000-0000000031c0', '+15550003112', 'Cora'),
  ('00000000-0000-0000-0000-0000000031c1', '+15550003113', 'Tina'),
  ('00000000-0000-0000-0000-0000000031d0', '+15550003114', 'Cal');
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000031a5';
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000310a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000310b', 'Bob Locks', 'America/Chicago'),
  ('00000000-0000-0000-0000-00000000310c', 'C Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000031d1', '00000000-0000-0000-0000-00000000310a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000031d2', '00000000-0000-0000-0000-00000000310a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000031d3', '00000000-0000-0000-0000-00000000310a', 'partner', 'Partner'),
  ('00000000-0000-0000-0000-0000000031d4', '00000000-0000-0000-0000-00000000310a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000031d5', '00000000-0000-0000-0000-00000000310a', 'lead', 'Lead'),
  ('00000000-0000-0000-0000-0000000031e1', '00000000-0000-0000-0000-00000000310b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000031e2', '00000000-0000-0000-0000-00000000310b', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-00000000310c', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000031f2', '00000000-0000-0000-0000-00000000310c', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000310a'::uuid, '00000000-0000-0000-0000-0000000031d1'::uuid, key from identity.permissions
  union all select '00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031e1', key from identity.permissions
  union all select '00000000-0000-0000-0000-00000000310c', '00000000-0000-0000-0000-0000000031f1', key from identity.permissions
  union all select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031d2', 'job.accept'
  union all select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031d3', k from unnest(array['business.manage', 'job.accept']) k
  union all select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031d4', 'job.accept'
  union all select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031d5', k from unnest(array['team.manage', 'job.accept']) k
  union all select '00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031e2', 'job.accept'
  union all select '00000000-0000-0000-0000-00000000310c', '00000000-0000-0000-0000-0000000031f2', k from unnest(array['business.manage', 'job.accept']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a0', '00000000-0000-0000-0000-0000000031d1', null, true, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a1', '00000000-0000-0000-0000-0000000031d2', 40, false, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a2', '00000000-0000-0000-0000-0000000031d2', 30, true, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a3', '00000000-0000-0000-0000-0000000031d2', 25, false, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a4', '00000000-0000-0000-0000-0000000031d2', 30, false, now()),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a5', '00000000-0000-0000-0000-0000000031d2', 30, false, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a6', '00000000-0000-0000-0000-0000000031d3', 30, false, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a7', '00000000-0000-0000-0000-0000000031d2', 35, false, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a8', '00000000-0000-0000-0000-0000000031d4', 30, true, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a9', '00000000-0000-0000-0000-0000000031d5', 30, true, null),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031aa', '00000000-0000-0000-0000-0000000031d2', 30, false, null),
  ('00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031b0', '00000000-0000-0000-0000-0000000031e1', null, true, null),
  ('00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031a7', '00000000-0000-0000-0000-0000000031e2', 35, false, null),
  ('00000000-0000-0000-0000-00000000310c', '00000000-0000-0000-0000-0000000031c0', '00000000-0000-0000-0000-0000000031f1', null, true, null),
  ('00000000-0000-0000-0000-00000000310c', '00000000-0000-0000-0000-0000000031c1', '00000000-0000-0000-0000-0000000031f2', 30, true, null);

-- Ann, Zed, Abe and Hal are signed in somewhere.
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-000000003101', '00000000-0000-0000-0000-0000000031a1'),
  ('00000000-0000-0000-0000-000000003102', '00000000-0000-0000-0000-0000000031a7'),
  ('00000000-0000-0000-0000-000000003103', '00000000-0000-0000-0000-0000000031a2'),
  ('00000000-0000-0000-0000-000000003104', '00000000-0000-0000-0000-0000000031a8');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('ann-1', '00000000-0000-0000-0000-0000000031a1', '00000000-0000-0000-0000-000000003101'),
  ('zed-1', '00000000-0000-0000-0000-0000000031a7', '00000000-0000-0000-0000-000000003102'),
  ('abe-1', '00000000-0000-0000-0000-0000000031a2', '00000000-0000-0000-0000-000000003103'),
  ('hal-1', '00000000-0000-0000-0000-0000000031a8', '00000000-0000-0000-0000-000000003104');

-- Pia holds the partner role and is active.
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-0000000031ab', '+15550003990', now());
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000031ab', '+15550003990', 'Pia');
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active)
  values ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031ab', '00000000-0000-0000-0000-0000000031d3', 30, true);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.enable(business uuid, member uuid) returns jsonb language sql as $$
  select identity.enable_member(business, member)
$$;
create function pg_temp.audit_count(member uuid) returns int language sql as $$
  select count(*)::int from audit.log l join identity.memberships m on m.id = l.row_id
   where l.action = 'identity.memberships.update' and m.user_id = member
$$;

update auth.users set phone = '+15550003999' where id = '00000000-0000-0000-0000-0000000031a3';
update identity.users set phone = '+15550003999' where id = '00000000-0000-0000-0000-0000000031a3';

-- Olive re-enables Ann, Abe (already active), Tess (new phone), Rex, Gus, Cal, Pat and Zed (in A).
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
create temp table answers as select
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a1') as ann,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a2') as abe,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a3') as tess,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a4') as rex,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a5') as gus,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031d0') as cal,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a6') as pat,
  identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a7') as zed;
reset role;

select results_eq(
  $$select m.active, m.role_id, m.tech_percent::int, a.ann ->> 'outcome', (a.ann -> 'member' ->> 'active')::boolean,
           (select count(*)::int from identity.invites where business_id = '00000000-0000-0000-0000-00000000310a')
      from identity.memberships m, answers a where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a1'$$,
  $$values (true, '00000000-0000-0000-0000-0000000031d2'::uuid, 40, 'enabled', true, 0)$$,
  'Given a disabled tech at 40%, when the owner re-enables them, then the membership is active again with the same role and tech_percent 40, and no invite is made'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000031a1', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table ann_sees as select
  (select count(*)::int from identity.businesses) as businesses,
  platform.can('00000000-0000-0000-0000-00000000310a', 'job.accept') as can_accept;
reset role;
select results_eq($$select businesses, can_accept from ann_sees$$, $$values (1, true)$$,
  'Given a re-enabled tech, when they read the business''s rows with their token, then they get them again (live RLS)');

create function pg_temp.hook(person text) returns jsonb language sql as $$
  select identity.custom_access_token_hook(jsonb_build_object('user_id', person, 'authentication_method', 'otp',
    'claims', jsonb_build_object('iss', 'https://x.supabase.co/auth/v1', 'aud', 'authenticated', 'exp', 2000000000,
      'iat', 1999996400, 'sub', person, 'role', 'authenticated', 'aal', 'aal1', 'session_id', 's1',
      'email', '', 'phone', '', 'is_anonymous', false, 'app_metadata', '{}'::jsonb, 'user_metadata', '{}'::jsonb))) -> 'claims'
$$;
set local role supabase_auth_admin;
select is(pg_temp.hook('00000000-0000-0000-0000-0000000031a1') -> 'businesses', '{"00000000-0000-0000-0000-00000000310a":["job.accept"]}'::jsonb,
  'Given a re-enabled tech, when the access token hook builds their next token, then its claims list the business with the tech''s actions');
reset role;

select results_eq(
  $$select a.abe ->> 'outcome', (a.abe -> 'member' ->> 'active')::boolean, pg_temp.audit_count('00000000-0000-0000-0000-0000000031a2') from answers a$$,
  $$values ('enabled', true, 0)$$,
  'Given an active member, when the owner re-enables them, then the answer is the same member, nothing changes and no audit row is written'
);

select results_eq(
  $$select a.tess ->> 'outcome', m.active from answers a, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a3'$$,
  $$values ('enabled', true)$$,
  'Given a disabled tech whose phone changed while disabled, when the owner re-enables them, then the membership is active again (it follows the person, not the phone)'
);

select results_eq(
  $$select a.rex ->> 'outcome', a.gus ->> 'outcome', a.cal ->> 'outcome',
           (select m.active from identity.memberships m where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a4'),
           (select m.active from identity.memberships m where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a5'),
           (select count(*)::int from identity.memberships where user_id = '00000000-0000-0000-0000-0000000031d0')
      from answers a$$,
  $$values ('not_found', 'not_found', 'not_found', false, false, 0)$$,
  'Given a removed person, a removed membership or a person not in the business, when the owner re-enables them, then the answer is not found and nothing changes'
);

select results_eq(
  $$select a.pat ->> 'outcome', m.active from answers a, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a6'$$,
  $$values ('protected_member', false)$$,
  'Given a disabled member whose role holds `business.manage`, when the owner re-enables them, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select a.zed ->> 'outcome', (select m.active from identity.memberships m where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a7'),
           (select m.active from identity.memberships m where m.business_id = '00000000-0000-0000-0000-00000000310b' and m.user_id = '00000000-0000-0000-0000-0000000031a7') from answers a$$,
  $$values ('enabled', true, false)$$,
  'Given a tech who serves businesses A and B and is disabled in both, when the owner of A re-enables them, then only their A membership is active'
);

select results_eq(
  $$select (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000031a7'),
           (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000031a7')$$,
  $$values (1, 1)$$,
  'Given a disabled tech with sessions in another business, when the owner re-enables them, then those sessions stay'
);

select results_eq(
  $$select l.actor_user_id, l.business_id, l.before ->> 'active', l.after ->> 'active', pg_temp.audit_count('00000000-0000-0000-0000-0000000031a1')
      from audit.log l join identity.memberships m on m.id = l.row_id
     where l.action = 'identity.memberships.update' and m.user_id = '00000000-0000-0000-0000-0000000031a1'$$,
  $$values ('00000000-0000-0000-0000-0000000031a0'::uuid, '00000000-0000-0000-0000-00000000310a'::uuid, 'false', 'true', 1)$$,
  'Given an owner who re-enables a tech, when the audit log is read, then it has one update row on identity.memberships by the owner naming active, old false and new true'
);

-- Disable checks permissions ------------------------------------------------------------------
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
create temp table disable_answers as select
  identity.disable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a8') as helper,
  identity.disable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031ab') as partner;
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031c0');
create temp table disable_answers_c as select identity.disable_member('00000000-0000-0000-0000-00000000310c', '00000000-0000-0000-0000-0000000031c1') as named_tech;
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a9');
create temp table disable_answers_lead as select identity.disable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a9') as self;
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031b0');
create temp table disable_answers_b as select identity.disable_member('00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031b0') as self;
reset role;

select results_eq(
  $$select d.helper ->> 'outcome', m.active,
           (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000031a8'),
           (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000031a8')
      from disable_answers d, identity.memberships m where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a8'$$,
  $$values ('disabled', false, 0, 0)$$,
  'Given a member whose role is not `technician` and holds no `business.manage` (say a helper with `job.accept`), when the owner disables them, then the membership is not active and their sessions end'
);

select results_eq(
  $$select d.partner ->> 'outcome', m.active from disable_answers d, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031ab'$$,
  $$values ('protected_member', true)$$,
  'Given a member whose role holds `business.manage`, whatever its name, when the owner disables them, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select d.named_tech ->> 'outcome', m.active from disable_answers_c d, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310c' and m.user_id = '00000000-0000-0000-0000-0000000031c1'$$,
  $$values ('protected_member', true)$$,
  'Given a role named `technician` that was given `business.manage`, when the owner disables a member with it, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select d.self ->> 'outcome', m.active from disable_answers_lead d, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310a' and m.user_id = '00000000-0000-0000-0000-0000000031a9'$$,
  $$values ('protected_member', true)$$,
  'Given a caller with `team.manage` but not `business.manage`, when they disable themselves, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select d.self ->> 'outcome', m.active from disable_answers_b d, identity.memberships m
     where m.business_id = '00000000-0000-0000-0000-00000000310b' and m.user_id = '00000000-0000-0000-0000-0000000031b0'$$,
  $$values ('protected_member', true)$$,
  'Given the only owner of a business, when they disable themselves, then the answer is protected_member and they stay active'
);

-- Permissions ---------------------------------------------------------------------------------
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a2');
select throws_ok($$select identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031aa')$$, '42501', null,
  'Given a tech of the business, when they re-enable another tech, then the database rejects it');
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000031b0');
select throws_ok($$select identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031aa')$$, '42501', null,
  'Given an owner of another business, when they re-enable a tech of this one, then the database rejects it');
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000031aa');
select throws_ok($$select identity.enable_member('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031aa')$$, '42501', null,
  'Given a disabled tech, when they re-enable themselves, then the database rejects it (a disabled member has no actions there)');
reset role;

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'identity.enable_member(uuid,uuid)', 'EXECUTE')),
  array['jovi_api'],
  'Given the re-enable function, when its grants are checked, then only `jovi_api` may run it'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000031a0', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($$update identity.memberships set active = true$$, '42501', null,
  'Given the `authenticated` role, when it tries to update identity.memberships directly, then it is refused');
reset role;

select * from finish();
rollback;
