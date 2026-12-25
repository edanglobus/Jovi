-- B140: accept takes the tech's time lock. Spec: agent-os/specs/2026-12-15-0724-accept-overlap-lock
-- The API calls dispatch.accept_offer as the role jovi_api with the caller's claims. The lock is
-- a transaction lock, so it stays until this test's transaction ends; each check uses its own tech.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- Olive owns Key Pro. Mike, Ann, Zed and Dan are its techs.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', now()),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', now()),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', now()),
  ('00000000-0000-0000-0000-0000000048a3', '+15550004813', now()),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', 'Olive'),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', 'Mike'),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', 'Ann'),
  ('00000000-0000-0000-0000-0000000048a3', '+15550004813', 'Zed'),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', 'Dan');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000480a', 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000048ad', '00000000-0000-0000-0000-00000000480a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048ae', '00000000-0000-0000-0000-00000000480a', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000480a'::uuid, '00000000-0000-0000-0000-0000000048ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a0', '00000000-0000-0000-0000-0000000048ad', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a2', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a3', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a4', '00000000-0000-0000-0000-0000000048ae', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000048e1', '00000000-0000-0000-0000-00000000480a', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000048f1', '00000000-0000-0000-0000-00000000480a', '+15551118888', 'Carla', '1 Main St', 1);
-- c1 is offered to Mike; c2 to Zed and Ann; c3 to nobody.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000048c' || n)::uuid, '00000000-0000-0000-0000-00000000480a',
         '00000000-0000-0000-0000-0000000048f1', '00000000-0000-0000-0000-0000000048e1',
         '1 Main St, Austin', '00000000-0000-0000-0000-0000000048a0'
    from generate_series(1, 3) n;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000048a0', 'role', 'authenticated')::text, true);
set local role jovi_api;
select dispatch.send_offers('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c1',
  array['00000000-0000-0000-0000-0000000048a1']::uuid[], null);
select dispatch.send_offers('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c2',
  array['00000000-0000-0000-0000-0000000048a3', '00000000-0000-0000-0000-0000000048a2']::uuid[], null);
reset role;

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;
-- True when this connection holds the tech's lock (the key assign uses, calendar.sql).
create function pg_temp.holds_lock(tech uuid) returns boolean language sql as $$
  select exists (
    select 1 from pg_locks l,
           pg_catalog.hashtextextended('jobs.tech_time:00000000-0000-0000-0000-00000000480a:' || tech, 0) k
     where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
       and l.classid::bigint = (k >> 32) & 4294967295 and l.objid::bigint = k & 4294967295)
$$;

-- Mike accepts c1.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
create temp table answers (name text, answer jsonb);
grant all on answers to jovi_api;
insert into answers values
  ('mike', dispatch.accept_offer('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c1'));
reset role;
select ok(
  (select answer ->> 'outcome' = 'accepted' from answers where name = 'mike')
    and pg_temp.holds_lock('00000000-0000-0000-0000-0000000048a1'),
  'Given Mike accepts an open offer, when the accept runs, then it holds Mike''s tech lock (same key as assign) until commit'
);

-- Zed takes c2, then Ann's accept answers taken; Dan has no offer on c3.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a3');
select dispatch.accept_offer('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c2');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a2');
insert into answers values
  ('ann', dispatch.accept_offer('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c2'));
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a4');
insert into answers values
  ('dan', dispatch.accept_offer('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c3'));
reset role;
select ok(
  (select answer ->> 'outcome' from answers where name = 'ann') = 'taken'
    and (select answer ->> 'outcome' from answers where name = 'dan') = 'not_found'
    and not pg_temp.holds_lock('00000000-0000-0000-0000-0000000048a2')
    and not pg_temp.holds_lock('00000000-0000-0000-0000-0000000048a4'),
  'Given an accept that answers `taken` or `not_found`, when it runs, then it takes no tech lock'
);

-- Mike's accept above holds his lock; a refused accept did not take Ann's or Dan's (same check).
select ok(
  pg_temp.holds_lock('00000000-0000-0000-0000-0000000048a3')
    and not pg_temp.holds_lock('00000000-0000-0000-0000-0000000048a2'),
  'and an accept that wins takes the winner''s lock only (Zed yes, Ann no)'
);

-- Nobody calls the helper directly.
select ok(
  (select bool_and(pg_temp.fails_with(
     format($q$set local role %I; select dispatch.lock_tech_time('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a1')$q$, r),
     '42501'))
     from unnest(array['jovi_api', 'authenticated', 'anon']) r),
  'Given a person other than the dispatch functions, when they call `dispatch.lock_tech_time` directly, then the database refuses'
);

select * from finish();
rollback;
