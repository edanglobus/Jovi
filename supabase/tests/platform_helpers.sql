-- B03 and B34 acceptance: Helpers. Specs: agent-os/specs/2026-12-12-1540-db-baseline,
-- agent-os/specs/2026-12-13-1135-many-businesses
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures. Max is the owner of A, a tech in C (active) and a tech in D (disabled).
-- Business E is soft-deleted, Max is still a member there. Bob owns B; Max is not in B.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a4', '+15550000014', now()),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a4', '+15550000014', 'Max'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', 'Bob');
insert into identity.businesses (id, name, time_zone, deleted_at) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000b', 'B Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000c', 'C Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000d', 'D Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000e', 'E Locks', 'America/New_York', now());
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000bd', '00000000-0000-0000-0000-00000000000b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000ce', '00000000-0000-0000-0000-00000000000c', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000de', '00000000-0000-0000-0000-00000000000d', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-00000000000e', 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ad', 'team.manage'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000bd', 'team.manage'),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000ce', 'job.accept'),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000de', 'job.accept'),
  ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000000ee', 'job.accept');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ad', true),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000bd', true),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ce', true),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000de', false),
  ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ee', true);

-- As Max. The claims also name business B and keys he does not hold: they must not count.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a4',
  'business_id', '00000000-0000-0000-0000-00000000000b',
  'permissions', json_build_array('team.manage', 'job.create'),
  'businesses', json_build_object('00000000-0000-0000-0000-00000000000b', json_build_array('team.manage'))
)::text, true);
set local role authenticated;

select is(platform.current_user_id(), '00000000-0000-0000-0000-0000000000a4'::uuid,
  'Given a token with a sub claim, when current_user_id() runs, then it returns that user id');
select set_eq('select unnest(platform.my_business_ids())',
  array['00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c']::uuid[],
  'Given a person with active memberships in two live businesses, when my_business_ids() runs, then it returns both and no other');
select is(platform.can('00000000-0000-0000-0000-00000000000c', 'job.accept'), true,
  'Given a person whose role in a business holds a key, when can(business, key) runs, then it is true');
select is(platform.can('00000000-0000-0000-0000-00000000000c', 'team.manage'), false,
  'Given a person whose role in a business lacks a key, when can(business, key) runs, then it is false');
select is(platform.can('00000000-0000-0000-0000-00000000000a', 'job.accept'), false,
  'Given a person who holds a key only in another business, when can(business, key) runs for this business, then it is false');
select is(platform.can('00000000-0000-0000-0000-00000000000b', 'team.manage'), false,
  'Given a token whose claims name a business and keys the person does not hold, when the helpers run, then they ignore the claims (can)');
select is(platform.can('00000000-0000-0000-0000-00000000000a', 'job.create'), false,
  'Given a token whose claims name a business and keys the person does not hold, when the helpers run, then they ignore the claims (keys)');
-- Disabled membership (D) and soft-deleted business (E) count as no membership.
select is(platform.can('00000000-0000-0000-0000-00000000000d', 'job.accept')
       or platform.can('00000000-0000-0000-0000-00000000000e', 'job.accept'), false,
  'Given a disabled membership or a soft-deleted business, when can(business, key) runs, then it is false');

select set_config('request.jwt.claims',
  '{"businesses":{"00000000-0000-0000-0000-00000000000a":["team.manage"]}}', true);
select is(coalesce(cardinality(platform.my_business_ids()), 0), 0,
  'Given a token without a sub claim, when the helpers run, then they return no business and false (my_business_ids)');
select is(platform.can('00000000-0000-0000-0000-00000000000a', 'team.manage'), false,
  'Given a token without a sub claim, when the helpers run, then they return no business and false (can)');
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select platform.my_business_ids()', '42501', null,
  'Given a token without a sub claim, when the helpers run, then they return no business and false (anon may not run my_business_ids)');
select throws_ok($$select platform.can('00000000-0000-0000-0000-00000000000a', 'team.manage')$$, '42501', null,
  'Given a token without a sub claim, when the helpers run, then they return no business and false (anon may not run can)');
reset role;

select * from finish();
rollback;
