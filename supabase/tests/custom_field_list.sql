-- B367 acceptance: the job answers name the custom fields. Spec: agent-os/specs/2026-12-22-1803-job-custom-fields
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech; Vic sees every
-- job but no customer.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000003600a0', '+15553670010', now()),
  ('00000000-0000-0000-0000-0000003600a1', '+15553670011', now()),
  ('00000000-0000-0000-0000-0000003600a5', '+15553670015', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000003600a0', '+15553670010', 'Olive'),
  ('00000000-0000-0000-0000-0000003600a1', '+15553670011', 'Ann'),
  ('00000000-0000-0000-0000-0000003600a5', '+15553670015', 'Vic');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000036000a', 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000003600ad', '00000000-0000-0000-0000-00000036000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000003600ae', '00000000-0000-0000-0000-00000036000a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000003600af', '00000000-0000-0000-0000-00000036000a', 'viewer', 'Viewer');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000036000a'::uuid, '00000000-0000-0000-0000-0000003600ad'::uuid, key from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600ae', k from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600a0', '00000000-0000-0000-0000-0000003600ad', true),
  ('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600a1', '00000000-0000-0000-0000-0000003600ae', true),
  ('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600a5', '00000000-0000-0000-0000-0000003600af', true);
-- The type's order (make, year, plate, all keys lost) is not the order of the saved keys.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields) values
  ('00000000-0000-0000-0000-0000003600e1', '00000000-0000-0000-0000-00000036000a', 'car_lockout', 'Car lockout', 'car', 30,
   '[{"key": "make", "label": "Car make", "type": "select", "required": true, "options": ["Honda", "Ford"]},
     {"key": "year", "label": "Year", "type": "number", "required": false},
     {"key": "plate", "label": "Plate", "type": "text", "required": false},
     {"key": "all_keys_lost", "label": "All keys lost", "type": "boolean", "required": false}]');
insert into customers.customers (id, business_id, phone, name, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000003600f1', '00000000-0000-0000-0000-00000036000a', '+15553671111', 'Carla', 4, null),
  ('00000000-0000-0000-0000-0000003600f9', '00000000-0000-0000-0000-00000036000a', '+15553679999', 'Gone', 1, now());
-- c1 Ann works (plate left empty). c2 is offered to Ann. c3 has no custom fields. c4 is done.
-- c5 is for a customer whose record was erased.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by) values
  ('00000000-0000-0000-0000-0000003600c1', '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600f1', '00000000-0000-0000-0000-0000003600e1', '1 Main St', 'Gate 42',
   '{"all_keys_lost": false, "year": 2019, "make": "Honda"}', '00000000-0000-0000-0000-0000003600a0'),
  ('00000000-0000-0000-0000-0000003600c2', '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600f1', '00000000-0000-0000-0000-0000003600e1', '2 Main St', 'Gate 42', '{"make": "Ford"}', '00000000-0000-0000-0000-0000003600a0'),
  ('00000000-0000-0000-0000-0000003600c3', '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600f1', '00000000-0000-0000-0000-0000003600e1', '3 Main St', null, '{}', '00000000-0000-0000-0000-0000003600a0'),
  ('00000000-0000-0000-0000-0000003600c4', '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600f1', '00000000-0000-0000-0000-0000003600e1', '4 Main St', 'Gate 42', '{"make": "Ford"}', '00000000-0000-0000-0000-0000003600a0'),
  ('00000000-0000-0000-0000-0000003600c5', '00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600f9', '00000000-0000-0000-0000-0000003600e1', '5 Main St', 'Gate 42', '{"make": "Ford"}', '00000000-0000-0000-0000-0000003600a0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000003600c2';
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c2', '00000000-0000-0000-0000-0000003600a1', '00000000-0000-0000-0000-0000003600a0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000003600a1'
 where id in ('00000000-0000-0000-0000-0000003600c1', '00000000-0000-0000-0000-0000003600c3', '00000000-0000-0000-0000-0000003600c4');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000003600c4';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000003600c4';
update jobs.jobs set status = 'done', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000003600a1' where id = '00000000-0000-0000-0000-0000003600c4';
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The tech

select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a1');
select is(
  jobs.work_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'custom_field_list',
  '[{"key": "make", "label": "Car make", "value": "Honda"},
    {"key": "year", "label": "Year", "value": 2019},
    {"key": "all_keys_lost", "label": "All keys lost", "value": false}]'::jsonb,
  'Given a job with custom fields, when its tech reads `getJobWork`, then the answer lists each filled field''s label and value in the job type''s order'
);
select is(
  (select array_agg(f ->> 'key' || '=' || (f ->> 'value'))
     from jsonb_array_elements(jobs.work_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'custom_field_list') f
    where f ->> 'key' in ('plate', 'all_keys_lost')),
  array['all_keys_lost=false'],
  'Given a field left empty and a yes/no field answered no, when the job is read, then the empty one is not listed and the no is listed as false'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c3') -> 'custom_field_list',
  '[]'::jsonb,
  'Given a job with no custom fields, when it is read, then the list is empty'
);
select is(
  (select array_agg(k order by k)
     from jsonb_object_keys(dispatch.offer_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c2') -> 'offer') k),
  array['area', 'business_id', 'job_id', 'job_type', 'money', 'scheduled_at', 'sent_at', 'state', 'urgent'],
  'Given an offer, when its tech reads it, then it still has no notes and no custom fields'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c4'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a tech''s job that is done, when they read `getJobWork`, then it is still not found, so no custom fields after the close'
);

-- The owner

select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a0');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c3') -> 'job' -> 'custom_field_list',
  '[]'::jsonb,
  'Given a job with no custom fields, when the owner reads the job detail, then the list is empty'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'job' -> 'custom_field_list',
  '[{"key": "make", "label": "Car make", "value": "Honda"},
    {"key": "year", "label": "Year", "value": 2019},
    {"key": "all_keys_lost", "label": "All keys lost", "value": false}]'::jsonb,
  'Given a job with custom fields, when the owner reads the job detail, then the answer lists each filled field''s label and value in the job type''s order'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c5') -> 'job' -> 'custom_field_list',
  '[]'::jsonb,
  'Given the customer was erased, when the owner reads the job detail, then the list is empty'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a5');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'job' -> 'custom_field_list',
  '[]'::jsonb,
  'Given someone with job.view_all but no customer.view, when they read the job detail, then the list is empty, as the notes are hidden'
);

-- Olive renames the type: jobs use it, so it becomes a new row (B112). The new row's labels change.
select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a0');
select jobs.edit_job_type('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600e1', '{"name": "Car opening"}') as renamed \gset
reset role;
update jobs.job_types set fields = replace(fields::text, 'Car make', 'Brand')::jsonb
 where business_id = '00000000-0000-0000-0000-00000036000a' and key = 'car_lockout' and id <> '00000000-0000-0000-0000-0000003600e1';
select set_config('test.fresh_types', (select count(*)::text from jobs.job_types
   where business_id = '00000000-0000-0000-0000-00000036000a' and fields::text like '%Brand%'), true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a1');
select set_config('test.work_label',
  jobs.work_view('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'custom_field_list' -> 0 ->> 'label', true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000003600a0');
select results_eq(
  $$select current_setting('test.fresh_types'), current_setting('test.work_label'),
           jobs.job_detail('00000000-0000-0000-0000-00000036000a', '00000000-0000-0000-0000-0000003600c1') -> 'job' -> 'custom_field_list' -> 0 ->> 'label'$$,
  $$values ('1', 'Car make', 'Car make')$$,
  'Given the job type was edited later, when the job is read, then the labels are those of the job''s own type row'
);

reset role;
select is(
  (select coalesce(string_agg(r, ', ' order by r), '')
     from unnest(array['anon', 'authenticated', 'service_role', 'public', 'jovi_api']) r
    where to_regprocedure('jobs.custom_field_list(jobs.jobs)') is null
       or has_function_privilege(r, to_regprocedure('jobs.custom_field_list(jobs.jobs)'), 'EXECUTE')),
  '',
  'Given the API role, when it calls `jobs.custom_field_list` directly, then it is refused (granted to no one)'
);

select * from finish();
rollback;
