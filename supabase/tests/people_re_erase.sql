-- B357 acceptance: a restore re-erases deleted accounts (B323) and erased members (B232).
-- Spec: agent-os/specs/2026-12-22-1601-restore-reerase-people
-- Delete my account runs through identity.delete_my_account as the role jovi_api. A restored copy
-- from before an erase or delete is simulated by putting the personal values back as the
-- database owner, with triggers off (replica mode), like a dump restore, and by adding the newer
-- list rows (as erased.sh apply does). platform.re_erase runs as the database owner. Each stage
-- below cleans what it put back, so the next stage's run only counts its own people.
-- Stand ins (the spec says "Dani" for several people): Dani deletes her account (Bright Home);
-- Hal (started job) and Mike (owed $85) are refused; Otto was deleted before this change; Erin
-- was erased in Bright Home and is still in Lock Co; Fay was erased in Bright Home and then Lock
-- Co; Gil joined Bright Home again after his erase; Key Pro's customer Cleo, member Tess and the
-- account of Nora (no business) are the three of the whole replay.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Ids end in 000357xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles 0003xx,
-- customers and job types 0004xx, memberships 0005xx, sessions 0006xx, ledger 0007xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000357' || s)::uuid
$$;
create function pg_temp.bright() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000c') $$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000e') $$;
create function pg_temp.avi() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.mike() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001a6') $$;
create function pg_temp.hal() returns uuid language sql immutable as $$ select pg_temp.id('0001a7') $$;
create function pg_temp.otto() returns uuid language sql immutable as $$ select pg_temp.id('0001a9') $$;
create function pg_temp.erin() returns uuid language sql immutable as $$ select pg_temp.id('0001aa') $$;
create function pg_temp.fay() returns uuid language sql immutable as $$ select pg_temp.id('0001ab') $$;
create function pg_temp.gil() returns uuid language sql immutable as $$ select pg_temp.id('0001ac') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.nora() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
-- Listed, but not in the copy.
create function pg_temp.ghost() returns uuid language sql immutable as $$ select pg_temp.id('0001fe') $$;
create function pg_temp.gone_business() returns uuid language sql immutable as $$ select pg_temp.id('0000ff') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555357' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a6', '0016'),
                 ('a7', '0017'), ('a9', '0019'), ('aa', '0020'), ('ab', '0021'), ('ac', '0022'),
                 ('b0', '0030'), ('b1', '0031')) v (p, n);
insert into identity.users (id, phone, name, username) values
  (pg_temp.avi(), '+15553570010', 'Avi', null),
  (pg_temp.dani(), '+15553570011', 'Dani Bee', 'dani.b357'),
  (pg_temp.mike(), '+15553570012', 'Mike', null),
  (pg_temp.sam(), '+15553570013', 'Sam', null),
  (pg_temp.leo(), '+15553570016', 'Leo', null),
  (pg_temp.hal(), '+15553570017', 'Hal', null),
  (pg_temp.erin(), '+15553570020', 'Erin Ess', 'erin.b357'),
  (pg_temp.fay(), '+15553570021', 'Fay Eff', 'fay.b357'),
  (pg_temp.gil(), '+15553570022', 'Gil Gee', null),
  (pg_temp.tess(), '+15553570030', 'Tess Tee', 'tess.b357'),
  (pg_temp.nora(), '+15553570031', 'Nora Enn', 'nora.b357');
-- Otto deleted his account before this change: his row is cleared, an account.delete audit row exists.
insert into identity.users (id, deleted_at) values (pg_temp.otto(), '2026-12-01 10:00:00+00');
select audit.record(null, pg_temp.otto(), 'account.delete', 'identity.users', pg_temp.otto(), null, null, null);
insert into identity.user_logins (user_id, email, password_hash) values
  (pg_temp.dani(), 'dani-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$dani'),
  (pg_temp.erin(), 'erin-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$erin'),
  (pg_temp.fay(), 'fay-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$fay'),
  (pg_temp.nora(), 'nora-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$nora');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.bright(), 'Bright Home', 'America/New_York', 40),
  (pg_temp.lock_co(), 'Lock Co', 'America/Denver', 30),
  (pg_temp.key_pro(), 'Key Pro', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.bright(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.bright(), 'technician', 'Technician'),
  (pg_temp.id('0003cd'), pg_temp.lock_co(), 'owner', 'Owner'),
  (pg_temp.id('0003ce'), pg_temp.lock_co(), 'technician', 'Technician'),
  (pg_temp.id('0003ed'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0003ee'), pg_temp.key_pro(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.bright(), pg_temp.id('0003ad')), (pg_temp.lock_co(), pg_temp.id('0003cd')),
            (pg_temp.key_pro(), pg_temp.id('0003ed'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.bright(), pg_temp.id('0003ae')), (pg_temp.lock_co(), pg_temp.id('0003ce')),
            (pg_temp.key_pro(), pg_temp.id('0003ee'))) t (b, r);
-- Every membership is a month old, so none was created after a listed erase but Gil's new one.
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, created_at) values
  (pg_temp.id('0005a0'), pg_temp.bright(), pg_temp.avi(), pg_temp.id('0003ad'), null, now() - interval '30 days'),
  (pg_temp.id('0005a1'), pg_temp.bright(), pg_temp.dani(), pg_temp.id('0003ae'), 40, now() - interval '30 days'),
  (pg_temp.id('0005a2'), pg_temp.bright(), pg_temp.mike(), pg_temp.id('0003ae'), 40, now() - interval '30 days'),
  (pg_temp.id('0005a7'), pg_temp.bright(), pg_temp.hal(), pg_temp.id('0003ae'), 40, now() - interval '30 days'),
  (pg_temp.id('0005aa'), pg_temp.bright(), pg_temp.erin(), pg_temp.id('0003ae'), 40, now() - interval '30 days'),
  (pg_temp.id('0005ab'), pg_temp.bright(), pg_temp.fay(), pg_temp.id('0003ae'), 40, now() - interval '30 days'),
  (pg_temp.id('0005c6'), pg_temp.lock_co(), pg_temp.leo(), pg_temp.id('0003cd'), null, now() - interval '30 days'),
  (pg_temp.id('0005ca'), pg_temp.lock_co(), pg_temp.erin(), pg_temp.id('0003ce'), 30, now() - interval '30 days'),
  (pg_temp.id('0005cb'), pg_temp.lock_co(), pg_temp.fay(), pg_temp.id('0003ce'), 30, now() - interval '30 days'),
  (pg_temp.id('0005e3'), pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0003ed'), null, now() - interval '30 days'),
  (pg_temp.id('0005e0'), pg_temp.key_pro(), pg_temp.tess(), pg_temp.id('0003ee'), 35, now() - interval '30 days');
-- Gil: erased in Bright Home five days ago (that membership ended then), joined again yesterday.
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, created_at, deleted_at) values
  (pg_temp.id('0005ac'), pg_temp.bright(), pg_temp.gil(), pg_temp.id('0003ae'), 40, false,
   now() - interval '30 days', now() - interval '5 days'),
  (pg_temp.id('0005ad'), pg_temp.bright(), pg_temp.gil(), pg_temp.id('0003ae'), 40, true,
   now() - interval '1 day', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.bright(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e3'), pg_temp.lock_co(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e5'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.bright(), '+15553573331', 'Carla', '1 Main St', 6),
  (pg_temp.id('0004f3'), pg_temp.lock_co(), '+15553573333', 'Cyd', '3 Main St', 1);
-- Cleo of Key Pro was erased (her row is already clear in this database; the copy brings it back).
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count, deleted_at) values
  (pg_temp.id('0004f5'), pg_temp.key_pro(), null, null, null, null, 0, now() - interval '1 day');

-- Jobs. Bright Home: b1, b7 done (Dani) | b2 canceled (Dani holds it on the way in a copy) |
-- b3 done (Mike) | b5 on the way (Hal) | b4 done (Erin) | b6 done (Fay) | b8 done (Gil, after his
-- rejoin). Lock Co: c1 done (Erin).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), j.business, j.customer, pg_temp.id(j.job_type), j.status, j.tech,
         '1 Main St, Austin', false, case when j.tech is not null then now() end,
         case when j.status in ('done', 'canceled') then now() end,
         case when j.status in ('done', 'canceled') then j.owner end, j.owner
    from (values
      ('b1', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.dani(), pg_temp.avi()),
      ('b7', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.dani(), pg_temp.avi()),
      ('b2', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'canceled', null, pg_temp.avi()),
      ('b3', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.mike(), pg_temp.avi()),
      ('b5', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'on_the_way', pg_temp.hal(), pg_temp.avi()),
      ('b4', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.erin(), pg_temp.avi()),
      ('b6', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.fay(), pg_temp.avi()),
      ('b8', pg_temp.bright(), pg_temp.id('0004f1'), '0004e1', 'done', pg_temp.gil(), pg_temp.avi()),
      ('c1', pg_temp.lock_co(), pg_temp.id('0004f3'), '0004e3', 'done', pg_temp.erin(), pg_temp.leo())
    ) as j (n, business, customer, job_type, status, tech, owner);

-- Money: Dani's two lines net to zero (she may delete); Mike is owed $85 (he may not).
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.id('0007a1'), pg_temp.bright(), pg_temp.dani(), pg_temp.job('b1'), 'job', 5000, pg_temp.avi()),
  (pg_temp.id('0007a7'), pg_temp.bright(), pg_temp.dani(), pg_temp.job('b7'), 'job', -5000, pg_temp.avi()),
  (pg_temp.id('0007a2'), pg_temp.bright(), pg_temp.mike(), pg_temp.job('b3'), 'job', 8500, pg_temp.avi());

-- Personal values per business. GPS points sit at 41.357357, -73.357357.
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at)
  select j.business, pg_temp.job(j.n), s.from_status, s.to_status, j.person, 41.357357, -73.357357, 6,
         now() - interval '50 minutes'
    from (values ('b7', pg_temp.bright(), pg_temp.dani()), ('b4', pg_temp.bright(), pg_temp.erin()),
                 ('b6', pg_temp.bright(), pg_temp.fay()), ('b8', pg_temp.bright(), pg_temp.gil()),
                 ('c1', pg_temp.lock_co(), pg_temp.erin())) j (n, business, person)
   cross join (values ('accepted', 'on_the_way'), ('on_the_way', 'arrived')) s (from_status, to_status);
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note) values
  (pg_temp.bright(), pg_temp.job('b7'), pg_temp.dani(), 'wrong_price', 'Dani B357 secret note'),
  (pg_temp.bright(), pg_temp.job('b4'), pg_temp.erin(), 'wrong_price', 'Erin B357 secret note'),
  (pg_temp.bright(), pg_temp.job('b8'), pg_temp.gil(), 'wrong_price', 'Gil B357 new note'),
  (pg_temp.lock_co(), pg_temp.job('c1'), pg_temp.erin(), 'wrong_price', 'Erin B357 Lock Co note');
insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng) values
  (pg_temp.bright(), pg_temp.dani(), 'fake-357-dani', 'Brooklyn', '11215', 40.6635, -73.9826),
  (pg_temp.bright(), pg_temp.erin(), 'fake-357-erin', 'Brooklyn', '11215', 40.6635, -73.9826),
  (pg_temp.bright(), pg_temp.gil(), 'fake-357-gil', 'Brooklyn', '11215', 40.6635, -73.9826),
  (pg_temp.lock_co(), pg_temp.erin(), 'fake-357-erin-lc', 'Denver', '80202', 39.7392, -104.9903);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.bright(), pg_temp.dani(), '22:00', '07:00'),
  (pg_temp.bright(), pg_temp.erin(), '22:00', '07:00'),
  (pg_temp.bright(), pg_temp.gil(), '22:00', '07:00'),
  (pg_temp.lock_co(), pg_temp.erin(), '21:00', '06:00');
insert into support.feedback (business_id, user_id, text, screen, app_version, device) values
  (pg_temp.bright(), pg_temp.dani(), 'Dani B357 feedback', 'board', '1.0.0', 'Dani phone'),
  (pg_temp.bright(), pg_temp.erin(), 'Erin B357 feedback', 'board', '1.0.0', 'Erin phone'),
  (pg_temp.bright(), pg_temp.gil(), 'Gil B357 feedback', 'board', '1.0.0', 'Gil phone'),
  (pg_temp.lock_co(), pg_temp.erin(), 'Erin B357 Lock Co feedback', 'board', '1.0.0', 'Erin phone');
-- Dani's identity-wide things: the invite she joined with, an open Lock Co invite, a filter, a
-- setting, a session with a refresh token and a push token.
insert into identity.invites (id, business_id, phone, name, tech_percent, token_hash, expires_at, invited_by,
                              used_by, used_at) values
  (pg_temp.id('0008a1'), pg_temp.bright(), '+15553570011', 'Dani Bee', 40, sha256('dani-357-used'),
   now() - interval '20 days', pg_temp.avi(), pg_temp.dani(), now() - interval '25 days'),
  (pg_temp.id('0008c1'), pg_temp.lock_co(), '+15553570011', 'Dani Bee', 30, sha256('dani-357-lc'),
   now() + interval '7 days', pg_temp.leo(), null, null);
insert into jobs.saved_filters (business_id, user_id, name, filters) values
  (pg_temp.bright(), pg_temp.dani(), 'Dani B357 filter', '{}');
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.bright(), pg_temp.dani(), 'job_offer', false);
insert into auth.sessions (id, user_id) values (pg_temp.id('0006a1'), pg_temp.dani());
insert into auth.refresh_tokens (token, user_id, session_id) values ('dani-357', pg_temp.dani(), pg_temp.id('0006a1'));
insert into messaging.push_tokens (user_id, token) values (pg_temp.dani(), 'ExponentPushToken[dani-357]');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  (pg_temp.dani(), pg_temp.dani(), '{}', 'phone');
grant usage on schema extensions to jovi_api;

-- Runs one statement as the API for one caller; a failure answers {error: sqlstate}.
create function pg_temp.call(person uuid, statement text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.delete(person uuid) returns jsonb language sql as $$
  select pg_temp.call(person, 'select identity.delete_my_account(true)')
$$;

-- A statement's single value as text, or its SQLSTATE prefixed with "error " when it fails.
create function pg_temp.value_or_state(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;

-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with_state(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- The deleted accounts list rows of one person as jsonb, or null when the table is missing.
create function pg_temp.listed(person uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select coalesce(jsonb_agg(to_jsonb(l) order by l.deleted_at), ''[]'')
             from identity.deleted_accounts l where l.user_id = $1'
    into answer using person;
  return answer;
exception when undefined_table then
  return null;
end
$$;

-- Adds a deleted accounts list row as the database owner (what erased.sh apply does), when the
-- table exists; a missing table fails the tests that read it.
create function pg_temp.list_account(person uuid, at timestamptz) returns void language plpgsql as $$
begin
  if to_regclass('identity.deleted_accounts') is not null then
    execute 'insert into identity.deleted_accounts (user_id, deleted_at) values ($1, $2) on conflict do nothing'
      using person, at;
  end if;
end
$$;

-- What a person still holds identity-wide, in one line.
create function pg_temp.identity(person uuid) returns text language sql as $$
  select concat_ws(' ',
    coalesce(u.name, '-'), coalesce(u.phone, '-'), coalesce(u.username, '-'),
    'deleted ' || coalesce(u.deleted_at::text, '-'),
    'logins ' || (select count(*) from identity.user_logins l where l.user_id = person),
    'auth_phone ' || (select count(*) from auth.users a where a.id = person and (a.phone is not null or a.phone_confirmed_at is not null)),
    'phone_identity ' || (select count(*) from auth.identities i where i.user_id = person and i.provider = 'phone'),
    'sessions ' || (select count(*) from auth.sessions s where s.user_id = person),
    'refresh ' || (select count(*) from auth.refresh_tokens r where r.user_id = person::text),
    'invites ' || (select count(*) from identity.invites i
                    where (i.used_by = person or i.id in (pg_temp.id('0008c1')))
                      and (i.name is not null or i.phone is not null
                           or (i.used_at is null and i.deleted_at is null))),
    'filters ' || (select count(*) from jobs.saved_filters f where f.user_id = person),
    'settings ' || (select count(*) from messaging.settings s where s.user_id = person),
    'push ' || (select count(*) from messaging.push_tokens p where p.user_id = person))
    from identity.users u where u.id = person
$$;

-- What a person still holds in one business, in one line.
create function pg_temp.in_business(business uuid, person uuid) returns text language sql as $$
  select concat_ws(' ',
    'live ' || (select count(*) from identity.memberships m
                 where m.business_id = business and m.user_id = person and m.deleted_at is null),
    'points ' || (select count(*) from jobs.job_events e
                   where e.business_id = business and e.user_id = person
                     and (e.lat is not null or e.lng is not null or e.accuracy_m is not null)),
    'notes ' || (select count(*) from ledger.fix_requests f
                  where f.business_id = business and f.tech_id = person and f.note is not null),
    'places ' || (select count(*) from jobs.picked_places p where p.business_id = business and p.user_id = person),
    'quiet ' || (select count(*) from messaging.quiet_hours q where q.business_id = business and q.user_id = person),
    'feedback ' || (select count(*) from support.feedback f
                     where f.business_id = business and f.user_id = person
                       and (f.text <> 'Removed' or f.device <> 'Removed')))
$$;

-- Everything of a person in one business, as rows, to compare before and after.
create function pg_temp.rows_in(business uuid, person uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(row(m.*)::text, ',' order by m.id) from identity.memberships m
      where m.business_id = business and m.user_id = person),
    (select string_agg(row(e.*)::text, ',' order by e.id) from jobs.job_events e
      where e.business_id = business and e.user_id = person),
    (select string_agg(row(f.*)::text, ',' order by f.id) from ledger.fix_requests f
      where f.business_id = business and f.tech_id = person),
    (select string_agg(row(p.*)::text, ',' order by p.place_id) from jobs.picked_places p
      where p.business_id = business and p.user_id = person),
    (select string_agg(row(q.*)::text, ',' order by q.starts) from messaging.quiet_hours q
      where q.business_id = business and q.user_id = person),
    (select string_agg(row(f.*)::text, ',' order by f.id) from support.feedback f
      where f.business_id = business and f.user_id = person))
$$;

-- Audit rows that name an id as business, actor or row.
create function pg_temp.audit_naming(thing uuid) returns integer language sql as $$
  select count(*)::int from audit.log l
   where l.business_id = thing or l.actor_user_id = thing or l.row_id = thing
$$;

-- The list of deleted accounts

create temp table refused as select
  pg_temp.delete(pg_temp.hal()) as hal, pg_temp.delete(pg_temp.mike()) as mike;
create temp table dani_delete as select pg_temp.delete(pg_temp.dani()) as answer;

select is(
  pg_temp.listed(pg_temp.dani()),
  jsonb_build_array(jsonb_build_object(
    'user_id', pg_temp.dani(),
    'deleted_at', (select deleted_at from identity.users where id = pg_temp.dani()))),
  'Given Dani deletes her account, when `identity.deleted_accounts` is read, then it has one row with her user id and her deletedAt, and nothing else'
);

create temp table first_listed as select pg_temp.listed(pg_temp.dani()) as rows;
create temp table dani_again as select pg_temp.delete(pg_temp.dani()) as answer;
select results_eq(
  $$select (select answer ->> 'outcome' from dani_again),
           jsonb_array_length(pg_temp.listed(pg_temp.dani())),
           pg_temp.listed(pg_temp.dani()) = (select rows from first_listed)$$,
  $$values ('deleted', 1, true)$$,
  'Given Dani deleted her account, when she sends delete again, then the list still has one row for her with the first time'
);

select results_eq(
  $$select hal ->> 'outcome', mike ->> 'outcome', pg_temp.listed(pg_temp.hal()), pg_temp.listed(pg_temp.mike())
      from refused$$,
  $$values ('started_job', 'open_balance', '[]'::jsonb, '[]'::jsonb)$$,
  'Given a delete that is refused (open balance or started job), when the list is read, then it has no row for that person'
);

-- Otto deleted his account before this change. A fresh test database has no such account from
-- before the migration, so the migration's backfill step is run again here.
select pg_temp.fails_with_state('select identity.backfill_deleted_accounts()');
select is(
  pg_temp.listed(pg_temp.otto()),
  jsonb_build_array(jsonb_build_object(
    'user_id', pg_temp.otto(), 'deleted_at', '2026-12-01 10:00:00+00'::timestamptz)),
  'Given an account deleted before this change, when the migration runs, then the list has a row for it with its deleted_at'
);

select columns_are(
  'identity', 'deleted_accounts',
  array['user_id', 'deleted_at'],
  'Given the list, when its columns are read, then it has no name, phone, username, email or other personal column'
);

select results_eq(
  $$select pg_temp.fails_with_state(format('update identity.deleted_accounts set deleted_at = now() where user_id = %L', pg_temp.dani())),
           pg_temp.fails_with_state(format('delete from identity.deleted_accounts where user_id = %L', pg_temp.dani())),
           pg_temp.fails_with_state('truncate identity.deleted_accounts'),
           pg_temp.listed(pg_temp.dani()) = (select rows from first_listed)$$,
  $$values ('P0001', 'P0001', 'P0001', true)$$,
  'Given the list, when anyone (the database owner too) updates, deletes or truncates, then the database refuses (append-only)'
);

select results_eq(
  $$select to_regprocedure('identity.erase_account_data(uuid,timestamp with time zone)') is not null,
           coalesce(pg_get_functiondef(to_regprocedure('identity.delete_my_account()'))
                      ~ 'identity\.erase_account_data\(', false),
           (select answer ->> 'outcome' from dani_delete),
           pg_temp.identity(pg_temp.dani()) like '- - - deleted % logins 0 auth_phone 0 phone_identity 0 sessions 0 refresh 0 invites 0 filters 0 settings 0 push 0'$$,
  $$values (true, true, 'deleted', true)$$,
  'Given Dani deletes her account, when the database is read, then every B323 delete test still passes (the identity steps now run through `identity.erase_account_data`)'
);

-- Re-erase a deleted account

-- The copy from before Dani's delete: her values come back, triggers off like a restore. In this
-- copy she still holds job b2 on the way.
create temp table dani_deleted_at as select deleted_at as at from identity.users where id = pg_temp.dani();
set local session_replication_role = replica;
update identity.users set name = 'Dani Bee', phone = '+15553570011', username = 'dani.b357', deleted_at = null
 where id = pg_temp.dani();
insert into identity.user_logins (user_id, email, password_hash)
  values (pg_temp.dani(), 'dani-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$dani');
update auth.users set phone = '+15553570011', phone_confirmed_at = now() where id = pg_temp.dani();
insert into auth.identities (provider_id, user_id, identity_data, provider)
  values (pg_temp.dani(), pg_temp.dani(), '{}', 'phone') on conflict do nothing;
insert into auth.sessions (id, user_id) values (pg_temp.id('0006a1'), pg_temp.dani());
insert into auth.refresh_tokens (token, user_id, session_id) values ('dani-357', pg_temp.dani(), pg_temp.id('0006a1'));
-- She joined Bright Home with an older number, so only her user row holds the phone of the open
-- Lock Co invite (a business she never joined).
update identity.invites set name = 'Dani Bee', phone = '+15553570911' where id = pg_temp.id('0008a1');
update identity.invites set name = 'Dani Bee', phone = '+15553570011', deleted_at = null where id = pg_temp.id('0008c1');
insert into jobs.saved_filters (business_id, user_id, name, filters) values
  (pg_temp.bright(), pg_temp.dani(), 'Dani B357 filter', '{}');
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.bright(), pg_temp.dani(), 'job_offer', false);
insert into messaging.push_tokens (user_id, token) values (pg_temp.dani(), 'ExponentPushToken[dani-357]');
update identity.memberships set active = true, deleted_at = null where id = pg_temp.id('0005a1');
update jobs.job_events set lat = 41.357357, lng = -73.357357, accuracy_m = 6
 where user_id = pg_temp.dani() and to_status in ('on_the_way', 'arrived');
update ledger.fix_requests set note = 'Dani B357 secret note' where tech_id = pg_temp.dani();
insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng) values
  (pg_temp.bright(), pg_temp.dani(), 'fake-357-dani', 'Brooklyn', '11215', 40.6635, -73.9826);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.bright(), pg_temp.dani(), '22:00', '07:00');
update support.feedback set text = 'Dani B357 feedback', device = 'Dani phone' where user_id = pg_temp.dani();
update jobs.jobs set status = 'on_the_way', tech_id = pg_temp.dani(), closed_at = null, closed_by = null
 where id = pg_temp.job('b2');
set local session_replication_role = origin;
-- A listed account whose user row is not in the copy.
select pg_temp.list_account(pg_temp.ghost(), now() - interval '1 day');

-- What must be kept, before the re-erase.
create temp table kept_before as select
  (select string_agg((to_jsonb(j) - 'updated_at')::text, '|' order by j.id) from jobs.jobs j
    where j.business_id = pg_temp.bright()) as jobs,
  (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
    where e.business_id = pg_temp.bright()) as lines,
  (select string_agg(t.tech_id || ' ' || t.cents, '|' order by t.tech_id)
     from (select tech_id, sum(cents) as cents from ledger.entries
            where business_id = pg_temp.bright() group by tech_id) t) as balances;
create temp table audit_before_runs as select id from audit.log;

create temp table account_run as select pg_temp.value_or_state('select platform.re_erase()') as answer;

select results_eq(
  $$select (select answer from account_run) !~ '^error',
           pg_temp.identity(pg_temp.dani()),
           (select deleted_at from identity.users where id = pg_temp.dani()) = (select at from dani_deleted_at)$$,
  $$values (true, '- - - deleted ' || (select at from dani_deleted_at)::text
                  || ' logins 0 auth_phone 0 phone_identity 0 sessions 0 refresh 0 invites 0 filters 0 settings 0 push 0', true)$$,
  'Given a copy restored from before Dani deleted her account, with her name, phone, username, login email and password, sessions, invites, saved filters, notification settings and push tokens back, when `platform.re_erase()` runs, then they are gone or null again and her user row is soft deleted with her listed time'
);

select is(
  pg_temp.in_business(pg_temp.bright(), pg_temp.dani()),
  'live 0 points 0 notes 0 places 0 quiet 0 feedback 0',
  'Given that copy with Dani''s live memberships, when re-erase runs, then each is ended and her GPS points, fix request notes, picked places, quiet hours and feedback text there are gone, as after the delete'
);

select results_eq(
  $$select j.status, j.tech_id, u.deleted_at is not null, u.name,
           (select count(*)::int from identity.memberships m where m.user_id = pg_temp.dani() and m.deleted_at is null)
      from jobs.jobs j, identity.users u
     where j.id = pg_temp.job('b2') and u.id = pg_temp.dani()$$,
  $$values ('on_the_way'::text, pg_temp.dani(), true, null::text, 0)$$,
  'Given that copy where Dani still has a started job, when re-erase runs, then she is erased anyway (the delete was already done)'
);

select results_eq(
  $$select (select answer from account_run) !~ '^error',
           (select count(*)::int from identity.users where id = pg_temp.ghost()),
           (select count(*)::int from auth.users where id = pg_temp.ghost()),
           pg_temp.audit_naming(pg_temp.ghost())$$,
  $$values (true, 0, 0, 0)$$,
  'Given a listed account whose user row and auth login are not in the copy, when re-erase runs, then nothing fails and nothing changes'
);

select results_eq(
  $$select (select answer from account_run) !~ '^error', i.name, i.phone, i.deleted_at is not null
      from identity.invites i where i.id = pg_temp.id('0008c1')$$,
  $$values (true, null::text, null::text, true)$$,
  'Given a copy where an open invite from a business Dani never joined holds the phone of her user row only, when re-erase runs, then its name and phone are gone and it is closed (accounts replay before member erases)'
);

-- Re-erase an erased member

-- The newer list: Erin erased in Bright Home two days ago (she is still in Lock Co), Fay in
-- Bright Home three days ago and in Lock Co two days ago, Gil in Bright Home five days ago (he
-- joined again since), and two rows whose business or person is not in the copy. This copy still
-- holds all their data from before.
insert into identity.erased_members (business_id, user_id, erased_at) values
  (pg_temp.bright(), pg_temp.erin(), now() - interval '2 days'),
  (pg_temp.bright(), pg_temp.fay(), now() - interval '3 days'),
  (pg_temp.lock_co(), pg_temp.fay(), now() - interval '2 days'),
  (pg_temp.bright(), pg_temp.gil(), now() - interval '5 days'),
  (pg_temp.gone_business(), pg_temp.erin(), now() - interval '4 days'),
  (pg_temp.bright(), pg_temp.ghost(), now() - interval '4 days');
create temp table members_before as select
  pg_temp.rows_in(pg_temp.lock_co(), pg_temp.erin()) as erin_lock_co,
  pg_temp.rows_in(pg_temp.bright(), pg_temp.gil()) as gil_bright;

create temp table member_run as select pg_temp.value_or_state('select platform.re_erase()') as answer;

select results_eq(
  $$select (select answer from member_run) !~ '^error', pg_temp.in_business(pg_temp.bright(), pg_temp.erin())$$,
  $$values (true, 'live 0 points 0 notes 0 places 0 quiet 0 feedback 0')$$,
  'Given a copy restored from before the owner erased Dani in Bright Home, when re-erase runs, then her Bright Home membership is ended and her points, fix request notes, picked places, quiet hours and feedback text there are gone'
);

select results_eq(
  $$select (select answer from member_run) !~ '^error', name, phone, deleted_at
      from identity.users where id = pg_temp.erin()$$,
  $$values (true, 'Erin Ess'::text, '+15553570020'::text, null::timestamptz)$$,
  'Given that copy where Dani is still in Lock Co, when re-erase runs, then her name and phone stay (Lock Co still knows her), as after the live erase'
);

select results_eq(
  $$select (select answer from member_run) !~ '^error', name, phone, username,
           (select count(*)::int from identity.user_logins l where l.user_id = pg_temp.fay()),
           (select count(*)::int from identity.memberships m where m.user_id = pg_temp.fay() and m.deleted_at is null)
      from identity.users where id = pg_temp.fay()$$,
  $$values (true, null::text, null::text, null::text, 0, 0)$$,
  'Given Dani erased in Bright Home and later in Lock Co, both listed, when re-erase runs on a copy from before both, then her name, phone, username and login are gone'
);

select results_eq(
  $$select (select answer from member_run) !~ '^error',
           pg_temp.rows_in(pg_temp.bright(), pg_temp.gil()) = (select gil_bright from members_before),
           pg_temp.in_business(pg_temp.bright(), pg_temp.gil())$$,
  $$values (true, true, 'live 1 points 2 notes 1 places 1 quiet 1 feedback 1')$$,
  'Given a copy where Dani joined Bright Home again after her erase there (B284), when re-erase runs, then her new membership and data stay'
);

select results_eq(
  $$select (select answer from member_run) !~ '^error',
           (select count(*)::int from identity.businesses where id = pg_temp.gone_business()),
           (select count(*)::int from identity.users where id = pg_temp.ghost()),
           (select count(*)::int from identity.memberships
             where business_id = pg_temp.gone_business() or user_id = pg_temp.ghost()),
           pg_temp.audit_naming(pg_temp.gone_business()) + pg_temp.audit_naming(pg_temp.ghost())$$,
  $$values (true, 0, 0, 0, 0)$$,
  'Given a listed erase whose business or person is not in the copy, when re-erase runs, then nothing fails and nothing changes'
);

-- Replay as a whole

-- The copy from before Key Pro erased its customer Cleo and its member Tess, and before Nora
-- (in no business) deleted her account. Tess's and Nora's rows were never cleared in this
-- database; Cleo's values come back with triggers off. Every earlier stage is clean now.
set local session_replication_role = replica;
update customers.customers set phone = '+15553573335', name = 'Cleo Sea', email = 'cleo-b357@example.com',
       last_address = '5 Main St', deleted_at = null
 where id = pg_temp.id('0004f5');
set local session_replication_role = origin;
insert into platform.erased_customers (business_id, customer_id, erased_at)
  values (pg_temp.key_pro(), pg_temp.id('0004f5'), now() - interval '1 day');
insert into identity.erased_members (business_id, user_id, erased_at)
  values (pg_temp.key_pro(), pg_temp.tess(), now() - interval '1 day');
select pg_temp.list_account(pg_temp.nora(), now() - interval '1 day');

create temp table whole_first as select pg_temp.value_or_state('select platform.re_erase()') as answer;
create temp table audit_after_first as select id from audit.log;
create temp table whole_second as select pg_temp.value_or_state('select platform.re_erase()') as answer;

select results_eq(
  $$select (select answer from whole_first), (select answer from whole_second),
           (select count(*)::int from audit.log where id not in (select id from audit_after_first))$$,
  $$values ('3', '0', 0)$$,
  'Given a copy with an erased customer, an erased member and a deleted account to replay, when re-erase runs, then it answers 3, and a second run answers 0 and writes no audit row'

);

-- Tess (Key Pro) gets one identity.users row in Key Pro. Nora is in no business, so the users
-- trigger has no business to write in and the own-login kind of row holds no values (as the
-- live delete): no row for her, and none of her values anywhere.
select results_eq(
  $$select (count(*) filter (where l.row_id = pg_temp.tess()))::int,
           (count(*) filter (where l.row_id = pg_temp.nora()))::int,
           coalesce(bool_and(l.changed_columns @> array['name', 'phone', 'username']), false),
           coalesce(bool_and(l.before ->> 'name' = 'changed' and l.after ->> 'name' = 'changed'
                             and l.before ->> 'phone' = 'changed' and l.after ->> 'phone' = 'changed'
                             and l.before ->> 'username' = 'changed' and l.after ->> 'username' = 'changed'), false),
           (select count(*)::int
              from audit.log a
             cross join lateral (
               select value from jsonb_each_text(coalesce(a.before, '{}'))
               union all select value from jsonb_each_text(coalesce(a.after, '{}'))) kv
             where a.id not in (select id from audit_before_runs)
               and kv.value ~ '(5553570|Dani Bee|Erin Ess|Fay Eff|Tess Tee|Nora Enn|b357|B357|Dani phone|Erin phone|41\.357357)')
      from audit.log l
     where l.table_name = 'identity.users' and l.row_id in (pg_temp.nora(), pg_temp.tess())
       and l.changed_columns @> array['name']
       and l.id not in (select id from audit_before_runs)$$,
  $$values (1, 0, true, true, 0)$$,
  'Given a re-erase of a person, when the audit log is read, then the changed personal columns show "changed" and no audit row holds an old value'
);

select results_eq(
  $$select k.jobs = (select string_agg((to_jsonb(j) - 'updated_at')::text, '|' order by j.id) from jobs.jobs j
                      where j.business_id = pg_temp.bright()),
           k.lines = (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
                       where e.business_id = pg_temp.bright()),
           k.balances = (select string_agg(t.tech_id || ' ' || t.cents, '|' order by t.tech_id)
                           from (select tech_id, sum(cents) as cents from ledger.entries
                                  where business_id = pg_temp.bright() group by tech_id) t),
           (select count(*)::int from jobs.jobs where tech_id = pg_temp.dani()),
           identity.member_name(pg_temp.bright(), pg_temp.dani()),
           (select answer from account_run) !~ '^error'
      from kept_before k$$,
  $$values (true, true, true, 3, null::text, true)$$,
  'Given a re-erase of a person, when jobs, job amounts, ledger lines and balances are read, then they are unchanged and the person reads as "Removed person"'
);

-- Permissions

set local role jovi_api;
create temp table api_tries as
  select pg_temp.fails_with_state('select count(*) from identity.deleted_accounts') as reading,
         pg_temp.fails_with_state('insert into identity.deleted_accounts (user_id, deleted_at) values (gen_random_uuid(), now())') as writing;
reset role;
select results_eq(
  'select reading, writing from api_tries',
  $$values ('42501', '42501')$$,
  'Given the API role, when it reads or writes `identity.deleted_accounts`, then it is refused'
);

create temp table member_reads (who text, answer text);
grant insert on member_reads to authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', pg_temp.avi(), 'role', 'authenticated', 'business_id', pg_temp.bright(),
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
set local role authenticated;
insert into member_reads select 'owner', pg_temp.value_or_state('select count(*) from identity.deleted_accounts');
reset role;
select set_config('request.jwt.claims', json_build_object(
  'sub', pg_temp.mike(), 'role', 'authenticated', 'business_id', pg_temp.bright(),
  'permissions', json_build_array('job.accept'))::text, true);
set local role authenticated;
insert into member_reads select 'tech', pg_temp.value_or_state('select count(*) from identity.deleted_accounts');
reset role;
select results_eq(
  $$select (select string_agg(who || ' ' || coalesce(answer, 'null'), ', ' order by who) from member_reads),
           coalesce((select relrowsecurity from pg_class where oid = to_regclass('identity.deleted_accounts')), false),
           (select count(*)::int from pg_policies where schemaname = 'identity' and tablename = 'deleted_accounts')$$,
  $$values ('owner error 42501, tech error 42501', true, 0)$$,
  'Given a signed-in owner or tech, when they read `identity.deleted_accounts`, then they get no row (RLS, no policy, no grant)'
);

select results_eq(
  $$select pg_temp.runners('identity.erase_account_data(uuid,timestamp with time zone)'),
           pg_temp.runners('identity.re_erase_member(uuid,uuid,timestamp with time zone)'),
           pg_temp.runners('identity.re_erase_account(uuid,timestamp with time zone)')$$,
  $$values ('{}'::text[], '{}'::text[], '{}'::text[])$$,
  'Given anon, authenticated, service_role or the API role, when they call `identity.erase_account_data`, `identity.re_erase_member` or `identity.re_erase_account` directly, then they are refused (granted to no one)'
);

select results_eq(
  $$select (select answer from member_run) !~ '^error',
           pg_temp.rows_in(pg_temp.lock_co(), pg_temp.erin()) = (select erin_lock_co from members_before),
           pg_temp.in_business(pg_temp.lock_co(), pg_temp.erin())$$,
  $$values (true, true, 'live 1 points 2 notes 1 places 1 quiet 1 feedback 1')$$,
  'Given a listed member erase of business A, when re-erase runs, then the person''s membership, points and values in business B are unchanged'
);

-- Notes and days off alone (B624): each is a reason to erase again.
insert into identity.member_notes (business_id, user_id, notes) values
  (pg_temp.bright(), pg_temp.erin(), 'Has the van keys'), (pg_temp.lock_co(), pg_temp.erin(), 'Kept');
select platform.re_erase();
select results_eq(
  $$select business_id, notes from identity.member_notes where user_id = pg_temp.erin()$$,
  $$values (pg_temp.lock_co(), 'Kept'::text)$$,
  'Given a copy where only the notes about an erased member are back, when re-erase runs, then they are gone, and business B keeps its own'
);
insert into identity.time_off (id, business_id, user_id, first_day, last_day, created_by) values
  (gen_random_uuid(), pg_temp.bright(), pg_temp.erin(), '2027-01-04', '2027-01-05', pg_temp.gil()),
  (gen_random_uuid(), pg_temp.lock_co(), pg_temp.erin(), '2027-01-04', '2027-01-05', pg_temp.gil());
select platform.re_erase();
select results_eq(
  $$select business_id from identity.time_off where user_id = pg_temp.erin()$$,
  $$values (pg_temp.lock_co())$$,
  'And the same when only the days off are back'
);

select * from finish();
rollback;
