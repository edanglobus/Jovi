-- B45 acceptance: an invite never shows whether a phone has a Jovi account.
-- Spec: agent-os/specs/2026-12-14-0040-neutral-invite
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

-- Olive owns Key Pro (default 40%). Ann is a tech of Bob Locks, Bob owns it, Rex was removed
-- from Jovi but keeps his old Bob Locks membership row. Sam signed in once and joined nothing.
-- Tia has no account.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000045a0', '+15550004510', now()),
  ('00000000-0000-0000-0000-0000000045a1', '+15550004511', now()),
  ('00000000-0000-0000-0000-0000000045b0', '+15550004520', now()),
  ('00000000-0000-0000-0000-0000000045c3', '+15550004533', now()),
  ('00000000-0000-0000-0000-0000000045c5', '+15550004535', now());
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000045a0', '+15550004510', 'Olive', null),
  ('00000000-0000-0000-0000-0000000045a1', '+15550004511', 'Ann Account', null),
  ('00000000-0000-0000-0000-0000000045b0', '+15550004520', 'Bob', null),
  ('00000000-0000-0000-0000-0000000045c3', '+15550004533', 'Rex', now());
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000450a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000450b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000045ad', '00000000-0000-0000-0000-00000000450a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000045bd', '00000000-0000-0000-0000-00000000450b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000045be', '00000000-0000-0000-0000-00000000450b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000450a'::uuid, '00000000-0000-0000-0000-0000000045ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000450b', '00000000-0000-0000-0000-0000000045bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000450b', '00000000-0000-0000-0000-0000000045be', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000450a', '00000000-0000-0000-0000-0000000045a0', '00000000-0000-0000-0000-0000000045ad', null),
  ('00000000-0000-0000-0000-00000000450b', '00000000-0000-0000-0000-0000000045a1', '00000000-0000-0000-0000-0000000045be', 50),
  ('00000000-0000-0000-0000-00000000450b', '00000000-0000-0000-0000-0000000045b0', '00000000-0000-0000-0000-0000000045bd', null),
  ('00000000-0000-0000-0000-00000000450b', '00000000-0000-0000-0000-0000000045c3', '00000000-0000-0000-0000-0000000045be', 45);

grant usage on schema extensions to jovi_api;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000045a0', 'role', 'authenticated')::text, true);
set local role jovi_api;

create temp table answers as
  select p.who, identity.create_invite('00000000-0000-0000-0000-00000000450a', null, p.phone, null, 'Typed Name',
           null, sha256(convert_to(p.who, 'UTF8'))) as answer
    from (values ('tia', '+15550004540'), ('ann', '+15550004511'), ('rex', '+15550004533'),
                 ('bob', '+15550004520'), ('sam', '+15550004535')) p(who, phone);

select results_eq(
  $$select who, answer ->> 'outcome',
           (select array_agg(k order by k) from jsonb_object_keys(answer) k),
           (select array_agg(k order by k) from jsonb_object_keys(answer -> 'invite') k)
      from answers where who <> 'bob' order by who$$,
  $$select who, 'created', array['business_name', 'invite', 'outcome'],
           array['business_id', 'channel', 'email', 'expires_at', 'id', 'name', 'phone', 'tech_percent']
      from (values ('ann'), ('rex'), ('sam'), ('tia')) w(who)$$,
  'Given a phone with no account, one signed in but in no business, one with an account in another business and one of a removed person, when the owner invites each, then all answers are created with the same keys'
);

select results_eq(
  $$select who, answer #>> '{invite,name}', (answer #>> '{invite,tech_percent}')::int
      from answers order by who$$,
  $$select who, 'Typed Name', 40 from (values ('ann'), ('bob'), ('rex'), ('sam'), ('tia')) w(who)$$,
  'Given a phone whose account has another name, when the owner invites it with a typed name, then the answer has the typed name and the business''s percent, not the account''s'
);

select is(
  (select answer ->> 'outcome' from answers where who = 'bob'),
  'created',
  'Given a phone whose account is an owner elsewhere, when the owner invites it, then the answer is created, not already member'
);

select * from finish();
rollback;
