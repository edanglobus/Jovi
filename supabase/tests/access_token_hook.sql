-- B04 and B34 acceptance: Access token hook. Specs: agent-os/specs/2026-12-12-1915-auth-middleware,
-- agent-os/specs/2026-12-13-1135-many-businesses
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures. Business A (live) with owner Olive, tech Ann, disabled tech Dee, removed tech Rae,
-- and Max who owns A and is a tech in C. Business Z is soft-deleted, with tech Zed. Vic's role is removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', now()),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', now()),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', now()),
  ('00000000-0000-0000-0000-0000000000a3', '+15550000013', now()),
  ('00000000-0000-0000-0000-0000000000a4', '+15550000014', now()),
  ('00000000-0000-0000-0000-0000000000a5', '+15550000015', now()),
  ('00000000-0000-0000-0000-0000000000a6', '+15550000016', now()),
  ('00000000-0000-0000-0000-0000000000a7', '+15550000017', now()),
  ('00000000-0000-0000-0000-0000000000a8', '+15550000018', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', 'Ann'),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', 'Dee'),
  ('00000000-0000-0000-0000-0000000000a3', '+15550000013', 'Rae'),
  ('00000000-0000-0000-0000-0000000000a4', '+15550000014', 'Max'),
  ('00000000-0000-0000-0000-0000000000a5', '+15550000015', 'Zed'),
  ('00000000-0000-0000-0000-0000000000a6', '+15550000016', 'Vic'),
  ('00000000-0000-0000-0000-0000000000a7', '+15550000017', 'Nell');
-- Gus left: his user row is removed, his membership was not cleaned up.
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000000a8', '+15550000018', 'Gus', now());
insert into identity.businesses (id, name, time_zone, deleted_at) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000c', 'C Locks', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000000000f', 'Z Locks', 'America/New_York', now());
insert into identity.roles (id, business_id, key, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech', null),
  ('00000000-0000-0000-0000-0000000000af', '00000000-0000-0000-0000-00000000000a', 'helper', 'Helper', now()),
  ('00000000-0000-0000-0000-0000000000ce', '00000000-0000-0000-0000-00000000000c', 'technician', 'Tech', null),
  ('00000000-0000-0000-0000-0000000000fe', '00000000-0000-0000-0000-00000000000f', 'technician', 'Tech', null);
insert into identity.role_permissions (business_id, role_id, permission_key, deleted_at) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ad', 'team.manage', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ad', 'job.create', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ad', 'export.run', now()),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ae', 'job.accept', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000af', 'job.accept', null),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000ce', 'job.accept', null),
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000fe', 'job.accept', null);
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ad', null, true, null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae', 35, true, null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ae', 35, false, null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ae', 35, true, now()),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ad', null, true, null),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ce', 35, true, null),
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000fe', 35, true, null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000af', 35, true, null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000ae', 35, true, null);

-- What Supabase Auth sends: the user id and the claims it is about to sign.
create function pg_temp.claims(user_id text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
      'iss', 'https://x.supabase.co/auth/v1', 'aud', 'authenticated', 'exp', 2000000000,
      'iat', 1999996400, 'sub', user_id, 'role', 'authenticated', 'aal', 'aal1',
      'session_id', 's1', 'email', '', 'phone', '15550000011', 'is_anonymous', false,
      'app_metadata', '{}'::jsonb, 'user_metadata', '{}'::jsonb) || extra
$$;
create function pg_temp.hook(user_id text, extra jsonb default '{}') returns jsonb language sql as $$
  select identity.custom_access_token_hook(jsonb_build_object(
    'user_id', user_id, 'authentication_method', 'otp',
    'claims', pg_temp.claims(user_id, extra))) -> 'claims'
$$;

set local role supabase_auth_admin;

select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a4') -> 'businesses',
  '{"00000000-0000-0000-0000-00000000000a":["job.create","team.manage"],"00000000-0000-0000-0000-00000000000c":["job.accept"]}'::jsonb,
  'Given a user with active memberships in two live businesses, when a token is issued, then it carries both businesses, each with its own role''s permission keys');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a0') -> 'businesses',
  '{"00000000-0000-0000-0000-00000000000a":["job.create","team.manage"]}'::jsonb,
  'Given a role permission that is soft-deleted, when a token is issued, then that key is not in the business''s permissions');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a2') -> 'businesses', '{}'::jsonb,
  'Given a disabled membership, when a token is issued, then that business is not in the token');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a3') -> 'businesses', '{}'::jsonb,
  'Given a soft-deleted membership, when a token is issued, then that business is not in the token');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a5') -> 'businesses', '{}'::jsonb,
  'Given a membership in a soft-deleted business, when a token is issued, then that business is not in the token');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a6') -> 'businesses', '{}'::jsonb,
  'Given a membership whose role is soft-deleted, when a token is issued, then that business is not in the token');
select is(pg_temp.hook('00000000-0000-0000-0000-0000000000a8') -> 'businesses', '{}'::jsonb,
  'Given a user whose own row is soft-deleted, when a token is issued, then it has no businesses');
select is(
  (select jsonb_build_object('b', c -> 'businesses', 'old', c ?| array['business_id', 'permissions'])
     from pg_temp.hook('00000000-0000-0000-0000-0000000000a7',
       '{"businesses":{"00000000-0000-0000-0000-00000000000a":["team.manage"]},"business_id":"00000000-0000-0000-0000-00000000000a","permissions":["team.manage"]}') c),
  '{"b":{},"old":false}'::jsonb,
  'Given incoming claims that already hold businesses, a business_id or permissions, when the user has no membership, then the token has none of them');
select is(
  pg_temp.hook('00000000-0000-0000-0000-0000000000a1',
    '{"user_metadata":{"businesses":{"00000000-0000-0000-0000-00000000000c":["team.manage"]},"business_id":"00000000-0000-0000-0000-00000000000c"}}') -> 'businesses',
  '{"00000000-0000-0000-0000-00000000000a":["job.accept"]}'::jsonb,
  'Given user_metadata that names a business, when a token is issued, then the businesses come only from memberships');
select is(
  pg_temp.hook('00000000-0000-0000-0000-0000000000a1') - 'businesses',
  pg_temp.claims('00000000-0000-0000-0000-0000000000a1'),
  'Given any token, when the hook runs, then every other claim is kept unchanged');

reset role;
set local role authenticated;
select throws_ok(
  $$ select identity.custom_access_token_hook('{"user_id":"00000000-0000-0000-0000-0000000000a0","claims":{}}') $$,
  '42501', null,
  'Given the authenticated or anon role, when they call the hook, then they are denied (authenticated)');
reset role;
set local role anon;
select throws_ok(
  $$ select identity.custom_access_token_hook('{"user_id":"00000000-0000-0000-0000-0000000000a0","claims":{}}') $$,
  '42501', null,
  'Given the authenticated or anon role, when they call the hook, then they are denied (anon)');
reset role;

-- The hook must not lose the claims Supabase requires (its docs list them).
select ok(
  pg_temp.hook('00000000-0000-0000-0000-0000000000a1') ?& array['iss', 'aud', 'exp', 'iat', 'sub',
    'role', 'aal', 'session_id', 'email', 'phone', 'is_anonymous'],
  'Given any token, when the hook runs, then every other claim is kept unchanged (required claims)');

select * from finish();
rollback;
