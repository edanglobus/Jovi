-- B284 acceptance: a person erased in one business but live in another may be invited again and
-- join. identity.member_name answers their name only with a membership made after their newest
-- erase there, and identity.erase_member can erase them again (a new identity.erased_members row).
-- Spec: agent-os/specs/2026-12-19-0937-rejoin-after-erase
-- Business A is Key Pro (owner Olivia), business B is Lock Co (owner Leo). Dani is a tech of
-- both. Stand ins: Otto is another tech of A; Sam was never erased; Lena left A earlier; Pat has
-- no membership in A; Gus was removed (deleted_at) as a person.
-- One test runs in one transaction, so now() never moves: fixtures are made 30 days ago and the
-- first erase is moved to yesterday (trigger off for that one fixture update), so the rejoin and
-- the second erase happen "today", after it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids end in 000284xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles 0003xx,
-- customers and job types 0004xx, memberships 0005xx, ledger lines 0007xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000284' || s)::uuid
$$;
create function pg_temp.a() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olivia() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.otto() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.lena() returns uuid language sql immutable as $$ select pg_temp.id('0001a4') $$;
create function pg_temp.gus() returns uuid language sql immutable as $$ select pg_temp.id('0001a5') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.pat() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;

-- Fixtures, written as the database owner, 30 days ago.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555284' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a4', '0014'),
                 ('a5', '0015'), ('b0', '0030'), ('b1', '0031')) v (p, n);
insert into identity.users (id, phone, name, username, deleted_at) values
  (pg_temp.olivia(), '+15552840010', 'Olivia', null, null),
  (pg_temp.dani(), '+15552840011', 'Dani', 'dani.r', null),
  (pg_temp.otto(), '+15552840012', 'Otto', null, null),
  (pg_temp.sam(), '+15552840013', 'Sam', null, null),
  (pg_temp.lena(), '+15552840014', 'Lena', null, null),
  (pg_temp.gus(), '+15552840015', 'Gus', null, now() - interval '2 days'),
  (pg_temp.leo(), '+15552840030', 'Leo', null, null),
  (pg_temp.pat(), '+15552840031', 'Pat', null, null);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.a(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.b(), 'Lock Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.a(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.a(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.b(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.b(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.a(), pg_temp.id('0003ad')), (pg_temp.b(), pg_temp.id('0003bd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.a(), pg_temp.id('0003ae')), (pg_temp.b(), pg_temp.id('0003be'))) t (b, r);
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, deleted_at, created_at) values
  (pg_temp.id('0005a0'), pg_temp.a(), pg_temp.olivia(), pg_temp.id('0003ad'), null, true, null, now() - interval '30 days'),
  (pg_temp.id('0005a1'), pg_temp.a(), pg_temp.dani(), pg_temp.id('0003ae'), 30, true, null, now() - interval '30 days'),
  (pg_temp.id('0005a2'), pg_temp.a(), pg_temp.otto(), pg_temp.id('0003ae'), 30, true, null, now() - interval '30 days'),
  (pg_temp.id('0005a3'), pg_temp.a(), pg_temp.sam(), pg_temp.id('0003ae'), 30, true, null, now() - interval '30 days'),
  (pg_temp.id('0005a4'), pg_temp.a(), pg_temp.lena(), pg_temp.id('0003ae'), 30, false, now() - interval '5 days', now() - interval '30 days'),
  (pg_temp.id('0005a5'), pg_temp.a(), pg_temp.gus(), pg_temp.id('0003ae'), 30, false, now() - interval '2 days', now() - interval '30 days'),
  (pg_temp.id('0005b0'), pg_temp.b(), pg_temp.leo(), pg_temp.id('0003bd'), null, true, null, now() - interval '30 days'),
  (pg_temp.id('0005b1'), pg_temp.b(), pg_temp.dani(), pg_temp.id('0003be'), 35, true, null, now() - interval '30 days'),
  (pg_temp.id('0005b2'), pg_temp.b(), pg_temp.pat(), pg_temp.id('0003be'), 35, true, null, now() - interval '30 days');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.a(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.a(), '+15552843333', 'Carla', '1 Main St', 2);

-- Done jobs of A by Dani: c1 before the erase, c2 after the rejoin (made later below).
create function pg_temp.done_job(n text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                         accepted_at, closed_at, closed_by, created_by, amount_cents, payment_method,
                         paid_to, tech_percent, tech_share_cents, business_share_cents)
  values (pg_temp.job(n), pg_temp.a(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done',
          pg_temp.dani(), '1 Main St, Austin', false, now(), now(), pg_temp.olivia(), pg_temp.olivia(),
          10000, 'card', 'business', 30, 3000, 7000)
$$;
select pg_temp.done_job('c1');
-- Dani's old GPS points sit at 41.284284, -73.284284 so a leak is easy to find.
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at) values
  (pg_temp.a(), pg_temp.job('c1'), 'accepted', 'on_the_way', pg_temp.dani(), 41.284284, -73.284284, 7, now() - interval '20 days'),
  (pg_temp.a(), pg_temp.job('c1'), 'on_the_way', 'arrived', pg_temp.dani(), 41.284284, -73.284284, 6, now() - interval '20 days');
-- Dani's unsettled line of the old job.
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.id('0007a1'), pg_temp.a(), pg_temp.dani(), pg_temp.job('c1'), 'job', 500, pg_temp.olivia());
grant usage on schema extensions to jovi_api;

-- Runs one statement as the API for one caller; a failure answers {error: sqlstate} and rolls
-- back only itself.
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
create function pg_temp.erase(caller uuid, business uuid, person uuid) returns jsonb language sql as $$
  select pg_temp.call(caller, format('select identity.erase_member(%L, %L)', business, person))
$$;
-- The name readers call identity.member_name inside definers; no role runs it, so read it here.
create function pg_temp.name(business uuid, person uuid) returns text language sql as $$
  select coalesce(identity.member_name(business, person), 'null')
$$;
-- The SQLSTATE a statement fails with as one role (null: the owner), or null when it works.
create function pg_temp.fails_as(who text, statement text) returns text language plpgsql as $$
begin
  if who is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.leo(), 'role', 'authenticated')::text, true);
    execute format('set local role %I', who);
  end if;
  begin
    execute statement;
  exception when others then
    reset role;
    return sqlstate;
  end;
  reset role;
  return null;
end
$$;
-- The points of Dani's events in A, as "lat lng accuracy" lines.
create function pg_temp.points(job_names text[]) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', coalesce(e.lat::text, '-'), coalesce(e.lng::text, '-'),
                                       coalesce(e.accuracy_m::text, '-')), ', ' order by e.occurred_at, e.id), 'none')
    from jobs.job_events e
   where e.user_id = pg_temp.dani() and e.business_id = pg_temp.a()
     and e.job_id = any (array(select pg_temp.job(n) from unnest(job_names) n))
$$;
-- Everything an erase writes in A, in one line, to see that a retry writes nothing.
create function pg_temp.world() returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', m.id, m.active, m.deleted_at), ', ' order by m.id)
       from identity.memberships m where m.business_id = pg_temp.a()),
    (select string_agg(concat_ws(' ', x.user_id, x.erased_at), ', ' order by x.erased_at)
       from identity.erased_members x where x.business_id = pg_temp.a()),
    (select string_agg(concat_ws(' ', e.id, e.lat, e.lng, e.accuracy_m), ', ' order by e.id)
       from jobs.job_events e where e.business_id = pg_temp.a()),
    (select string_agg(concat_ws(' ', i.id, i.deleted_at, i.used_at), ', ' order by i.id)
       from identity.invites i where i.business_id = pg_temp.a()),
    (select count(*) from audit.log l where l.business_id = pg_temp.a()),
    pg_temp.name(pg_temp.a(), pg_temp.dani()))
$$;
create function pg_temp.erased_count() returns bigint language sql as $$
  select count(*) from identity.erased_members x where x.business_id = pg_temp.a() and x.user_id = pg_temp.dani()
$$;

-- Every step is kept by name, with what the database held right after it.
create temp table steps (name text primary key, answer jsonb, world text, dani_a_name text);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into steps values (name, answer, pg_temp.world(), pg_temp.name(pg_temp.a(), pg_temp.dani()))
$$;
create function pg_temp.kept(name text) returns steps language sql as $$
  select s from steps s where s.name = kept.name
$$;

-- Never erased people, read before any erase.
create temp table names_before as select
  pg_temp.name(pg_temp.a(), pg_temp.sam()) as sam, pg_temp.name(pg_temp.a(), pg_temp.lena()) as lena,
  pg_temp.name(pg_temp.a(), pg_temp.pat()) as pat, pg_temp.name(pg_temp.a(), pg_temp.gus()) as gus;

-- 1. Olivia erases Dani in A, then that erase is moved to yesterday.
select pg_temp.keep('first', pg_temp.erase(pg_temp.olivia(), pg_temp.a(), pg_temp.dani()));
set local session_replication_role = replica;
update identity.erased_members set erased_at = now() - interval '1 day'
 where business_id = pg_temp.a() and user_id = pg_temp.dani();
update identity.memberships set deleted_at = now() - interval '1 day' where id = pg_temp.id('0005a1');
set local session_replication_role = origin;
create temp table first_erase as
  select x.erased_at from identity.erased_members x where x.business_id = pg_temp.a() and x.user_id = pg_temp.dani();
select pg_temp.keep('erased', null);
create temp table names_after_erase as select
  pg_temp.name(pg_temp.b(), pg_temp.dani()) as dani_b,
  pg_temp.name(pg_temp.a(), pg_temp.sam()) as sam, pg_temp.name(pg_temp.a(), pg_temp.lena()) as lena,
  pg_temp.name(pg_temp.a(), pg_temp.pat()) as pat, pg_temp.name(pg_temp.a(), pg_temp.gus()) as gus;

-- 2. Erase again before any rejoin.
select pg_temp.keep('retry_before_rejoin', pg_temp.erase(pg_temp.olivia(), pg_temp.a(), pg_temp.dani()));

-- 3. Olivia invites Dani's phone again and Dani joins.
select pg_temp.keep('invite', pg_temp.call(pg_temp.olivia(),
  format('select identity.create_invite(%L, null, %L, null, %L, 30::smallint, %L::bytea)',
         pg_temp.a(), '+15552840011', 'Dani', sha256('dani-284-again'))));
select pg_temp.keep('join', pg_temp.call(pg_temp.dani(),
  format('select identity.join_invite(%L::bytea)', sha256('dani-284-again'))));
create temp table after_rejoin as select
  (select count(*) from identity.memberships m
    where m.business_id = pg_temp.a() and m.user_id = pg_temp.dani() and m.active
      and m.deleted_at is null and m.id <> pg_temp.id('0005a1')) as new_active,
  pg_temp.call(pg_temp.olivia(), format('select ledger.balances(%L)', pg_temp.a())) as balances,
  pg_temp.call(pg_temp.olivia(), format('select jobs.job_detail(%L, %L)', pg_temp.a(), pg_temp.job('c1'))) as old_job,
  pg_temp.points(array['c1']) as old_points;

-- 4. Dani leaves A, the name is read, then the leave is undone (the erase below needs her in A).
create function pg_temp.leave_then_undo() returns text language plpgsql as $$
declare
  seen text;
begin
  begin
    seen := coalesce(pg_temp.call(pg_temp.dani(), format('select identity.leave_business(%L)', pg_temp.a())) ->> 'outcome', 'none')
            || ' ' || pg_temp.name(pg_temp.a(), pg_temp.dani());
    raise exception using errcode = 'P0284', message = seen;
  exception when sqlstate 'P0284' then
    return sqlerrm;
  end;
end
$$;
create temp table left_again as select pg_temp.leave_then_undo() as seen;

-- 5. Dani works a new job of A with GPS points, then Olivia erases her again.
select pg_temp.done_job('c2');
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at) values
  (pg_temp.a(), pg_temp.job('c2'), 'on_the_way', 'arrived', pg_temp.dani(), 40.842842, -72.842842, 5, now());
create temp table new_membership as
  select m.id from identity.memberships m
   where m.business_id = pg_temp.a() and m.user_id = pg_temp.dani() and m.id <> pg_temp.id('0005a1');
select pg_temp.keep('second', pg_temp.erase(pg_temp.olivia(), pg_temp.a(), pg_temp.dani()));
select pg_temp.keep('retry_second', pg_temp.erase(pg_temp.olivia(), pg_temp.a(), pg_temp.dani()));

-- 6. Leo erases Pat in B (moved to yesterday). A join that started before that erase and
-- committed after it left a live membership made two days ago; Leo erases Pat again.
select pg_temp.erase(pg_temp.leo(), pg_temp.b(), pg_temp.pat());
set local session_replication_role = replica;
update identity.erased_members set erased_at = now() - interval '1 day'
 where business_id = pg_temp.b() and user_id = pg_temp.pat();
update identity.memberships set deleted_at = now() - interval '1 day' where id = pg_temp.id('0005b2');
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, deleted_at, created_at) values
  (pg_temp.id('0005b3'), pg_temp.b(), pg_temp.pat(), pg_temp.id('0003be'), 35, true, null, now() - interval '2 days');
set local session_replication_role = origin;
create temp table pat_again as select
  pg_temp.erase(pg_temp.leo(), pg_temp.b(), pg_temp.pat()) as answer;
-- Read in a later statement, which sees what the erase wrote.
alter table pat_again add column ended boolean, add column erased_rows bigint;
update pat_again set
  ended = (select m.deleted_at is not null from identity.memberships m where m.id = pg_temp.id('0005b3')),
  erased_rows = (select count(*) from identity.erased_members x
    where x.business_id = pg_temp.b() and x.user_id = pg_temp.pat());

-- Invite again

select results_eq(
  $$select j.answer ->> 'outcome', j.answer -> 'business' ->> 'id', r.new_active
      from pg_temp.kept('join') j, after_rejoin r$$,
  $$values ('joined', pg_temp.a()::text, 1::bigint)$$,
  'Given Dani was erased in A and is live in B, when Olivia invites Dani''s phone again and Dani joins, then the join answers joined and Dani has a new active membership in A'
);

select results_eq(
  $$select (pg_temp.kept('invite')).answer ->> 'outcome', (pg_temp.kept('invite')).answer -> 'invite' ->> 'phone'$$,
  $$values ('created', '+15552840011')$$,
  'Given Dani was erased in A, when Olivia invites Dani''s phone again, then the invite is created (not refused)'
);

-- Name

select results_eq(
  $$select (pg_temp.kept('first')).answer ->> 'outcome', (pg_temp.kept('erased')).dani_a_name$$,
  $$values ('erased', 'null')$$,
  'Given Dani was erased in A and has not joined again, when identity.member_name(A, Dani) is read, then it is null'
);

select results_eq(
  $$select (pg_temp.kept('join')).answer ->> 'outcome', (pg_temp.kept('join')).dani_a_name$$,
  $$values ('joined', 'Dani')$$,
  'Given Dani was erased in A and joined A again, when identity.member_name(A, Dani) is read, then it is Dani''s name'
);

select results_eq(
  $$select (select b ->> 'tech_name' from jsonb_array_elements(balances) b
             where b ->> 'tech_id' = pg_temp.dani()::text),
           old_job -> 'job' ->> 'tech_name',
           (select string_agg(coalesce(t ->> 'by_name', 'null'), ', ')
              from jsonb_array_elements(old_job -> 'job' -> 'timeline') t
             -- Dani's two moves; the job's first event was written by no person (by_name null).
             where t ->> 'from_status' is not null)
      from after_rejoin$$,
  $$values ('Dani', 'Dani', 'Dani, Dani')$$,
  'Given Dani joined A again, when a ledger line or job of A from before the erase is read through a name reader (balances, job detail), then it shows Dani''s name (no row date; documented in shape.md)'
);

select is(
  (select seen from left_again),
  'left Dani',
  'Given Dani joined A again and then left A, when identity.member_name(A, Dani) is read, then it is still Dani''s name (any membership after the erase counts)'
);

select results_eq(
  $$select (pg_temp.kept('first')).answer ->> 'outcome', dani_b from names_after_erase$$,
  $$values ('erased', 'Dani')$$,
  'Given Dani was erased in A, when identity.member_name(B, Dani) is read, then it is Dani''s name (business scoped, unchanged)'
);

select results_eq(
  $$select a.sam, a.lena, a.pat, a.gus, a.sam = b.sam and a.lena = b.lena and a.pat = b.pat and a.gus = b.gus
      from names_after_erase a, names_before b$$,
  $$values ('Sam', 'Lena', 'null', 'null', true)$$,
  'Given a person never erased, when identity.member_name is read, then the answer is the same as before (name for any membership, null with none or when deleted)'
);

-- Erase again

select results_eq(
  $$select r.answer ->> 'outcome', (r.answer -> 'member' ->> 'erased_at')::timestamptz = f.erased_at,
           r.world = (pg_temp.kept('erased')).world
      from pg_temp.kept('retry_before_rejoin') r, first_erase f$$,
  $$values ('erased', true, true)$$,
  'Given Dani was erased in A and has not joined again, when Olivia erases Dani again, then the answer is erased with the first erased_at and nothing is written (retry unchanged)'
);

select results_eq(
  $$select s.answer ->> 'outcome', (s.answer -> 'member' ->> 'erased_at')::timestamptz > f.erased_at,
           (select m.active::text || ' ' || (m.deleted_at is not null)::text
              from identity.memberships m where m.id = (select id from new_membership)),
           pg_temp.points(array['c2']), pg_temp.erased_count()
      from pg_temp.kept('second') s, first_erase f$$,
  $$values ('erased', true, 'false true', '- - -', 2::bigint)$$,
  'Given Dani joined A again, when Olivia erases Dani again, then the answer is erased with a new erased_at, Dani''s new membership ends, the new GPS points are cleared and a second identity.erased_members row exists'
);

select results_eq(
  $$select (pg_temp.kept('second')).answer ->> 'outcome', pg_temp.erased_count(), pg_temp.name(pg_temp.a(), pg_temp.dani())$$,
  $$values ('erased', 2::bigint, 'null')$$,
  'Given Dani was erased twice in A, when identity.member_name(A, Dani) is read, then it is null'
);

select results_eq(
  $$select r.answer ->> 'outcome', (r.answer -> 'member' ->> 'erased_at')::timestamptz = now(), r.world = s.world, pg_temp.erased_count()
      from pg_temp.kept('retry_second') r, pg_temp.kept('second') s$$,
  $$values ('erased', true, true, 2::bigint)$$,
  'Given Dani was erased twice in A, when the second erase is sent again, then the answer is erased with the second erased_at and nothing is written'
);

select results_eq(
  $$select answer ->> 'outcome', (answer -> 'member' ->> 'erased_at')::timestamptz = now(), ended, erased_rows
      from pat_again$$,
  $$values ('erased', true, true, 2::bigint)$$,
  'Given a live membership created before the newest erase, when the owner erases the person again, then it is erased again (membership ends, a new identity.erased_members row), not treated as a retry'
);

select results_eq(
  $$select pg_temp.fails_as(r, format('update identity.erased_members set erased_at = now() where user_id = %L', pg_temp.dani())) is not null,
           pg_temp.fails_as(r, format('delete from identity.erased_members where user_id = %L', pg_temp.dani())) is not null
      from unnest(array[null, 'jovi_api', 'service_role', 'authenticated', 'anon']) r$$,
  $$values (true, true), (true, true), (true, true), (true, true), (true, true)$$,
  'Given any role, when it updates or deletes an identity.erased_members row, then it is refused (append-only kept)'
);

select is(
  (select array_agg(a.attname::text order by k.n)
     from pg_constraint c
     cross join lateral unnest(c.conkey) with ordinality k (attnum, n)
     join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.conrelid = 'identity.erased_members'::regclass and c.contype = 'p'),
  array['business_id', 'user_id', 'erased_at'],
  'Given the identity.erased_members table, when its key is read, then it is (business_id, user_id, erased_at)'
);

-- Old personal values stay erased

select results_eq(
  $$select (pg_temp.kept('join')).answer ->> 'outcome', old_points from after_rejoin$$,
  $$values ('joined', '- - -, - - -')$$,
  'Given Dani joined A again, when Dani''s job events of A from before the erase are read, then their lat, lng and accuracy_m are still null'
);

-- Permissions

select results_eq(
  $$select pg_temp.call(pg_temp.leo(), 'select to_jsonb(count(*)) from identity.erased_members') ->> 'error',
           pg_temp.call(pg_temp.leo(), format('insert into identity.erased_members values (%L, %L, now()) returning to_jsonb(1)',
                                              pg_temp.b(), pg_temp.pat())) ->> 'error',
           pg_temp.erase(pg_temp.leo(), pg_temp.a(), pg_temp.dani()) ->> 'error',
           has_table_privilege('authenticated', 'identity.erased_members', 'select, insert, update, delete'),
           has_table_privilege('jovi_api', 'identity.erased_members', 'select, insert, update, delete')$$,
  $$values ('42501', '42501', '42501', false, false)$$,
  'Given an owner of business B, when they read or change identity.erased_members, then they may not (no grant, unchanged)'
);

select results_eq(
  $$select pg_temp.erase(pg_temp.otto(), pg_temp.a(), pg_temp.sam()) ->> 'error',
           pg_temp.name(pg_temp.a(), pg_temp.sam())$$,
  $$values ('42501', 'Sam')$$,
  'Given a tech of A, when they call identity.erase_member, then they may not (no team.erase, unchanged)'
);

select * from finish();
rollback;
