-- B751: the owner decides what each job type asks. Jobs keep the questions they answered.
-- Spec: agent-os/specs/2026-12-26-2000-job-type-questions
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create function pg_temp.id(t text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000751' || t)::uuid
$$;
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550751100', now()), (pg_temp.id('a01'), '+15550751101', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550751100', 'Olive'), (pg_temp.id('a01'), '+15550751101', 'Ann');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a0'), 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('0a0'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('0a0'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a0'), pg_temp.id('ad0'), key from identity.permissions
  union all select pg_temp.id('0a0'), pg_temp.id('ae0'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('0a0'), pg_temp.id('a00'), pg_temp.id('ad0')),
  (pg_temp.id('0a0'), pg_temp.id('a01'), pg_temp.id('ae0'));
insert into customers.customers (id, business_id, phone, name) values
  (pg_temp.id('f01'), pg_temp.id('0a0'), '+15550751901', 'Carla');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields, sort,
                            updated_at) values
  (pg_temp.id('e01'), pg_temp.id('0a0'), 'safe', 'Safe', 'safe', 90, '[]', 0, '2026-01-01'),
  (pg_temp.id('e02'), pg_temp.id('0a0'), 'car', 'Car', 'car', 30,
   '[{"key": "make", "label": "Make", "type": "text", "required": true}]', 1, '2026-01-01');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, custom_fields, created_by) values
  (pg_temp.id('c01'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e02'), '1 Main St',
   '{"make": "Ford"}', pg_temp.id('a00'));

grant usage on schema extensions to jovi_api;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  perform set_config('role', 'jovi_api', true);
end
$$;
create function pg_temp.edit(t text, fields jsonb) returns jsonb language sql as $$
  select jobs.edit_job_type(pg_temp.id('0a0'), pg_temp.id(t), jsonb_build_object('fields', fields))
$$;

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table answers as select
  pg_temp.edit('e02', '[{"key": "model", "label": "Model", "type": "text", "required": false}]') as used,
  pg_temp.edit('e01', '[{"key": "size", "label": "Size", "type": "number", "required": true}]') as unused,
  jobs.add_job_type(pg_temp.id('0a0'), 'Gate', 'key', 45, null, null,
                    '[{"key": "wide", "label": "Is it wide?", "type": "boolean", "required": false}]') as added,
  jobs.add_job_type(pg_temp.id('0a0'), 'Fence', 'key', 45, null, null) as plain;
reset role;

select results_eq(
  $$ select used #>> '{job_type,fields,0,key}', used #>> '{job_type,id}' <> pg_temp.id('e02')::text,
            (select jsonb_path_query_array(jobs.custom_field_list(j), '$[*].label')
               from jobs.jobs j where j.id = pg_temp.id('c01')) from answers $$,
  $$ values ('model', true, '["Make"]'::jsonb) $$,
  'Given a job uses the type, when its questions are changed, then a new version is made and the job still shows its old questions and answers');
select results_eq(
  $$ select unused #>> '{job_type,fields,0,key}', unused #>> '{job_type,id}' <> pg_temp.id('e01')::text from answers $$,
  $$ values ('size', true) $$,
  'Given no job uses it yet, then a new version is made too, so a job on its way with the old questions is refused');
create temp table written as
  select count(*) from audit.log where table_name = 'jobs.job_types';
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table again as
  select jobs.edit_job_type(pg_temp.id('0a0'), (added #>> '{job_type,id}')::uuid,
                            jsonb_build_object('fields', added #> '{job_type,fields}'))
           = jsonb_set(added, '{outcome}', '"edited"') as is_same
    from answers;
reset role;
select results_eq(
  $$ select is_same, (select count(*) from audit.log where table_name = 'jobs.job_types') from again $$,
  $$ select true, count from written $$,
  'Given the same questions, then nothing is written');
select results_eq(
  $$ select added #>> '{job_type,fields,0,key}', plain #> '{job_type,fields}' from answers $$,
  $$ values ('wide', '[]'::jsonb) $$,
  'Given a new job type with questions, when it is added, then they are saved with it');
select pg_temp.as_caller(pg_temp.id('a01'));
select throws_ok($$ select pg_temp.edit('e01', '[]') $$, '42501', null,
  'Given a tech, when they change questions, then it is refused');
reset role;

select * from finish();
rollback;
