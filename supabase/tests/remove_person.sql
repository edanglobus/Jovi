-- B46 acceptance: removing a person ends their sessions; the database's changes to people are
-- audited in each of their businesses. Spec: agent-os/specs/2026-12-13-2320-remove-person-sessions
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Pia is in Key Pro and Bob Locks, Quin is in Key Pro
-- (disabled), Ray is in no business, Sam only holds sessions, Tia has a live row too. Supabase keeps phones without "+".
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000046a1', '15550004601', now()),
  ('00000000-0000-0000-0000-0000000046a2', '15550004602', now()),
  ('00000000-0000-0000-0000-0000000046a3', '15550004603', now()),
  ('00000000-0000-0000-0000-0000000046a4', '15550004604', now()),
  ('00000000-0000-0000-0000-0000000046a5', '15550004605', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000046a1', '+15550004601', 'Pia'),
  ('00000000-0000-0000-0000-0000000046a2', '+15550004602', 'Quin'),
  ('00000000-0000-0000-0000-0000000046a3', '+15550004603', 'Ray'),
  ('00000000-0000-0000-0000-0000000046a4', '+15550004604', 'Sam'),
  ('00000000-0000-0000-0000-0000000046a5', '+15550004605', 'Tia');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000460a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000460b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000046ae', '00000000-0000-0000-0000-00000000460a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000046be', '00000000-0000-0000-0000-00000000460b', 'technician', 'Technician');
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000000460a', '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046ae', 35, true),
  ('00000000-0000-0000-0000-00000000460b', '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046be', 35, true),
  ('00000000-0000-0000-0000-00000000460a', '00000000-0000-0000-0000-0000000046a2', '00000000-0000-0000-0000-0000000046ae', 35, false);
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000046f1', '00000000-0000-0000-0000-0000000046a1'),
  ('00000000-0000-0000-0000-0000000046f4', '00000000-0000-0000-0000-0000000046a4');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('pia-1', '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046f1'),
  ('pia-old', '00000000-0000-0000-0000-0000000046a1', null),
  ('sam-1', '00000000-0000-0000-0000-0000000046a4', '00000000-0000-0000-0000-0000000046f4');

-- Audit (B132: the person saves their own contact phone; it no longer follows the auth phone)

update identity.users set phone = '+15550004611' where id = '00000000-0000-0000-0000-0000000046a1';
select results_eq(
  $$select business_id, changed_columns, before, after from audit.log
     where table_name = 'identity.users' and row_id = '00000000-0000-0000-0000-0000000046a1'
     order by business_id$$,
  $$values ('00000000-0000-0000-0000-00000000460a'::uuid, array['phone'], '{"phone": "changed"}'::jsonb, '{"phone": "changed"}'::jsonb),
           ('00000000-0000-0000-0000-00000000460b'::uuid, array['phone'], '{"phone": "changed"}'::jsonb, '{"phone": "changed"}'::jsonb)$$,
  'Given a person in two businesses, when their contact phone changes, then each business''s audit log gets one identity.users row with the phone as "changed"'
);

update identity.users set phone = '+15550004613' where id = '00000000-0000-0000-0000-0000000046a3';
select ok(
  (select phone = '+15550004613' from identity.users where id = '00000000-0000-0000-0000-0000000046a3')
  and not exists (select 1 from audit.log where row_id = '00000000-0000-0000-0000-0000000046a3'),
  'Given a person in no business, when their phone changes, then the change is saved and no audit row is written'
);

update identity.users set phone = '+15550004612' where id = '00000000-0000-0000-0000-0000000046a2';
select results_eq(
  $$select business_id, changed_columns from audit.log where row_id = '00000000-0000-0000-0000-0000000046a2'$$,
  $$values ('00000000-0000-0000-0000-00000000460a'::uuid, array['phone'])$$,
  'Given a person whose membership is disabled, when their phone changes, then that business''s audit log still gets the row'
);

update identity.users set name = 'Ray' where id = '00000000-0000-0000-0000-0000000046a3';
update identity.users set name = 'Quin' where id = '00000000-0000-0000-0000-0000000046a2';
select is(
  (select count(*)::int from audit.log where row_id = '00000000-0000-0000-0000-0000000046a2'),
  1,
  'Given a change that changes no value, when it is saved, then no audit row is written'
);

-- Sessions

update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000046a1';
select ok(
  not exists (select 1 from auth.sessions where user_id = '00000000-0000-0000-0000-0000000046a1')
  and not exists (select 1 from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000046a1'),
  'Given a person with sessions and refresh tokens, when they are removed, then every session and refresh token of theirs is gone'
);
select is(
  (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000046a4')
  + (select count(*)::int from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000046a4'),
  2,
  'Given another person''s sessions, when someone is removed, then those sessions stay'
);
select results_eq(
  $$select business_id, changed_columns from audit.log
     where row_id = '00000000-0000-0000-0000-0000000046a1' and 'deleted_at' = any(changed_columns)
     order by business_id$$,
  $$values ('00000000-0000-0000-0000-00000000460a'::uuid, array['deleted_at']),
           ('00000000-0000-0000-0000-00000000460b'::uuid, array['deleted_at'])$$,
  'Given a person in two businesses, when they are removed, then each business''s audit log gets one identity.users row naming the deleted_at change'
);

insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000046f2', '00000000-0000-0000-0000-0000000046a1');
update identity.users set name = 'Pia Old' where id = '00000000-0000-0000-0000-0000000046a1';
select is(
  (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-0000000046a1'),
  1,
  'Given a person removed already, when their removed row changes again, then their new sessions stay'
);

-- Phone clash (B36 review follow-up), relaxed by B132 choice 6: the phone is contact only in V0,
-- so Tia may save the number Sam holds, and a verified auth phone no longer flows in.

select lives_ok(
  $$update identity.users set phone = '+15550004604' where id = '00000000-0000-0000-0000-0000000046a5'$$,
  'Given a number a live person holds, when another person saves it as their contact phone, then it is saved (B132)'
);
update auth.users set phone = '15550004699', phone_confirmed_at = now()
 where id = '00000000-0000-0000-0000-0000000046a5';
select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000046a5'),
  '+15550004604',
  'Given a person''s contact phone, when their auth user verifies another number, then the contact phone is unchanged (B132)'
);

-- ADR 0011: no name or phone value reaches the log (Pia's name change above was logged too).
select is(
  (select count(*)::int from audit.log
    where row_id in ('00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046a2')
      and (position('Pia' in coalesce(before::text, '') || coalesce(after::text, '')) > 0
           or position('555000' in coalesce(before::text, '') || coalesce(after::text, '')) > 0)),
  0,
  'Given a person''s name and phone changes, when the audit log is read, then it holds no name or phone value'
);

-- Permissions

select ok(
  not has_function_privilege('authenticated', 'identity.audit_user_change()', 'execute')
  and not has_function_privilege('anon', 'identity.audit_user_change()', 'execute')
  and not has_function_privilege('jovi_api', 'identity.audit_user_change()', 'execute')
  and not has_function_privilege('authenticated', 'identity.end_removed_sessions()', 'execute')
  and not has_function_privilege('anon', 'identity.end_removed_sessions()', 'execute')
  and not has_function_privilege('jovi_api', 'identity.end_removed_sessions()', 'execute'),
  'Given the new trigger functions, when their grants are checked, then no app role may run them'
);

select * from finish();
rollback;
