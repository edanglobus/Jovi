-- B386 acceptance: a restore closes again a business that closed with its sole owner's deleted
-- account; B398: the replay counts each kind apart.
-- Spec: agent-os/specs/2026-12-22-1806-restore-closed-businesses
-- Live deletes run through identity.delete_my_account as jovi_api. The copy from before a close is
-- made by putting old values back with triggers off (replica mode) and adding the newer list rows,
-- as erased.sh apply does.
-- Bright Home: Avi (sole owner, deletes live), Pat (co-owner who left before, live again in the
-- copy), Tom (tech only here), Kim (also in Lock Co). Lock Co: Leo. Key Pro: Sam deletes, Lee
-- stays. Door Co: Dov, closed 3 days ago. Erin and Fay were techs in Lock Co and Door Co, erased in
-- Lock Co 5 days and 1 day ago. Erased in Lock Co 5 days ago too, before the backup: Ines (also in
-- Gate Co, closed 3 days ago; then a new Lock Co invite), Gus (left Mill Co later, new Lock Co invite, old feedback left), Jon
-- (joined Mill Co later). Mill Co: Mia, her account is listed but the business is not. Old Co
-- closed before this change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000386' || s)::uuid
$$;

-- Fixtures, written as the database owner. Businesses 00000x, people 0001xx, roles 0003xx.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555386' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a4', '0014'),
                 ('a5', '0015'), ('a6', '0016'), ('a7', '0017'), ('a8', '0018'), ('a9', '0019'),
                 ('aa', '0020'), ('b0', '0030'), ('b1', '0031'), ('b2', '0032')) v (p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id('0001' || p), '+1555386' || n, name
    from (values ('a0', '0010', 'Avi'), ('a1', '0011', 'Tom'), ('a2', '0012', 'Kim'),
                 ('a3', '0013', 'Leo'), ('a4', '0014', 'Sam'), ('a5', '0015', 'Lee'),
                 ('a6', '0016', 'Erin'), ('a7', '0017', 'Fay'), ('a8', '0018', 'Dov'),
                 ('a9', '0019', 'Mia'), ('aa', '0020', 'Pat'),
                 ('b0', '0030', 'Ines'), ('b1', '0031', 'Gus'), ('b2', '0032', 'Jon')) v (p, n, name);
insert into identity.user_logins (user_id, email, password_hash) values
  (pg_temp.id('0001a6'), 'erin-b386@example.com', '$argon2id$v=19$m=19456,t=2,p=1$erin'),
  (pg_temp.id('0001a7'), 'fay-b386@example.com', '$argon2id$v=19$m=19456,t=2,p=1$fay'),
  (pg_temp.id('0001b0'), 'ines-b386@example.com', '$argon2id$v=19$m=19456,t=2,p=1$ines'),
  (pg_temp.id('0001b1'), 'gus-b386@example.com', '$argon2id$v=19$m=19456,t=2,p=1$gus'),
  (pg_temp.id('0001b2'), 'jon-b386@example.com', '$argon2id$v=19$m=19456,t=2,p=1$jon');
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id('0000' || b), name, 'America/New_York', 40
    from (values ('0a', 'Bright Home'), ('0b', 'Lock Co'), ('0c', 'Key Pro'), ('0d', 'Door Co'),
                 ('0e', 'Mill Co'), ('0f', 'Old Co'), ('01', 'Gate Co')) v (b, name);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id('0003' || b || r), pg_temp.id('00000' || b), key, key
    from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1']) b,
         (values ('1', 'owner'), ('2', 'technician')) v (r, key);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r, identity.permissions p
   where r.key = 'owner' and r.id::text like '%0003860003%';
insert into identity.memberships (business_id, user_id, role_id, created_at)
  select pg_temp.id('00000' || b), pg_temp.id('0001' || p), pg_temp.id('0003' || b || r),
         now() - interval '30 days'
    from (values ('a', 'a0', '1'), ('a', 'a1', '2'), ('a', 'a2', '2'), ('b', 'a2', '2'),
                 ('b', 'a3', '1'), ('c', 'a4', '1'), ('c', 'a5', '1'), ('d', 'a8', '1'),
                 ('b', 'a6', '2'), ('d', 'a6', '2'), ('b', 'a7', '2'), ('d', 'a7', '2'),
                 ('e', 'a9', '1')) v (b, p, r);
insert into identity.memberships (business_id, user_id, role_id, active, created_at, deleted_at) values
  (pg_temp.id('00000a'), pg_temp.id('0001aa'), pg_temp.id('0003a1'), false,
   now() - interval '30 days', now() - interval '2 days');
insert into identity.memberships (business_id, user_id, role_id, active, created_at, deleted_at)
  select pg_temp.id('00000' || b), pg_temp.id('0001' || p), pg_temp.id('0003' || b || '2'),
         ended is null, now() - began, now() - ended
    from (values ('b', 'b0', interval '30 days', interval '5 days'),
                 ('1', 'b0', '30 days', null),
                 ('b', 'b1', '30 days', '5 days'), ('e', 'b1', '30 days', '1 day'),
                 ('b', 'b2', '30 days', '5 days'), ('e', 'b2', '1 day', null)) v (b, p, began, ended);
update identity.businesses set deleted_at = now() - interval '3 days' where id = pg_temp.id('000001');
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by, created_at)
  select pg_temp.id('00000b'), '+1555386' || n, name, 40, sha256(('b386' || n)::bytea),
         now() + interval '6 days', pg_temp.id('0001a3'), now() - interval '1 hour'
    from (values ('0030', 'Ines'), ('0031', 'Gus')) v (n, name);
insert into support.feedback (business_id, user_id, text, screen, app_version, device) values
  (pg_temp.id('00000b'), pg_temp.id('0001b1'), 'Gus feedback', 'board', '1.0.0', 'Gus phone');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.id('00000a'), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.id('00000a'), '+15553863331', 'Carla', '1 Main St', 1),
  (pg_temp.id('0004f2'), pg_temp.id('00000b'), '+15553863332', 'Cleo', '2 Main St', 0);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by)
  select pg_temp.id('0002' || j), pg_temp.id('00000a'), pg_temp.id('0004f1'), pg_temp.id('0004e1'),
         'done', pg_temp.id('0001a1'), '1 Main St', false, now(), now(), pg_temp.id('0001a0'),
         pg_temp.id('0001a0')
    from unnest(array['b1', 'b2']) j;
-- Tom's lines net to zero, so nothing blocks Avi's delete.
insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by)
  select pg_temp.id('00000a'), pg_temp.id('0001a1'), pg_temp.id('0002' || j), 'job', cents,
         pg_temp.id('0001a0')
    from (values ('b1', 5000), ('b2', -5000)) v (j, cents);
-- Old Co: closed before this change, as delete_my_account left it.
update identity.businesses set deleted_at = '2026-12-01 10:00:00+00' where id = pg_temp.id('00000f');
select audit.record(pg_temp.id('00000f'), null, 'business.close', 'identity.businesses',
                    pg_temp.id('00000f'), null, null, null);

-- Runs one statement as a role for one caller: its single value, or "error <sqlstate>".
create function pg_temp.call_as(who text, person uuid, statement text) returns text
language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', person, 'role', 'authenticated', 'business_id', pg_temp.id('00000b'))::text, true);
  execute format('set local role %I', who);
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;
-- The same as the database owner.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;
-- The statement's value, with everything it wrote undone.
create function pg_temp.try_undone(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  raise exception '%', answer using errcode = 'JV386';
exception when sqlstate 'JV386' then
  return sqlerrm;
when others then
  return 'error ' || sqlstate;
end
$$;
-- The whole list row of a business as json; null without a row or a table.
create function pg_temp.listed(business uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select to_jsonb(l) from identity.closed_businesses l where l.business_id = $1'
    into answer using business;
  return answer;
exception when undefined_table then
  return null;
end
$$;
-- Adds a list row, as erased.sh apply does; a missing table fails the tests that read it.
create function pg_temp.list_business(business uuid, at timestamptz) returns void language plpgsql as $$
begin
  if to_regclass('identity.closed_businesses') is not null then
    execute 'insert into identity.closed_businesses (business_id, closed_at) values ($1, $2)'
      using business, at;
  end if;
end
$$;
create function pg_temp.closed_at(business uuid) returns timestamptz language sql as $$
  select b.deleted_at from identity.businesses b where b.id = business
$$;
create function pg_temp.sessions(person uuid) returns bigint language sql as $$
  select count(*) from auth.sessions s where s.user_id = person
$$;
-- Name and logins a person still holds.
create function pg_temp.person(person uuid) returns text language sql as $$
  select concat_ws(' ', coalesce(u.name, '-'),
                   (select count(*) from identity.user_logins l where l.user_id = u.id))
    from identity.users u where u.id = person
$$;
-- Open Lock Co invites to a phone.
create function pg_temp.open_invites(to_phone text) returns bigint language sql as $$
  select count(*) from identity.invites i
   where i.business_id = pg_temp.id('00000b') and i.phone = to_phone and i.name is not null
     and i.deleted_at is null and i.used_at is null
$$;
-- Memberships (all but one person's), jobs and ledger lines of a business, to compare.
create function pg_temp.rows_of(business uuid, but uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(row(m.*)::text, ',' order by m.id) from identity.memberships m
      where m.business_id = business and m.user_id is distinct from but),
    (select string_agg(row(j.*)::text, ',' order by j.id) from jobs.jobs j where j.business_id = business),
    (select string_agg(row(e.*)::text, ',' order by e.id) from ledger.entries e where e.business_id = business))
$$;

-- The list of closed businesses

create temp table live as
  select pg_temp.call_as('jovi_api', pg_temp.id('0001a0'),
                         'select identity.delete_my_account(true) ->> ''outcome''') as avi,
         pg_temp.call_as('jovi_api', pg_temp.id('0001a4'),
                         'select identity.delete_my_account(true) ->> ''outcome''') as sam;

select results_eq(
  $$select avi, pg_temp.listed(pg_temp.id('00000a')) from live$$,
  $$select 'deleted', jsonb_build_object('business_id', b.id, 'closed_at', b.deleted_at)
      from identity.businesses b where b.id = pg_temp.id('00000a')$$,
  'Given a sole owner deletes their account, when `identity.closed_businesses` is read, then it has one row with the business id and its close time, and nothing else'
);

select results_eq(
  $$select sam, to_regclass('identity.closed_businesses') is not null,
           pg_temp.listed(pg_temp.id('00000c')), pg_temp.closed_at(pg_temp.id('00000c')) from live$$,
  $$values ('deleted', true, null::jsonb, null::timestamptz)$$,
  'Given an owner with a co-owner deletes their account, when the list is read, then it has no row for that business and the business stays open'
);

-- A fresh test database has no close from before the migration, so its backfill step runs again.
select pg_temp.try('select identity.backfill_closed_businesses()');
select is(
  pg_temp.listed(pg_temp.id('00000f')),
  jsonb_build_object('business_id', pg_temp.id('00000f'), 'closed_at', '2026-12-01 10:00:00+00'::timestamptz),
  'Given a business closed before this change, when the migration runs, then the list has a row for it with its deleted_at'
);

select results_eq(
  $$select pg_temp.try('update identity.closed_businesses set closed_at = now()'),
           pg_temp.try('delete from identity.closed_businesses'),
           pg_temp.try('truncate identity.closed_businesses')$$,
  $$values ('error P0001', 'error P0001', 'error P0001')$$,
  'Given the closed list, when the database owner updates, deletes or truncates it, then the database refuses (append-only)'
);

-- The copy from before the closes.
create temp table closed_live as select pg_temp.closed_at(pg_temp.id('00000a')) as at;
set local session_replication_role = replica;
update identity.businesses set deleted_at = null where id = pg_temp.id('00000a');
update identity.users set name = 'Avi', phone = '+15553860010', deleted_at = null
 where id = pg_temp.id('0001a0');
update identity.memberships set active = true, deleted_at = null
 where user_id in (pg_temp.id('0001a0'), pg_temp.id('0001aa'));
insert into auth.sessions (id, user_id) values
  (pg_temp.id('0006a1'), pg_temp.id('0001a1')), (pg_temp.id('0006a2'), pg_temp.id('0001a2'));
set local session_replication_role = origin;
insert into platform.erased_customers (business_id, customer_id, erased_at) values
  (pg_temp.id('00000b'), pg_temp.id('0004f2'), now() - interval '1 day');
insert into identity.erased_members (business_id, user_id, erased_at) values
  (pg_temp.id('00000b'), pg_temp.id('0001a6'), now() - interval '5 days'),
  (pg_temp.id('00000b'), pg_temp.id('0001a7'), now() - interval '1 day'),
  (pg_temp.id('00000b'), pg_temp.id('0001b0'), now() - interval '5 days'),
  (pg_temp.id('00000b'), pg_temp.id('0001b1'), now() - interval '5 days'),
  (pg_temp.id('00000b'), pg_temp.id('0001b2'), now() - interval '5 days');
insert into identity.deleted_accounts (user_id, deleted_at) values
  (pg_temp.id('0001a8'), now() - interval '3 days'), (pg_temp.id('0001a9'), now() - interval '2 days');
select pg_temp.list_business(pg_temp.id('00000d'), now() - interval '3 days');
select pg_temp.list_business(pg_temp.id('0000ff'), now() - interval '3 days');

create temp table before_run as select
  pg_temp.rows_of(pg_temp.id('00000a'), pg_temp.id('0001a0')) as bright,
  (select string_agg(row(m.*)::text, ',' order by m.id) from identity.memberships m
    where m.business_id = pg_temp.id('00000b')
      and m.user_id in (pg_temp.id('0001a2'), pg_temp.id('0001a3'))) as lock_co_people,
  (select row(b.*)::text from identity.businesses b where b.id = pg_temp.id('00000b')) as lock_co;
create temp table audit_before as select id from audit.log;
create temp table run as
  select pg_temp.try_undone('select platform.re_erase()') as total,
         null::text as counts, null::text as again, null::int as again_audit;
update run set counts = pg_temp.try('select c::text from platform.re_erase_counts() c');
create temp table audit_after as select id from audit.log;
create temp table people_first as
  select pg_temp.person(pg_temp.id('0001a6')) as erin, pg_temp.person(pg_temp.id('0001a7')) as fay;
update run set again = pg_temp.try('select platform.re_erase()');
update run set again_audit = (select count(*) from audit.log where id not in (select id from audit_after));

-- Close again

select results_eq(
  $$select pg_temp.closed_at(pg_temp.id('00000a')) = (select at from closed_live),
           pg_temp.closed_at(pg_temp.id('00000d')) = now() - interval '3 days',
           (select string_agg(right(l.row_id::text, 1) || ' ' || (l.actor_user_id is null)::text
                                || ' ' || (l.before is null and l.after is null)::text, ', ' order by l.row_id)
              from audit.log l
             where l.action = 'business.close' and l.id not in (select id from audit_before))$$,
  $$values (true, true, 'a true true, d true true')$$,
  'Given a copy from before the close, when re-erase runs, then the business is closed at its listed time with a business.close audit row'
);

select results_eq(
  $$select pg_temp.closed_at(pg_temp.id('00000a')) is not null,
           pg_temp.sessions(pg_temp.id('0001a1')), pg_temp.sessions(pg_temp.id('0001a2')),
           pg_temp.rows_of(pg_temp.id('00000a'), pg_temp.id('0001a0')) = (select bright from before_run)$$,
  $$values (true, 0::bigint, 1::bigint, true)$$,
  'Given that copy, when re-erase runs, then a member with no other business loses their sessions, a member with another business keeps them, and memberships, jobs and ledger lines of other people are unchanged'
);

select results_eq(
  $$select (select count(*) from identity.memberships m
             where m.business_id = pg_temp.id('00000a') and m.user_id = pg_temp.id('0001aa')
               and m.role_id = pg_temp.id('0003a1') and m.active and m.deleted_at is null),
           pg_temp.closed_at(pg_temp.id('00000a')) is not null$$,
  $$values (1::bigint, true)$$,
  'Given that copy still shows another live owner there, when re-erase runs, then the listed business closes anyway (the original really closed it)'
);

select results_eq(
  $$select (select counts from run) !~ '^error', pg_temp.person(pg_temp.id('0001a9')),
           pg_temp.closed_at(pg_temp.id('00000e'))$$,
  $$values (true, '- 0', null::timestamptz)$$,
  'Given a business that is not listed, when the replay erases its only owner in the copy, then it stays open'
);

select results_eq(
  $$select (select counts from run) !~ '^error', pg_temp.listed(pg_temp.id('0000ff')) is not null,
           (select count(*) from identity.businesses where id = pg_temp.id('0000ff')),
           (select count(*) from audit.log where business_id = pg_temp.id('0000ff'))$$,
  $$values (true, true, 0::bigint, 0::bigint)$$,
  'Given a listed business that is not in the copy, when re-erase runs, then nothing fails and nothing changes'
);

select results_eq(
  $$select counts !~ '^error', again, again_audit from run$$,
  $$values (true, '0', 0)$$,
  'Given a replayed copy, when re-erase runs again, then it answers 0 and writes no audit row'
);

select results_eq(
  $$select erin, pg_temp.person(pg_temp.id('0001a6')), pg_temp.closed_at(pg_temp.id('00000d')) is not null
      from people_first$$,
  $$values ('Erin 1', 'Erin 1', true)$$,
  'Given a person erased in one business while their other business was open, when that one closed later and re-erase runs twice, then their name and login stay'
);

select is(
  (select fay from people_first), '- 0',
  'Given a person erased in one business after their other business closed, when re-erase runs, then their name and login are gone'
);

select results_eq(
  $$select pg_temp.person(pg_temp.id('0001b0')), pg_temp.open_invites('+15553860030')$$,
  $$values ('Ines 1', 1::bigint)$$,
  'Given a person erased in one business, whose other business closed later and who then got a new invite there, when re-erase runs, then their name, login and the new invite stay'
);

select results_eq(
  $$select pg_temp.person(pg_temp.id('0001b1')), pg_temp.open_invites('+15553860031'),
           (select f.text || ' ' || f.device from support.feedback f where f.user_id = pg_temp.id('0001b1'))$$,
  $$values ('Gus 1', 1::bigint, 'Removed Removed')$$,
  'Given a person erased in one business who later left their other business, when re-erase runs, then their name, login and a newer invite stay, and what the erase missed there is cleared'
);

select is(
  pg_temp.person(pg_temp.id('0001b2')), 'Jon 1',
  'Given a person erased in their last business who joined another business later, when re-erase runs, then their new name and login stay'
);

-- Counts (B398): Cleo; Erin, Fay and Gus; Avi, Dov and Mia; Bright Home and Door Co.

select results_eq(
  'select counts, total from run',
  $$values ('(1,3,3,2)', '9')$$,
  'Given a copy with a customer, a member, an account and a business to replay, when `platform.re_erase_counts()` runs, then it answers each count apart and `platform.re_erase()` answers their sum'
);

-- Permissions

select results_eq(
  $$select who || ' ' || step, pg_temp.call_as(who, person, statement)
      from (values ('jovi_api', pg_temp.id('0001a3')), ('authenticated', pg_temp.id('0001a3')),
                   ('authenticated', pg_temp.id('0001a2'))) r (who, person),
           (values ('read', 'select count(*) from identity.closed_businesses'),
                   ('write', 'insert into identity.closed_businesses values (gen_random_uuid(), now())')) s (step, statement)
     order by 1$$,
  $$values ('authenticated read', 'error 42501'), ('authenticated read', 'error 42501'),
           ('authenticated write', 'error 42501'), ('authenticated write', 'error 42501'),
           ('jovi_api read', 'error 42501'), ('jovi_api write', 'error 42501')$$,
  'Given the API role, an owner or a tech, when they read or write `identity.closed_businesses`, then they are refused'
);

select is(
  (select array_agg(f || ' ' || coalesce((select string_agg(r, ',')
             from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
            where has_function_privilege(r, to_regprocedure(f), 'execute')),
           case when to_regprocedure(f) is null then 'missing' else 'no one' end) order by f)
     from unnest(array['identity.close_business(uuid,uuid,timestamptz)',
                       'identity.re_close_business(uuid,timestamptz)',
                       'platform.re_erase_counts()']) f),
  array['identity.close_business(uuid,uuid,timestamptz) no one',
        'identity.re_close_business(uuid,timestamptz) no one', 'platform.re_erase_counts() no one'],
  'Given anon, authenticated, service_role or the API role, when they call `identity.close_business`, `identity.re_close_business` or `platform.re_erase_counts`, then they are refused (granted to no one)'
);

select results_eq(
  $$select pg_temp.closed_at(pg_temp.id('00000a')) is not null,
           (select row(b.*)::text from identity.businesses b where b.id = pg_temp.id('00000b')) = r.lock_co,
           (select string_agg(row(m.*)::text, ',' order by m.id) from identity.memberships m
             where m.business_id = pg_temp.id('00000b')
               and m.user_id in (pg_temp.id('0001a2'), pg_temp.id('0001a3'))) = r.lock_co_people
      from before_run r$$,
  $$values (true, true, true)$$,
  'Given a listed close of business A, when re-erase runs, then business B is unchanged'
);

select * from finish();
rollback;
