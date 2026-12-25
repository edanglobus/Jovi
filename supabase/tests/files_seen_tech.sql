-- B577 acceptance: a photo's start says whose job it is now, through jobs.file_tech.
-- Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id
-- The API compares tech_id with the tech the person saw. files never reads the jobs table itself.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000577' || tag)::uuid
$$;

-- Fixtures, written as the database owner. Key Pro (00a): owner Olive, techs Ann and Bo. Olive has
-- job c01, nobody has c02, Bo has c03. Lock Co (00b): owner Pat, tech Ann with job c11.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550570200', now()),
  (pg_temp.id('a01'), '+15550570201', now()),
  (pg_temp.id('a02'), '+15550570202', now()),
  (pg_temp.id('a10'), '+15550570210', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550570200', 'Olive'),
  (pg_temp.id('a01'), '+15550570201', 'Ann'),
  (pg_temp.id('a02'), '+15550570202', 'Bo'),
  (pg_temp.id('a10'), '+15550570210', 'Pat');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Lock Co', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner'),
  (pg_temp.id('be0'), pg_temp.id('00b'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, o, key from identity.permissions,
         (values (pg_temp.id('00a'), pg_temp.id('ad0')), (pg_temp.id('00b'), pg_temp.id('bd0'))) v(b, o)
  union all
  select b, t, k from unnest(array['job.accept', 'job.update_status', 'job.close']) k,
         (values (pg_temp.id('00a'), pg_temp.id('ae0')), (pg_temp.id('00b'), pg_temp.id('be0'))) v(b, t);
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ae0'), true),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('ae0'), true),
  (pg_temp.id('00b'), pg_temp.id('a10'), pg_temp.id('bd0'), true),
  (pg_temp.id('00b'), pg_temp.id('a01'), pg_temp.id('be0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e11'), pg_temp.id('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551570200', 'Carla', '1 Main St', 3),
  (pg_temp.id('d11'), pg_temp.id('00b'), '+15551570211', 'Dina', '2 Elm St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c02'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c03'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c11'), pg_temp.id('00b'), pg_temp.id('d11'), pg_temp.id('e11'), '2 Elm St', pg_temp.id('a10'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a00') where id = pg_temp.id('c01');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01') where id = pg_temp.id('c11');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a02') where id = pg_temp.id('c03');

grant usage on schema extensions to jovi_api;

-- jobs.file_tech as the database owner. A missing function answers no_function, so one line fails
-- instead of the whole file.
create function pg_temp.file_tech(business uuid, job uuid) returns text language plpgsql as $$
declare
  tech uuid;
begin
  execute 'select jobs.file_tech($1, $2)' into tech using business, job;
  return coalesce(tech::text, 'nobody');
exception when undefined_function then
  return 'no_function';
end
$$;

-- files.start_upload as the API for Olive.
create function pg_temp.start(file uuid, job uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  answer := files.start_upload(pg_temp.id('00a'), start.file, start.job, 'photo', 'image/jpeg',
                               4000, repeat('a', 64), 20, 50, 24);
  execute 'reset role';
  return answer;
end
$$;

-- The error code of a call to jobs.file_tech as `role`, or 'none'.
create function pg_temp.error_as(role text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
  execute format('set local role %I', error_as.role);
  execute format('select jobs.file_tech(%L, %L)', '00000000-0000-0000-0000-00000057700a',
                 '00000000-0000-0000-0000-000000577c01');
  execute 'reset role';
  return 'none';
exception when others then
  execute 'reset role';
  return sqlstate;
end
$$;

select is(
  array[pg_temp.file_tech(pg_temp.id('00a'), pg_temp.id('c01')),
        pg_temp.file_tech(pg_temp.id('00a'), pg_temp.id('c03'))],
  array[pg_temp.id('a00')::text, pg_temp.id('a02')::text],
  'Given a job, when `jobs.file_tech` is asked, then it answers the tech who has it now'
);

select is(
  array[pg_temp.file_tech(pg_temp.id('00a'), pg_temp.id('c02')),
        pg_temp.file_tech(pg_temp.id('00a'), pg_temp.id('c11'))],
  array['nobody', 'nobody'],
  'Given a job nobody has, or a job of another business, when `jobs.file_tech` is asked, then it answers null'
);

select is(
  array(select pg_temp.start(pg_temp.id(f), pg_temp.id(j)) -> 'tech_id'
          from (values (1, 'f01', 'c01'), (2, 'f02', 'c03'), (3, 'f03', 'c02')) v(n, f, j)
         order by n),
  array[to_jsonb(pg_temp.id('a00')), to_jsonb(pg_temp.id('a02')), 'null'::jsonb],
  'Given Olive''s, Bo''s and nobody''s job, when Olive starts a photo, then `started` has the job''s tech of now as `tech_id`'
);

update jobs.jobs set tech_id = pg_temp.id('a02') where id = pg_temp.id('c01');
select is(
  pg_temp.start(pg_temp.id('f01'), pg_temp.id('c01')) - 'bucket' - 'path',
  jsonb_build_object('outcome', 'started', 'tech_id', pg_temp.id('a02')),
  'Given Olive''s pending photo of a job that went to Bo, when she starts it again, then `tech_id` is Bo'
);

select is(
  array(select pg_temp.error_as(r) from unnest(array['authenticated', 'jovi_api', 'anon', 'service_role'])
          with ordinality u(r, n) order by n),
  array['42501', '42501', '42501', '42501'],
  'Given a signed-in person, when they call `jobs.file_tech` themselves, then the database refuses'
);

select results_eq(
  $$select p.prosecdef, coalesce(p.proacl::text !~ '(^|[{,])=X', false)
      from pg_proc p where p.oid = to_regprocedure('jobs.file_tech(uuid,uuid)')$$,
  $$values (true, true)$$,
  'Given the migration ran, when `jobs.file_tech` is read, then it is a definer function that `public` may not run'
);

select * from finish();
rollback;
