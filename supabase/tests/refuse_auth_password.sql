-- B37 acceptance: Supabase Auth can make users past the password-refusal trigger, nobody else may
-- call it. Spec: agent-os/specs/2026-12-15-0510-login-without-sms
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok(
  has_function_privilege('supabase_auth_admin', 'identity.refuse_auth_password()', 'execute'),
  'Supabase Auth may run the password-refusal trigger (else every sign-up fails)'
);
select ok(
  not has_function_privilege('jovi_api', 'identity.refuse_auth_password()', 'execute'),
  'the API role may not call it'
);
select ok(
  not has_function_privilege('authenticated', 'identity.refuse_auth_password()', 'execute'),
  'signed-in clients may not call it'
);
select throws_ok(
  $$insert into auth.users (id, phone, encrypted_password)
    values ('00000000-0000-0000-0000-0000000000b1', '+15550000091', 'x')$$,
  '42501',
  'passwords are kept by the Jovi API, not Supabase Auth',
  'a password in auth.users is still refused'
);

select * from finish();
rollback;
