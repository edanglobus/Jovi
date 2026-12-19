-- B36 acceptance: user phone = verified auth phone. Spec: agent-os/specs/2026-12-13-1700-verified-user-phone
-- Relaxed by B132 (spec 2026-12-15-0510-login-without-sms, choice 6, migration
-- 20261219183100_contact_phone_only): in V0 the phone is a contact phone the person types, never
-- verified, so it no longer has to match, follow or clear the auth phone. Each B36 line below
-- states the V0 rule instead; the B36 rules come back for verified phones with SMS login (V1).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Supabase keeps auth phones without the plus.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1', '+15550000041', now()),
  ('00000000-0000-0000-0000-0000000000d2', '15550000042', now()),
  ('00000000-0000-0000-0000-0000000000d3', '+15550000043', now()),
  ('00000000-0000-0000-0000-0000000000d4', '+15550000044', null),
  ('00000000-0000-0000-0000-0000000000d5', '+15550000045', now()),
  ('00000000-0000-0000-0000-0000000000d6', '+15550000046', now()),
  ('00000000-0000-0000-0000-0000000000d7', '+15550000047', now()),
  ('00000000-0000-0000-0000-0000000000d8', null, null);
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000d7',
   '{"phone": "15550000047"}', 'phone');

-- Saving a user

select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d1', '+15550000041', 'Dan')$$,
  'Given an auth user with a verified phone, when an identity user is saved with that phone, then it is saved'
);
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d3', '+15550000099', 'Dov')$$,
  'Given an auth user with a verified phone, when an identity user is saved with another contact phone, then it is saved (B132)'
);
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d4', '+15550000044', 'Dina')$$,
  'Given an auth user whose phone is not verified, when an identity user is saved with that phone, then it is saved (B132)'
);
select lives_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d8', null, 'Nia')$$,
  'Given an auth user with no phone, when an identity user is saved with no phone, then it is saved (B132)'
);
select throws_ok(
  $$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000000d2', '5550000042', 'Dee')$$,
  '23514', null,
  'Given a contact phone not in E.164, when an identity user is saved with it, then the database rejects it'
);

insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000d5', '+15550000045', 'Dora'),
  ('00000000-0000-0000-0000-0000000000d6', '+15550000046', 'Dirk'),
  ('00000000-0000-0000-0000-0000000000d7', '+15550000047', 'Dana');

select lives_ok(
  $$update identity.users set phone = '+15550000098' where id = '00000000-0000-0000-0000-0000000000d5'$$,
  'Given a live identity user, when their contact phone is changed to one their auth user never verified, then it is saved (B132)'
);

-- The auth phone no longer flows in

update auth.users set phone = '15550000055', phone_confirmed_at = now()
  where id = '00000000-0000-0000-0000-0000000000d5';
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000000d5'),
  '+15550000098',
  'Given a live identity user, when their auth user verifies a new phone, then the identity user keeps the contact phone they saved (B132)'
);

-- Removing a person no longer touches Supabase Auth

update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d7';
select ok(
  (select phone_confirmed_at is not null and ltrim(phone, '+') = '15550000047' from auth.users
    where id = '00000000-0000-0000-0000-0000000000d7'),
  'Given a live identity user, when they are removed, then their auth user is left as it was (B132: no SMS login to free in V0)'
);
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000000d7'),
  '+15550000047',
  'Given a live identity user, when they are removed, then the removed row keeps its phone (history)'
);
select lives_ok(
  $$update identity.users set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d7'$$,
  'Given a removed identity user, when they are restored, then it is saved (B132)'
);

-- Permissions

select is(
  (select coalesce(array_agg(format('%s %s', p.oid::regprocedure, r) order by 1), '{}')
     from pg_proc p
    cross join (values ('authenticated'), ('anon')) roles(r)
    where p.oid = 'identity.e164_of_auth_phone(text)'::regprocedure
      and has_function_privilege(r, p.oid, 'EXECUTE')),
  '{}'::text[],
  'Given the phone helper function, when its grants are checked, then signed-in users and anon cannot run it'
);
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'identity'
      and p.proname in ('check_user_phone', 'follow_auth_phone', 'clear_auth_phone')),
  0,
  'Given V0, when the phone sync functions are looked up, then they are gone (B132 choice 6)'
);

select * from finish();
rollback;
