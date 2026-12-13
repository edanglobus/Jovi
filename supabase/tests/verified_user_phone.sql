-- B36 acceptance: user phone = verified auth phone. Spec: agent-os/specs/2026-12-13-1700-verified-user-phone
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures, written as the database owner. Supabase keeps auth phones without the plus.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1', '+15550000041', now()),
  ('00000000-0000-0000-0000-0000000000d2', '15550000042', now()),
  ('00000000-0000-0000-0000-0000000000d3', '+15550000043', now()),
  ('00000000-0000-0000-0000-0000000000d4', '+15550000044', null),
  ('00000000-0000-0000-0000-0000000000d5', '+15550000045', now()),
  ('00000000-0000-0000-0000-0000000000d6', '+15550000046', now()),
  ('00000000-0000-0000-0000-0000000000d7', '+15550000047', now()),
  ('00000000-0000-0000-0000-0000000000d8', null, null),
  ('00000000-0000-0000-0000-0000000000d9', '+15550000049', now());
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000d7',
   '{"phone": "15550000047"}', 'phone');

-- Saving a user

select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d1', '+15550000041', 'Dan')$$,
  'Given an auth user with a verified phone, when an identity user is saved with that phone, then it is saved'
);
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d2', '+15550000042', 'Dee')$$,
  'Given an auth user stored by Supabase without the plus, when an identity user is saved with the same number in E.164, then it is saved'
);
select throws_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d3', '+15550000099', 'Dov')$$,
  '23514', 'phone must be the verified login phone',
  'Given an auth user with a verified phone, when an identity user is saved with another phone, then the database rejects it'
);
select throws_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d4', '+15550000044', 'Dina')$$,
  '23514', 'phone must be the verified login phone',
  'Given an auth user whose phone is not verified, when an identity user is saved with that phone, then the database rejects it'
);

insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000d5', '+15550000045', 'Dora'),
  ('00000000-0000-0000-0000-0000000000d6', '+15550000046', 'Dirk'),
  ('00000000-0000-0000-0000-0000000000d7', '+15550000047', 'Dana'),
  ('00000000-0000-0000-0000-0000000000d9', '+15550000049', 'Duke');

select throws_ok(
  $$update identity.users set phone = '+15550000098' where id = '00000000-0000-0000-0000-0000000000d5'$$,
  '23514', 'phone must be the verified login phone',
  'Given a live identity user, when their phone is changed to one their auth user never verified, then the database rejects it'
);
select lives_ok(
  $$update identity.users set name = 'Dora Lee' where id = '00000000-0000-0000-0000-0000000000d5'$$,
  'Given a live identity user, when their name changes, then it is saved'
);

-- Following the auth phone

update auth.users set phone = '15550000055', phone_confirmed_at = now()
  where id = '00000000-0000-0000-0000-0000000000d5';
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000000d5'),
  '+15550000055',
  'Given a live identity user, when their auth user verifies a new phone, then the identity user gets the new phone'
);

update auth.users set phone = '15550000056', phone_confirmed_at = null
  where id = '00000000-0000-0000-0000-0000000000d5';
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000000d5'),
  '+15550000055',
  'Given an auth user whose new phone is not verified yet, when it is saved, then the identity user keeps the old phone'
);

update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d6';
update auth.users set phone = '15550000066', phone_confirmed_at = now()
  where id = '00000000-0000-0000-0000-0000000000d6';
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000000d6'),
  '+15550000046',
  'Given a removed identity user, when their auth user gets a new phone, then the removed row keeps its phone'
);

-- Removing a person

update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d7';
select ok(
  (select phone is null and phone_confirmed_at is null from auth.users
    where id = '00000000-0000-0000-0000-0000000000d7'),
  'Given a live identity user, when they are removed, then their auth user has no phone and no verified time'
);

select is(
  (select count(*)::int from auth.identities
    where user_id = '00000000-0000-0000-0000-0000000000d7' and provider = 'phone'),
  0,
  'Given a live identity user, when they are removed, then their phone login is gone'
);

update auth.users set phone = '15550000047', phone_confirmed_at = now()
  where id = '00000000-0000-0000-0000-0000000000d8';
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d8', '+15550000047', 'Nia')$$,
  'Given a removed person whose auth phone was cleared, when a new person signs up with that phone and is saved, then it is saved'
);

update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d9';
select throws_ok(
  $$update identity.users set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d9'$$,
  '23514', 'phone must be the verified login phone',
  'Given a removed identity user whose auth phone was cleared, when they are restored, then the database rejects it until the phone is verified again'
);

update auth.users set phone = '15550000049', phone_confirmed_at = now()
  where id = '00000000-0000-0000-0000-0000000000d9';
select lives_ok(
  $$update identity.users set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d9'$$,
  'Given a removed identity user whose phone is verified again, when they are restored, then it is saved'
);

-- Permissions

select is(
  (select coalesce(array_agg(format('%s %s', p.oid::regprocedure, r) order by 1), '{}')
     from pg_proc p
    cross join (values ('authenticated'), ('anon')) roles(r)
    where p.oid in ('identity.e164_of_auth_phone(text)'::regprocedure,
                    'identity.check_user_phone()'::regprocedure,
                    'identity.follow_auth_phone()'::regprocedure,
                    'identity.clear_auth_phone()'::regprocedure)
      and has_function_privilege(r, p.oid, 'EXECUTE')),
  '{}'::text[],
  'Given the phone sync functions, when their grants are checked, then signed-in users and anon cannot run them'
);

select * from finish();
rollback;
