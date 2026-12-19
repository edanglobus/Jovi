-- B269 acceptance: the old audit.record_export(business, jobs) door (B27) is gone. It checked only
-- membership, not a right; the jobs and compare exports use their own doors since B268.
-- Spec: agent-os/specs/2026-12-19-0828-drop-old-export-audit-door
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select hasnt_function('audit', 'record_export', array['uuid', 'integer'],
  'Given the migrations ran, when the functions are listed, then audit.record_export(uuid, integer) does not exist');

-- The definer functions jovi_api may run in the audit schema.
create function pg_temp.api_audit_doors() returns text[] language sql as $$
  select coalesce(array_agg(p.oid::regprocedure::text order by 1), '{}')
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'audit'
     and has_function_privilege('jovi_api', p.oid, 'EXECUTE')
     and p.prosecdef
$$;

select ok(
  not ('audit.record_export(uuid,integer)' = any (pg_temp.api_audit_doors()))
    and 'audit.record_jobs_export(uuid,integer)' = any (pg_temp.api_audit_doors())
    and 'audit.record_compare_export(uuid,integer)' = any (pg_temp.api_audit_doors()),
  'Given the migrations ran, when jovi_api''s definer functions are listed, then audit.record_export is not among them and audit.record_jobs_export and audit.record_compare_export still are');

-- Olive owns Key Pro.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002690a0', '+15550026910', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002690a0', '+15550026910', 'Olive');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000026900a', 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002690d0', '00000000-0000-0000-0000-00000026900a', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000026900a', '00000000-0000-0000-0000-0000002690d0', p.key
    from identity.permissions p;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000026900a', '00000000-0000-0000-0000-0000002690a0',
   '00000000-0000-0000-0000-0000002690d0');

grant usage on schema extensions to jovi_api;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000002690a0', 'role', 'authenticated')::text, true);
set local role jovi_api;

select lives_ok(
  $$ select audit.record_jobs_export('00000000-0000-0000-0000-00000026900a', 3) $$,
  'Given an owner of a business, when the API records a jobs export through audit.record_jobs_export, then it is kept');

select throws_ok(
  $$ select audit.record('00000000-0000-0000-0000-00000026900a', '00000000-0000-0000-0000-0000002690a0',
       'export.run', 'jobs.jobs', gen_random_uuid(), null, '{"jobs": 3}', null) $$,
  '42501', null, 'Given the API, when it calls raw audit.record, then it is refused with 42501 (unchanged)');

reset role;
select results_eq(
  $$ select actor_user_id, action, table_name from audit.log
      where business_id = '00000000-0000-0000-0000-00000026900a' and action = 'export.run' $$,
  $$ values ('00000000-0000-0000-0000-0000002690a0'::uuid, 'export.run', 'jobs.jobs') $$,
  'Given an owner of a business, when the API records a jobs export through audit.record_jobs_export, then one export.run row on jobs.jobs is kept (the export audit still works without the old door)');

select * from finish();
rollback;
