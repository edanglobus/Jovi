-- B313 acceptance: a tech owns their own business.
-- Spec: agent-os/specs/2026-12-21-0900-invite-and-own-business-tests
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

-- Business B (Beta Keys) with Tia as its tech at 40 percent. Tia has a verified login phone.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000313a1', '+15550313001', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000313a1', '+15550313001', 'Tia');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-0000000313bb', 'Beta Keys', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000313bd', '00000000-0000-0000-0000-0000000313bb', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000313be', '00000000-0000-0000-0000-0000000313bb', 'technician', 'Technician');
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000313b1', '00000000-0000-0000-0000-0000000313bb',
   '00000000-0000-0000-0000-0000000313a1', '00000000-0000-0000-0000-0000000313be', 40);

grant usage on schema extensions to jovi_api;

-- Tia creates business A as herself, like the API's transaction does.
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000313a1', 'role', 'authenticated')::text, true);
set local role jovi_api;
create temp table tia_created as
  select identity.create_business('00000000-0000-0000-0000-0000000313aa', 'Alpha Locks',
    'America/New_York', 35::smallint) as answer;
reset role;

-- Columns, in order: create outcome; Tia's role in A; her B membership (id, role, percent,
-- active, not deleted); live user rows with her login phone (one, no second person made).
select results_eq(
  $$select (select answer ->> 'outcome' from tia_created),
           (select r.key from identity.memberships m
              join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
             where m.business_id = '00000000-0000-0000-0000-0000000313aa'
               and m.user_id = '00000000-0000-0000-0000-0000000313a1'
               and m.active and m.deleted_at is null),
           (select array_agg(m.id::text || ' ' || r.key || ' ' || m.tech_percent || ' '
                             || m.active || ' ' || (m.deleted_at is null))
              from identity.memberships m
              join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
             where m.business_id = '00000000-0000-0000-0000-0000000313bb'
               and m.user_id = '00000000-0000-0000-0000-0000000313a1'),
           (select count(*)::int from identity.users
             where phone = '+15550313001' and deleted_at is null)$$,
  $$values ('created', 'owner',
            array['00000000-0000-0000-0000-0000000313b1 technician 40 true true'], 1)$$,
  'Given a tech of business B, when they create business A with the same login, then they own A and stay a tech in B'
);

select * from finish();
rollback;
