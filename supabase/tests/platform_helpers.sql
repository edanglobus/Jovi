-- B03 acceptance: Helpers. Spec: agent-os/specs/2026-12-12-1540-db-baseline
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["job.create"]}',
  true);
set local role authenticated;

select is(platform.current_business_id(), '00000000-0000-0000-0000-00000000000a'::uuid,
  'Given a token with a business_id claim, when current_business_id() runs, then it returns that id');
select is(platform.current_user_id(), '00000000-0000-0000-0000-0000000000a1'::uuid,
  'Given a token with a sub claim, when current_user_id() runs, then it returns that user id');
select is(platform.has_permission('job.create'), true,
  'Given a token whose permissions list a key, when has_permission(key) runs, then it is true');
select is(platform.has_permission('team.manage'), false,
  'Given a token whose permissions do not list a key, when has_permission(key) runs, then it is false');

select set_config('request.jwt.claims', '{"permissions":{"team.manage":false},"business_id":"00000000-0000-0000-0000-00000000000a"}', true);
select is(platform.has_permission('team.manage'), false,
  'Given a token whose permissions are not a list, when has_permission(key) runs, then it is false');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select is(platform.current_business_id(), null::uuid,
  'Given a token without a business_id claim, when current_business_id() runs, then it returns null');

select * from finish();
rollback;
