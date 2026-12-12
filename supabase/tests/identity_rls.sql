-- B03 acceptance: Permissions (business isolation). Spec: agent-os/specs/2026-12-12-1540-db-baseline
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Fixtures, written as the database owner. Business A: owner Olive, techs Ann and Al.
-- Business B: owner Bob, tech Ben.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011'),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020'),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000021');
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', 'Ann'),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', 'Al'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', 'Bob'),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000021', 'Ben');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', '+15551110000', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000000b', 'B Locks', '+15552220000', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000bd', '00000000-0000-0000-0000-00000000000b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000be', '00000000-0000-0000-0000-00000000000b', 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ad', 'team.manage'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ae', 'job.accept'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000bd', 'team.manage');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ad', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae', 35),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ae', 40),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000bd', null),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000be', 35);

-- As tech Ann of business A.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["job.accept"]}',
  true);
set local role authenticated;

select results_eq('select id from identity.businesses',
  array['00000000-0000-0000-0000-00000000000a'::uuid],
  'Given users of business A and B, when user A reads businesses, then they get only business A');
select is((select count(*)::int from identity.roles where business_id <> '00000000-0000-0000-0000-00000000000a'), 0,
  'Given users of business A and B, when user A reads roles, then they get only rows of business A');
select is((select count(*)::int from identity.roles), 2,
  'Given users of business A and B, when user A reads roles, then they get the roles of business A');
select is((select count(*)::int from identity.role_permissions where business_id <> '00000000-0000-0000-0000-00000000000a'), 0,
  'Given users of business A and B, when user A reads role_permissions, then they get only rows of business A');
select results_eq('select user_id from identity.memberships',
  array['00000000-0000-0000-0000-0000000000a1'::uuid],
  'Given a tech of business A, when they read memberships, then they get only their own');
select results_eq('select id from identity.users',
  array['00000000-0000-0000-0000-0000000000a1'::uuid],
  'Given a tech, when they read users, then they get only themselves');

select throws_ok($$insert into identity.roles (business_id, key, name) values ('00000000-0000-0000-0000-00000000000a', 'x', 'X')$$,
  '42501', null,
  'Given a signed-in user, when they insert in identity, then they are denied');
select throws_ok($$update identity.businesses set name = 'Mine'$$,
  '42501', null,
  'Given a signed-in user, when they update in identity, then they are denied');
select throws_ok($$delete from identity.memberships$$,
  '42501', null,
  'Given a signed-in user, when they delete in identity, then they are denied');

-- As owner Olive of business A.
reset role;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a0","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["team.manage"]}',
  true);
set local role authenticated;

select set_eq('select user_id from identity.memberships',
  array['00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[],
  'Given an owner of business A, when they read memberships, then they get every membership of business A');
select set_eq('select id from identity.users',
  array['00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[],
  'Given an owner of business A, when they read users, then they get the users of business A and not a user only in business B');

-- A signed-in token with no business claim.
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;

select is((select count(*)::int from identity.businesses), 0,
  'Given a token without a business_id claim, when it reads businesses, then it gets no rows');
select is((select count(*)::int from identity.memberships), 0,
  'Given a token without a business_id claim, when it reads memberships, then it gets no rows');
select is((select count(*)::int from identity.roles) + (select count(*)::int from identity.role_permissions), 0,
  'Given a token without a business_id claim, when it reads roles and role_permissions, then it gets no rows');

-- Not signed in.
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;

select throws_ok('select * from identity.businesses', '42501', null,
  'Given the anon role, when it reads businesses, then it is denied');
select throws_ok('select * from identity.users', '42501', null,
  'Given the anon role, when it reads users, then it is denied');
select throws_ok('select * from identity.memberships', '42501', null,
  'Given the anon role, when it reads memberships, then it is denied');
select throws_ok('select * from identity.roles', '42501', null,
  'Given the anon role, when it reads roles, then it is denied');
select throws_ok('select * from identity.permissions', '42501', null,
  'Given the anon role, when it reads permissions, then it is denied');

reset role;
select * from finish();
rollback;
