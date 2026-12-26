-- B03 acceptance: Tables and rules. Spec: agent-os/specs/2026-12-12-1540-db-baseline
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

select tables_are(
  'identity',
  array['businesses', 'users', 'memberships', 'roles', 'permissions', 'role_permissions', 'invites',
        'sms_codes', 'sms_verify_attempts', 'login_emails', 'email_codes', 'email_verify_attempts',
        'user_logins', 'reserved_usernames', 'login_attempts', 'erased_members',
        'deleted_accounts', 'closed_businesses', 'member_notes', 'time_off', 'outside_techs'],
  'Given the identity schema, when it is listed, then it has businesses, users, memberships, roles, permissions, role_permissions, invites, sms_codes, sms_verify_attempts, login_emails, email_codes, email_verify_attempts, user_logins, reserved_usernames, login_attempts, erased_members, deleted_accounts, closed_businesses, member_notes, time_off and outside_techs'
);

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'identity' and c.relkind = 'r' and not c.relrowsecurity),
  0,
  'Given any table in identity, when RLS is checked, then RLS is on'
);

select has_column('identity', t, c,
  format('Given a business table in identity, when its columns are checked, then it has id, business_id, created_at, updated_at and deleted_at (%s.%s)', t, c))
from unnest(array['memberships', 'roles', 'role_permissions']) t,
     unnest(array['id', 'business_id', 'created_at', 'updated_at', 'deleted_at']) c;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', '+15550000001', now()),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000002', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a1', '+15550000001', 'Ann'),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000002', 'Ben');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', '+15551110000', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000000b', 'B Locks', '+15552220000', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000be', '00000000-0000-0000-0000-00000000000b', 'technician', 'Tech');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae', 35);

-- Inserts don't fire the trigger, so an old updated_at stays until the update.
insert into identity.businesses (id, name, time_zone, updated_at) values
  ('00000000-0000-0000-0000-00000000000c', 'C Locks', 'UTC', '2020-01-01');
update identity.businesses set name = 'C Locks LLC'
  where id = '00000000-0000-0000-0000-00000000000c';
select ok(
  (select updated_at > '2020-01-01' from identity.businesses
    where id = '00000000-0000-0000-0000-00000000000c'),
  'Given a row, when it is updated, then updated_at moves forward'
);

select throws_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000b1', '5551234567', 'X')$$,
  '23514', null,
  'Given a phone that is not E.164, when a user or business is saved with it, then the database rejects it (user)'
);
select throws_ok(
  $$insert into identity.businesses (name, phone, time_zone) values ('C', '(555) 123-4567', 'UTC')$$,
  '23514', null,
  'Given a phone that is not E.164, when a user or business is saved with it, then the database rejects it (business)'
);

select throws_ok(
  $$insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
    ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000be', 101)$$,
  '23514', null,
  'Given a tech percent outside 0 to 100, when a membership is saved with it, then the database rejects it (101)'
);
select throws_ok(
  $$insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
    ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000be', -1)$$,
  '23514', null,
  'Given a tech percent outside 0 to 100, when a membership is saved with it, then the database rejects it (-1)'
);
select throws_ok(
  $$update identity.businesses set default_tech_percent = 101 where id = '00000000-0000-0000-0000-00000000000b'$$,
  '23514', null,
  'Given a tech percent outside 0 to 100, when a business default is saved with it, then the database rejects it'
);

select throws_ok(
  $$insert into identity.memberships (business_id, user_id, role_id) values
    ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae')$$,
  '23505', null,
  'Given a user with a membership in a business, when a second membership for the same business is added, then the database rejects it'
);

select lives_ok(
  $$insert into identity.memberships (business_id, user_id, role_id) values
    ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000be')$$,
  'Given a user with a membership in business A, when a membership in business B is added, then it is saved'
);

select throws_ok(
  $$insert into identity.memberships (business_id, user_id, role_id) values
    ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000be')$$,
  '23503', null,
  'Given a role of business B, when a membership in business A uses it, then the database rejects it'
);

select set_eq(
  'select key from identity.permissions',
  array[
    'job.create', 'job.add_own', 'job.assign', 'job.view_all', 'job.accept', 'job.update_status', 'job.close',
    'job.change_amount_after_close', 'job.cancel', 'customer.view', 'customer.edit', 'customer.erase',
    'balance.view_all', 'balance.view_own', 'settlement.manage', 'analytics.view_all', 'export.run', 'import.run',
    'team.manage', 'team.erase', 'business.manage'
  ],
  'Given the permission catalog, when it is read, then it holds every V0 action of the permission matrix'
);

-- B33 acceptance: one live phone per person. Spec: agent-os/specs/2026-12-13-0640-unique-user-phone
-- Relaxed by B132 (spec 2026-12-15-0510-login-without-sms, choice 6): the phone is contact only
-- in V0 and not verified, so two people may hold the same one. The B33 lines come back in V1.
insert into auth.users (id, phone, phone_confirmed_at) values
  -- Cal was removed, so B36 cleared their auth phone and the next person could verify the number.
  ('00000000-0000-0000-0000-0000000000c1', null, null),
  ('00000000-0000-0000-0000-0000000000c2', '+15550000032', now()),
  ('00000000-0000-0000-0000-0000000000c3', '+15550000031', now());
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000000c1', '+15550000031', 'Removed Cal', now());

select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000c2', '+15550000001', 'Copy')$$,
  'Given a live user with a contact phone, when another user is saved with the same phone, then it is saved (B132 choice 6)'
);
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000c3', '+15550000031', 'New Cal')$$,
  'Given a removed user with a phone, when a new user is saved with the same phone, then it is saved'
);
select lives_ok(
  $$update identity.users set phone = '+15550000001' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'Given a live user with a contact phone, when a second user is changed to that phone, then it is saved (B132 choice 6)'
);

select * from finish();
rollback;
