-- B03 and B34 acceptance: Permissions (business isolation). Specs: agent-os/specs/2026-12-12-1540-db-baseline,
-- agent-os/specs/2026-12-13-1135-many-businesses
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Fixtures, written as the database owner. Business A: owner Olive, techs Ann and Al.
-- Business B: owner Bob, tech Ben.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', now()),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', now()),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', now()),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', now()),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000021', now());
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

-- A removed membership in business A: tech Rae.
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-0000000000a3', '+15550000013', now());
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000a3', '+15550000013', 'Rae');
insert into identity.memberships (business_id, user_id, role_id, tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ae', 35, now());

-- As tech Ann of business A.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["job.accept"]}',
  true);
set local role authenticated;

select results_eq('select id from identity.businesses',
  array['00000000-0000-0000-0000-00000000000a'::uuid],
  'Given users of business A and B, when user A reads businesses, then they get only business A');
select is((select count(*)::int from identity.roles where business_id <> '00000000-0000-0000-0000-00000000000a'), 0,
  'Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A (no roles of B)');
select is((select count(*)::int from identity.roles), 2,
  'Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A (roles of A)');
select is((select count(*)::int from identity.role_permissions where business_id <> '00000000-0000-0000-0000-00000000000a'), 0,
  'Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A (no role_permissions of B)');
select is((select count(*)::int from identity.role_permissions), 2,
  'Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A (role_permissions of A)');
select is((select count(*)::int from identity.memberships where business_id <> '00000000-0000-0000-0000-00000000000a'), 0,
  'Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A (no memberships of B)');
select results_eq('select user_id from identity.memberships',
  array['00000000-0000-0000-0000-0000000000a1'::uuid],
  'Given a tech of business A, when they read memberships, then they get only their own');
select results_eq('select id from identity.users',
  array['00000000-0000-0000-0000-0000000000a1'::uuid],
  'Given a tech, when they read users, then they get only themselves');

select throws_ok($$insert into identity.roles (business_id, key, name) values ('00000000-0000-0000-0000-00000000000a', 'x', 'X')$$,
  '42501', null,
  'Given a signed-in user, when they insert, update or delete in identity, then they are denied (insert)');
select throws_ok($$update identity.businesses set name = 'Mine'$$,
  '42501', null,
  'Given a signed-in user, when they insert, update or delete in identity, then they are denied (update)');
select throws_ok($$delete from identity.memberships$$,
  '42501', null,
  'Given a signed-in user, when they insert, update or delete in identity, then they are denied (delete)');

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

select is((select count(*)::int from identity.memberships where user_id = '00000000-0000-0000-0000-0000000000a3')
  + (select count(*)::int from identity.users where id = '00000000-0000-0000-0000-0000000000a3'), 0,
  'Given a soft-deleted membership, when the owner reads memberships and users, then that membership and its user are hidden');

-- Many businesses (B34): Olive owns A and is also a tech in C. Cal is a tech only in C.
reset role;
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-0000000000c1', '+15550000031', now());
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000c1', '+15550000031', 'Cal');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000c', 'C Locks', '+15553330000', 'America/Denver');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ce', '00000000-0000-0000-0000-00000000000c', 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000ce', 'job.accept');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ce', 35),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000ce', 35);

-- Olive's token claims only business A (an old token): rows come from memberships, not claims.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a0","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["team.manage"]}',
  true);
set local role authenticated;

select is(
  (select jsonb_build_object(
     'businesses', (select jsonb_agg(id order by id) from identity.businesses),
     'roles', (select jsonb_agg(distinct business_id order by business_id) from identity.roles),
     'role_permissions', (select jsonb_agg(distinct business_id order by business_id) from identity.role_permissions))),
  jsonb_build_object(
     'businesses', '["00000000-0000-0000-0000-00000000000a","00000000-0000-0000-0000-00000000000c"]'::jsonb,
     'roles', '["00000000-0000-0000-0000-00000000000a","00000000-0000-0000-0000-00000000000c"]'::jsonb,
     'role_permissions', '["00000000-0000-0000-0000-00000000000a","00000000-0000-0000-0000-00000000000c"]'::jsonb),
  'Given a person in businesses A and C, when they read businesses, roles and role_permissions, then they get rows of A and C and none of B');
select set_eq('select business_id, user_id from identity.memberships',
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000a0'::uuid),
           ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1'),
           ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2'),
           ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a0')$$,
  'Given a person who manages the team in A and is a tech in C, when they read memberships, then they get every membership of A and only their own in C');
select set_eq('select id from identity.users',
  array['00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[],
  'Given a person who manages the team in A and is a tech in C, when they read users, then they get the users of A and not a user only in C');

reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000000c' and user_id = '00000000-0000-0000-0000-0000000000a0';
set local role authenticated;
select is(
  (select jsonb_build_object(
     'businesses', (select jsonb_agg(id order by id) from identity.businesses),
     'memberships', (select jsonb_agg(distinct business_id order by business_id) from identity.memberships),
     'roles', (select jsonb_agg(distinct business_id order by business_id) from identity.roles))),
  jsonb_build_object(
     'businesses', '["00000000-0000-0000-0000-00000000000a"]'::jsonb,
     'memberships', '["00000000-0000-0000-0000-00000000000a"]'::jsonb,
     'roles', '["00000000-0000-0000-0000-00000000000a"]'::jsonb),
  'Given a person whose membership in C is disabled, when they read business tables, then rows of C are gone at once and rows of A stay');

-- Rae: signed in, her only membership is removed. Her token still names business A.
reset role;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a3","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["team.manage"],"businesses":{"00000000-0000-0000-0000-00000000000a":["team.manage"]}}',
  true);
set local role authenticated;

select is((select count(*)::int from identity.businesses), 0,
  'Given a signed-in user with no active membership, when they read any identity table, then they get no business rows (businesses)');
select is((select count(*)::int from identity.memberships), 0,
  'Given a signed-in user with no active membership, when they read any identity table, then they get no business rows (memberships)');
select is((select count(*)::int from identity.roles) + (select count(*)::int from identity.role_permissions), 0,
  'Given a signed-in user with no active membership, when they read any identity table, then they get no business rows (roles, role_permissions)');

-- Not signed in.
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;

select throws_ok('select * from identity.businesses', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (businesses)');
select throws_ok('select * from identity.users', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (users)');
select throws_ok('select * from identity.memberships', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (memberships)');
select throws_ok('select * from identity.roles', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (roles)');
select throws_ok('select * from identity.role_permissions', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (role_permissions)');
select throws_ok('select * from identity.permissions', '42501', null,
  'Given the anon role, when it reads any identity table, then it is denied (permissions)');

reset role;
select * from finish();
rollback;
