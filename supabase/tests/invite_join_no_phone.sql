-- B38 acceptance: join by invite link with no phone match (B130 choice 1), invite preview before
-- sign in, and the login email on the team list.
-- Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone
-- Key Pro (A, default 40): owner Olive, tech Ann. Lock Co (B, default 35): owner Leo. Gone Co (C)
-- is deleted after its invite. Nora signed up by email with no phone at all; Pia has a contact
-- phone and no verified one; Kai takes a used link; Gil has no identity user; Ray was removed.
-- The API calls join_invite as jovi_api with the caller's claims, preview_invite with none.
-- preview_invite answers { business_name, invited_name, expires_at, time_zone } for a live invite, else
-- null (time_zone: B695, spec agent-os/specs/2026-12-26-0131-join-time-zone).
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Ids end in 000038xxxxxx. Businesses 00000x, people 0001xx, roles 0003xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000038' || s)::uuid
$$;
create function pg_temp.a() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.c() returns uuid language sql immutable as $$ select pg_temp.id('00000c') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.cid() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
create function pg_temp.nora() returns uuid language sql immutable as $$ select pg_temp.id('0001c1') $$;
create function pg_temp.pia() returns uuid language sql immutable as $$ select pg_temp.id('0001c2') $$;
create function pg_temp.kai() returns uuid language sql immutable as $$ select pg_temp.id('0001c3') $$;
create function pg_temp.gil() returns uuid language sql immutable as $$ select pg_temp.id('0001c4') $$;
create function pg_temp.ray() returns uuid language sql immutable as $$ select pg_temp.id('0001c5') $$;

-- Fixtures, written as the database owner. Only Olive, Ann and Leo have a verified phone.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '15550380010', now()), (pg_temp.ann(), '15550380011', now()),
  (pg_temp.leo(), '15550380020', now()), (pg_temp.cid(), '15550380021', now()),
  (pg_temp.nora(), null, null), (pg_temp.pia(), '15550380032', null),
  (pg_temp.kai(), null, null), (pg_temp.gil(), null, null), (pg_temp.ray(), null, null);
insert into identity.users (id, phone, name, deleted_at) values
  (pg_temp.olive(), '+15550380010', 'Olive', null), (pg_temp.ann(), '+15550380011', 'Ann', null),
  (pg_temp.leo(), '+15550380020', 'Leo', null), (pg_temp.cid(), '+15550380021', 'Cid', null),
  (pg_temp.nora(), null, 'Nora', null), (pg_temp.pia(), '+15550380032', 'Pia', null),
  (pg_temp.kai(), null, 'Kai', null), (pg_temp.ray(), null, 'Ray', now());
insert into identity.user_logins (user_id, email) values
  (pg_temp.olive(), 'olive@keypro.test'), (pg_temp.nora(), 'nora@mail.test'),
  (pg_temp.pia(), 'pia@mail.test'), (pg_temp.kai(), 'kai@mail.test'),
  (pg_temp.gil(), 'gil@mail.test');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.a(), 'Key Pro', 'America/Chicago', 40),
  (pg_temp.b(), 'Lock Co', 'America/New_York', 35),
  (pg_temp.c(), 'Gone Co', 'America/Denver', 30);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.a(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.a(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.b(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.b(), 'technician', 'Technician'),
  (pg_temp.id('0003cd'), pg_temp.c(), 'owner', 'Owner'),
  (pg_temp.id('0003ce'), pg_temp.c(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.a(), pg_temp.id('0003ad')), (pg_temp.b(), pg_temp.id('0003bd')),
            (pg_temp.c(), pg_temp.id('0003cd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.a(), pg_temp.id('0003ae')), (pg_temp.b(), pg_temp.id('0003be')),
            (pg_temp.c(), pg_temp.id('0003ce'))) t (b, r);
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.a(), pg_temp.olive(), pg_temp.id('0003ad'), null),
  (pg_temp.a(), pg_temp.ann(), pg_temp.id('0003ae'), 30),
  (pg_temp.b(), pg_temp.leo(), pg_temp.id('0003bd'), null),
  (pg_temp.c(), pg_temp.cid(), pg_temp.id('0003cd'), null);

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api, anon, authenticated;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- Runs as the API with no one signed in (db.asSystem), like the preview route.
create function pg_temp.as_system() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.hash(token text) returns bytea language sql as $$
  select sha256(convert_to(token, 'UTF8'))
$$;
grant execute on function pg_temp.hash(text) to jovi_api, anon, authenticated;

-- Invites, made by the owners as the API does.
select pg_temp.as_caller(pg_temp.olive());
select identity.create_invite(pg_temp.a(), null, '+15550380031', null, 'Nora', 45::smallint, pg_temp.hash('tok-nora'));
select identity.create_invite(pg_temp.a(), null, '+15550380099', null, 'Pia', null, pg_temp.hash('tok-pia'));
select identity.create_invite(pg_temp.a(), null, '+15550380077', null, 'Annie', null, pg_temp.hash('tok-ann'));
select identity.create_invite(pg_temp.a(), null, '+15550380041', null, 'Gil', null, pg_temp.hash('tok-gil'));
select identity.create_invite(pg_temp.a(), null, '+15550380042', null, 'Ray', null, pg_temp.hash('tok-ray'));
select identity.create_invite(pg_temp.a(), null, '+15550380050', null, 'Quinn', 25::smallint, pg_temp.hash('tok-live'));
select identity.create_invite(pg_temp.a(), null, '+15550380051', null, 'Old', null, pg_temp.hash('tok-expired'));
select identity.create_invite(pg_temp.a(), null, '+15550380052', null, 'Rep', null, pg_temp.hash('tok-replaced'));
select identity.create_invite(pg_temp.a(), null, '+15550380052', null, 'Rep', null, pg_temp.hash('tok-replacer'));
select identity.create_invite(pg_temp.a(), null, '+15550380053', null, 'Can', null, pg_temp.hash('tok-canceled'));
reset role;
select pg_temp.as_caller(pg_temp.leo());
select identity.create_invite(pg_temp.b(), null, '+15550380060', null, 'Olive', 30::smallint, pg_temp.hash('tok-olive-b'));
select identity.create_invite(pg_temp.b(), null, '+15550380061', null, 'Bea', null, pg_temp.hash('tok-live-b'));
reset role;
select pg_temp.as_caller(pg_temp.cid());
select identity.create_invite(pg_temp.c(), null, '+15550380070', null, 'Gus', null, pg_temp.hash('tok-gone'));
reset role;
update identity.invites set expires_at = now() - interval '1 second'
 where token_hash = pg_temp.hash('tok-expired');
create temp table canceled as
  select id from identity.invites where token_hash = pg_temp.hash('tok-canceled');
grant select on canceled to jovi_api;
select pg_temp.as_caller(pg_temp.olive());
select identity.cancel_invite(pg_temp.a(), (select id from canceled));
reset role;
update identity.businesses set deleted_at = now() where id = pg_temp.c();

-- Join proof

create temp table users_before as select count(*) n from identity.users;
grant select on users_before to jovi_api;

select pg_temp.as_caller(pg_temp.nora());
create temp table nora_join as select identity.join_invite(pg_temp.hash('tok-nora')) as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from nora_join), r.key, m.active, m.tech_percent::int,
           (select used_by = pg_temp.nora() from identity.invites where token_hash = pg_temp.hash('tok-nora'))
      from identity.memberships m join identity.roles r on r.id = m.role_id
     where m.business_id = pg_temp.a() and m.user_id = pg_temp.nora() and m.deleted_at is null$$,
  $$values ('joined', 'technician', true, 45, true)$$,
  'Given a signed-in person with no verified phone and a live token, when they join, then a technician membership with the invite''s percent is added, with no phone match'
);

select pg_temp.as_caller(pg_temp.kai());
create temp table kai_join as select identity.join_invite(pg_temp.hash('tok-nora')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*)::int from identity.memberships where user_id = pg_temp.kai())
      from kai_join$$,
  $$values ('expired', false, 0)$$,
  'Given a joined invite, when another person joins with the same token, then the answer is 409 `invite_expired` and no membership is added'
);

create temp table memberships_before as select count(*) n from identity.memberships;
select pg_temp.as_caller(pg_temp.nora());
create temp table nora_again as select identity.join_invite(pg_temp.hash('tok-nora')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', (answer -> 'business' ->> 'id')::uuid,
           (select count(*) from identity.memberships) - (select n from memberships_before),
           (select tech_percent::int from identity.memberships
             where business_id = pg_temp.a() and user_id = pg_temp.nora())
      from nora_again$$,
  $$values ('joined', pg_temp.a(), 0::bigint, 45)$$,
  'Given a joined invite, when the same person joins again while still a member, then the answer is the business and nothing changes'
);

select pg_temp.as_caller(pg_temp.pia());
select identity.join_invite(pg_temp.hash('tok-pia'));
reset role;
select results_eq(
  $$select id, phone from identity.users where id in (pg_temp.nora(), pg_temp.pia()) order by id$$,
  $$values (pg_temp.nora(), null), (pg_temp.pia(), '+15550380032')$$,
  'Given a person with no contact phone, when they join, then they still have none, never the invite''s; a person with a phone keeps theirs'
);

select pg_temp.as_caller(pg_temp.ann());
select identity.join_invite(pg_temp.hash('tok-ann'));
reset role;
select results_eq(
  $$select count(*)::int, min(tech_percent)::int from identity.memberships
     where business_id = pg_temp.a() and user_id = pg_temp.ann() and deleted_at is null$$,
  $$values (1, 30)$$,
  'Given a person already an active member, when they join the same business again by a new invite, then no second membership is added'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table olive_join as select identity.join_invite(pg_temp.hash('tok-olive-b')) as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from olive_join),
           (select r.key || ' ' || m.tech_percent from identity.memberships m
              join identity.roles r on r.id = m.role_id
             where m.business_id = pg_temp.b() and m.user_id = pg_temp.olive() and m.active
               and m.deleted_at is null),
           (select r.key from identity.memberships m join identity.roles r on r.id = m.role_id
             where m.business_id = pg_temp.a() and m.user_id = pg_temp.olive() and m.active
               and m.deleted_at is null),
           (select count(*) from identity.users) - (select n from users_before)$$,
  $$values ('joined', 'technician 30', 'owner', 0::bigint)$$,
  'Given the owner of business A, when they join business B by an invite, then they get a technician membership in B with the invite''s percent, stay owner of A, and no second account is made'
);

select pg_temp.as_caller(pg_temp.gil());
create temp table gil_join as select identity.join_invite(pg_temp.hash('tok-gil')) as answer;
reset role;
select pg_temp.as_caller(pg_temp.ray());
create temp table ray_join as select identity.join_invite(pg_temp.hash('tok-ray')) as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from gil_join), (select answer ->> 'outcome' from ray_join),
           exists (select 1 from identity.users where id = pg_temp.gil()),
           exists (select 1 from identity.memberships where user_id in (pg_temp.gil(), pg_temp.ray())),
           (select bool_and(used_at is null) from identity.invites
             where token_hash in (pg_temp.hash('tok-gil'), pg_temp.hash('tok-ray')))$$,
  $$values ('not_found', 'not_found', false, false, true)$$,
  'Given a signed-in caller with no `identity.users` row or a deleted one, when they join, then the answer is 404 `invite_not_found` and nothing is added'
);

select results_eq(
  $$select count(*)::int,
           bool_and(position('nora@mail.test' in l::text) = 0
                    and position('15550380031' in l::text) = 0
                    and position('tok-nora' in l::text) = 0
                    and position(encode(pg_temp.hash('tok-nora'), 'hex') in l::text) = 0
                    and position(encode(pg_temp.hash('tok-nora'), 'base64') in l::text) = 0)
      from audit.log l
     where l.business_id = pg_temp.a() and l.actor_user_id = pg_temp.nora()
       and l.action like '%join%'$$,
  $$values (1, true)$$,
  'Given a join, when the audit log is read, then it has a join row with no email, phone or token'
);

-- Team list login email

select pg_temp.as_caller(pg_temp.olive());
create temp table team_a as select identity.team_members(pg_temp.a()) as answer;
reset role;
select results_eq(
  $$select (e ->> 'user_id')::uuid, e ->> 'login_email', e ? 'login_email'
      from team_a, jsonb_array_elements(answer) e order by e ->> 'user_id'$$,
  $$values (pg_temp.olive(), 'olive@keypro.test', true), (pg_temp.ann(), null, true),
           (pg_temp.nora(), 'nora@mail.test', true), (pg_temp.pia(), 'pia@mail.test', true)$$,
  'Given an owner, when the team list shows a tech, then it has the tech''s login email, and null for a person with no email login'
);

select pg_temp.as_caller(pg_temp.leo());
select throws_ok(
  $$select identity.team_members(pg_temp.a())$$, '42501', null,
  'Given business A''s owner, when they read business B''s team list, then no login email is returned'
);
reset role;

select pg_temp.as_caller(pg_temp.ann());
select throws_ok(
  $$select identity.team_members(pg_temp.a())$$, '42501', null,
  'Given a tech of a business, when they ask for its team list, then the answer is 403 `permission_denied` and no login email is returned'
);
reset role;

-- Preview, before sign in

select pg_temp.as_system();
create temp table live_preview as select identity.preview_invite(pg_temp.hash('tok-live')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'business_name', answer ->> 'invited_name',
           (select array_agg(k order by k) from jsonb_object_keys(answer) k),
           position('15550380050' in answer::text) = 0 and position('25' in (answer - 'expires_at')::text) = 0
             and position('Olive' in answer::text) = 0
             and position((select id::text from identity.invites
                            where token_hash = pg_temp.hash('tok-live')) in answer::text) = 0
      from live_preview$$,
  $$values ('Key Pro', 'Quinn', array['business_name', 'expires_at', 'invited_name', 'time_zone'], true)$$,
  'Given a live invite token, when the preview is asked, then the answer is the business name, the invited name, the end and the business''s time zone, and no phone, percent, inviter or invite id'
);

select pg_temp.as_system();
create temp table dead_previews as
  select t, identity.preview_invite(pg_temp.hash(t)) as answer
    from unnest(array['tok-nora', 'tok-expired', 'tok-replaced', 'tok-canceled', 'tok-unknown',
                      'tok-gone']) t;
reset role;
select results_eq(
  $$select t, answer is null from dead_previews order by t$$,
  $$select t, true
      from unnest(array['tok-canceled', 'tok-expired', 'tok-gone', 'tok-nora', 'tok-replaced',
                        'tok-unknown']) t order by t$$,
  'Given a used, expired, replaced, canceled or unknown token or a deleted business, when the preview is asked, then the answer is one 404 `invite_not_found` with no time zone'
);

-- The business's time zone (B695)

select pg_temp.as_system();
create temp table b_preview as select identity.preview_invite(pg_temp.hash('tok-live-b')) as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'time_zone' from live_preview), (select answer ->> 'time_zone' from b_preview)$$,
  $$values ('America/Chicago', 'America/New_York')$$,
  'Given business A in Chicago and business B in New York, when each one''s token is previewed, then each answer has its own business''s zone'
);

update identity.businesses set time_zone = 'America/Phoenix' where id = pg_temp.a();
select pg_temp.as_system();
create temp table moved_preview as select identity.preview_invite(pg_temp.hash('tok-live')) as answer;
reset role;
select is(
  (select answer ->> 'time_zone' from moved_preview),
  'America/Phoenix',
  'Given a business that changed its time zone after the invite was made, when the preview is asked, then the answer has the new zone'
);

-- Permissions

select is(
  (select coalesce(array_agg(r order by r), '{}') from (values ('anon'), ('authenticated')) roles(r)
    where has_function_privilege(r, 'identity.preview_invite(bytea)'::regprocedure, 'EXECUTE')),
  '{}'::text[],
  'Given the `anon` or `authenticated` role, when it calls `identity.preview_invite` directly, then it is refused'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['identity.preview_invite(bytea)', 'identity.join_invite(bytea)', 'identity.join_invite(bytea,text)']) f
    cross join (values ('anon'), ('authenticated'), ('public'), ('service_role'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE') <> (r = 'jovi_api')),
  '{}'::text[],
  'Given the `anon` or `authenticated` role, when it calls `identity.preview_invite` or `identity.join_invite` directly, then it is refused'
);

set local role anon;
select throws_ok(
  $$select identity.preview_invite(pg_temp.hash('tok-live'))$$, '42501', null,
  'Given the `anon` role, when it calls `identity.preview_invite` directly, then it is refused'
);
reset role;

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.kai(), 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$select identity.join_invite(pg_temp.hash('tok-live'))$$, '42501', null,
  'Given the `authenticated` role, when it calls `identity.join_invite` directly, then it is refused'
);
reset role;

select * from finish();
rollback;
