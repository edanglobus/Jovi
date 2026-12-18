-- B149 acceptance "Database": who is unavailable, for the owner's board and send picker.
-- Spec: agent-os/specs/2026-12-15-0800-unavailable-mark
-- The API calls dispatch.unavailable_techs(business) as the role jovi_api with the caller's claims.
-- The answer lists tech ids (a jsonb array, or `tech_ids` in an object); null means not found.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Olive owns Key Pro and does not take jobs. Dani, Mike, Zed and Lex are its techs: Zed is
-- disabled, Lex's role loses `job.accept`. Bob owns Bob Locks, where Dani is a tech too.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000149a0', '+15550149010', now()),
  ('00000000-0000-0000-0000-0000000149a1', '+15550149011', now()),
  ('00000000-0000-0000-0000-0000000149a2', '+15550149012', now()),
  ('00000000-0000-0000-0000-0000000149a3', '+15550149013', now()),
  ('00000000-0000-0000-0000-0000000149a4', '+15550149014', now()),
  ('00000000-0000-0000-0000-0000000149b0', '+15550149020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000149a0', '+15550149010', 'Olive'),
  ('00000000-0000-0000-0000-0000000149a1', '+15550149011', 'Dani'),
  ('00000000-0000-0000-0000-0000000149a2', '+15550149012', 'Mike'),
  ('00000000-0000-0000-0000-0000000149a3', '+15550149013', 'Zed'),
  ('00000000-0000-0000-0000-0000000149a4', '+15550149014', 'Lex'),
  ('00000000-0000-0000-0000-0000000149b0', '+15550149020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000001490a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000001490b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000149ad', '00000000-0000-0000-0000-00000001490a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000149ae', '00000000-0000-0000-0000-00000001490a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000149af', '00000000-0000-0000-0000-00000001490a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000149bd', '00000000-0000-0000-0000-00000001490b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000149be', '00000000-0000-0000-0000-00000001490b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001490a'::uuid, '00000000-0000-0000-0000-0000000149ad'::uuid, key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000001490b', '00000000-0000-0000-0000-0000000149bd', key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149af', k
    from unnest(array['job.accept', 'job.update_status']) k
  union all
  select '00000000-0000-0000-0000-00000001490b', '00000000-0000-0000-0000-0000000149be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149a0', '00000000-0000-0000-0000-0000000149ad', true),
  ('00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149a1', '00000000-0000-0000-0000-0000000149ae', true),
  ('00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149a2', '00000000-0000-0000-0000-0000000149ae', true),
  ('00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149a3', '00000000-0000-0000-0000-0000000149ae', true),
  ('00000000-0000-0000-0000-00000001490a', '00000000-0000-0000-0000-0000000149a4', '00000000-0000-0000-0000-0000000149af', true),
  ('00000000-0000-0000-0000-00000001490b', '00000000-0000-0000-0000-0000000149b0', '00000000-0000-0000-0000-0000000149bd', true),
  ('00000000-0000-0000-0000-00000001490b', '00000000-0000-0000-0000-0000000149a1', '00000000-0000-0000-0000-0000000149be', true);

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
-- Asks dispatch.unavailable_techs. Until the function exists each test fails on its own (a marker
-- answer) instead of aborting the whole file.
create function pg_temp.ask(business uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select dispatch.unavailable_techs($1)' into answer using business;
  return answer;
exception when undefined_function then
  return '"dispatch.unavailable_techs is missing"'::jsonb;
end
$$;
-- Names of the listed techs, in the answer's order; 'not found' for a null answer.
create function pg_temp.names(answer jsonb) returns text language sql as $$
  select case
    when answer is null or answer->>'outcome' = 'not_found' then 'not found'
    when jsonb_typeof(coalesce(answer->'tech_ids', answer)) <> 'array' then answer::text
    else (select coalesce(string_agg(coalesce(u.name, x.id), ',' order by x.o), '')
            from jsonb_array_elements_text(coalesce(answer->'tech_ids', answer)) with ordinality as x(id, o)
            left join identity.users u on u.id::text = x.id)
  end
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Dani turns availability off in Key Pro; Mike never touched his switch (no row).
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a1');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490a', false);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a0');
insert into answers values ('dani off', pg_temp.ask('00000000-0000-0000-0000-00000001490a'));

-- Dani turns it on again.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a1');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490a', true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a0');
insert into answers values ('dani on again', pg_temp.ask('00000000-0000-0000-0000-00000001490a'));

-- Dani turns it off in Bob Locks only.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a1');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490b', false);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a0');
insert into answers values ('dani off in b, read by a', pg_temp.ask('00000000-0000-0000-0000-00000001490a'));
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149b0');
insert into answers values ('dani off in b, read by b', pg_temp.ask('00000000-0000-0000-0000-00000001490b'));

-- Mike, Zed and Lex turn it off in Key Pro; then Zed is disabled and Lex's role loses job.accept.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a2');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490a', false);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a3');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490a', false);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a4');
select dispatch.set_availability('00000000-0000-0000-0000-00000001490a', false);
reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000001490a' and user_id = '00000000-0000-0000-0000-0000000149a3';
delete from identity.role_permissions
 where role_id = '00000000-0000-0000-0000-0000000149af' and permission_key = 'job.accept';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a0');
insert into answers values ('disabled and lost accept', pg_temp.ask('00000000-0000-0000-0000-00000001490a'));

-- Bob asks about Key Pro, a business he is not in.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000149b0');
insert into answers values ('not in business', pg_temp.ask('00000000-0000-0000-0000-00000001490a'));
reset role;

select is(
  (select pg_temp.names(answer) from answers where name = 'dani off'),
  'Dani',
  'Given Dani turned availability off and Mike has no row, when the owner reads unavailable techs, then the answer is Dani only'
);
select is(
  (select pg_temp.names(answer) from answers where name = 'dani on again'),
  '',
  'Given Dani turned availability off and on again, when the owner reads unavailable techs, then the answer is empty'
);
select is(
  (select pg_temp.names(answer) from answers where name = 'dani off in b, read by a')
    || ' / ' || (select pg_temp.names(answer) from answers where name = 'dani off in b, read by b'),
  ' / Dani',
  'Given Dani unavailable in business B only, when business A''s owner reads unavailable techs, then Dani is not listed'
);
select is(
  (select pg_temp.names(answer) from answers where name = 'disabled and lost accept'),
  'Mike',
  'Given a disabled member or one who lost `job.accept` with an unavailable row, when the owner reads unavailable techs, then they are not listed'
);

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000000149a2');
select ok(
  pg_temp.fails_with($$select dispatch.unavailable_techs('00000000-0000-0000-0000-00000001490a')$$, '42501'),
  'Given a caller without `job.view_all`, when they read unavailable techs, then the database refuses'
);
reset role;
select is(
  (select pg_temp.names(answer) from answers where name = 'not in business'),
  'not found',
  'Given a business the caller is not in, when they read unavailable techs, then the answer is not found'
);
select is(
  (select coalesce(string_agg(r, ',' order by r), '')
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('dispatch.unavailable_techs(uuid)') is not null
      and has_function_privilege(r, to_regprocedure('dispatch.unavailable_techs(uuid)'), 'EXECUTE')),
  'jovi_api',
  'Given the new function, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
