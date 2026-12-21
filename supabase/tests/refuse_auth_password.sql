-- B37 acceptance: Supabase Auth never keeps a usable password. Its own random hash on a new user is
-- blanked, and setting a password later is refused. Spec: agent-os/specs/2026-12-15-0510-login-without-sms
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Run as the real caller. On hosted Supabase the Auth role owns auth.users; the test stub needs
-- these grants to stand in for that.
grant usage on schema auth to supabase_auth_admin;
grant select, insert, update on auth.users to supabase_auth_admin;
set local role supabase_auth_admin;

select lives_ok(
  $$insert into auth.users (id, phone, encrypted_password)
    values ('00000000-0000-0000-0000-0000000000b0', '+15550000090', '$2a$10$randomhashfromgotrue')$$,
  'Supabase Auth can make a user even though it sends its own random password hash'
);
select is(
  (select encrypted_password from auth.users where id = '00000000-0000-0000-0000-0000000000b0'),
  '',
  'the hash is blanked, so Supabase Auth holds no usable password'
);
select lives_ok(
  $$insert into auth.users (id, phone, encrypted_password)
    values ('00000000-0000-0000-0000-0000000000b1', '+15550000091', null)$$,
  'a user made with no password at all still works'
);
select throws_ok(
  $$update auth.users set encrypted_password = '$2a$10$chosenbyclient'
    where id = '00000000-0000-0000-0000-0000000000b0'$$,
  '42501',
  'passwords are kept by the Jovi API, not Supabase Auth',
  'setting a password later is still refused'
);
select lives_ok(
  $$update auth.users set encrypted_password = '' where id = '00000000-0000-0000-0000-0000000000b0'$$,
  'clearing it stays allowed'
);

select lives_ok(
  $$update auth.users set encrypted_password = encrypted_password, phone = '+15550000092'
    where id = '00000000-0000-0000-0000-0000000000b0'$$,
  'an update that writes the column back unchanged still works'
);

select * from finish();
rollback;
