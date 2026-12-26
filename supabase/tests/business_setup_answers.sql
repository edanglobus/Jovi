-- B537 acceptance (Database): the business keeps its trade and "I work alone".
-- Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
-- identity.businesses gets trade text and works_alone boolean, both null when not known.
-- The API calls, as jovi_api with the caller's token claims set:
--   identity.create_business(id, name, time_zone, default_tech_percent, new_trade default null):
--     the answer's business also has trade
--   identity.update_business(..., new_settle_up_weekday, new_works_alone default null): null keeps it
-- identity.business_details answers trade and works_alone. The get started side is in get_started.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures: Sam owns Sun Locks (from before: no trade), Tom is its tech, Ned signs up below.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000537a0', '+15550053710', now()),
  ('00000000-0000-0000-0000-0000000537a1', '+15550053711', now()),
  ('00000000-0000-0000-0000-0000000537c0', '+15550053730', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000537a0', '+15550053710', 'Sam'),
  ('00000000-0000-0000-0000-0000000537a1', '+15550053711', 'Tom');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000005370a', 'Sun Locks', '+12145550100', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000537ad', '00000000-0000-0000-0000-00000005370a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000537ae', '00000000-0000-0000-0000-00000005370a', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000005370a'::uuid, '00000000-0000-0000-0000-0000000537ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000005370a', '00000000-0000-0000-0000-0000000537ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000005370a', '00000000-0000-0000-0000-0000000537a0', '00000000-0000-0000-0000-0000000537ad', null),
  ('00000000-0000-0000-0000-00000005370a', '00000000-0000-0000-0000-0000000537a1', '00000000-0000-0000-0000-0000000537ae', 35);

-- Runs a statement as the API for one caller. An error comes back as {"error": sqlstate}, so it
-- fails its own test and not the whole file.
create function pg_temp.call_as(person uuid, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  execute 'reset role';
  return answer;
end
$$;

-- Ned creates business <n> with a trade (null: the call of the API version from before, 4 values).
create function pg_temp.create_with(n text, trade text) returns jsonb language sql as $$
  select pg_temp.call_as('00000000-0000-0000-0000-0000000537c0', case when trade is null
    then format('select identity.create_business(%L, %L, %L, 35::smallint)',
                '00000000-0000-0000-0000-0000005371' || n, 'Shop ' || n, 'America/Chicago')
    else format('select identity.create_business(%L, %L, %L, 35::smallint, %L)',
                '00000000-0000-0000-0000-0000005371' || n, 'Shop ' || n, 'America/Chicago', trade) end)
$$;

-- One field of a saved business as text; 'missing column' before the migration.
create function pg_temp.saved(business uuid, col text) returns text language plpgsql as $$
declare
  found text;
begin
  execute format('select %I::text from identity.businesses where id = $1', col) into found using business;
  return found;
exception
  when undefined_column then return 'missing column';
end
$$;
create function pg_temp.trade_of(n text) returns text language sql as $$
  select pg_temp.saved(('00000000-0000-0000-0000-0000005371' || n)::uuid, 'trade')
$$;

-- The columns

select results_eq(
  $$select attname::text collate "default", atttypid::regtype, attnotnull, atthasdef from pg_attribute
     where attrelid = 'identity.businesses'::regclass and attname in ('trade', 'works_alone') order by 1$$,
  $$values ('trade', 'text'::regtype, false, false), ('works_alone', 'boolean'::regtype, false, false)$$,
  'Given a business from before, then its trade and works_alone are not known (null, nothing filled in)'
);

select results_eq(
  $$select column_name::text, personal from audit.columns
     where table_name = 'identity.businesses' and column_name in ('trade', 'works_alone') order by 1$$,
  $$values ('trade', false), ('works_alone', false)$$,
  'Given the new columns, when audit.columns is read, then both are listed, not personal'
);

select throws_ok(
  $$update identity.businesses set trade = 'Bad Trade!' where id = '00000000-0000-0000-0000-00000005370a'$$,
  '23514', null,
  'Given a direct write of a trade such as "Bad Trade!", then the database refuses it'
);

select is(
  (select bool_and(convalidated) from pg_constraint
    where conrelid = 'identity.businesses'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ~ '\mtrade\M'),
  true,
  'Given the check on trade, then it is validated'
);

-- The trade

select results_eq(
  $$select pg_temp.create_with('01', 'plumbing') #>> '{business,trade}', pg_temp.trade_of('01')$$,
  $$values ('plumbing', 'plumbing')$$,
  'Given a trade, when a business is created with it, then it is saved and answered'
);

select results_eq(
  $$select a ->> 'outcome', a #>> '{business,trade}', pg_temp.trade_of('01')
      from pg_temp.create_with('01', 'electrical') a$$,
  $$values ('existing', 'plumbing', 'plumbing')$$,
  'Given a business created with one trade, when the request is sent again with another, then the first is answered and stays'
);

select pg_temp.create_with('02', 'other');
select results_eq(
  $$select a ->> 'outcome', a #>> '{business,trade}', pg_temp.trade_of('02')
      from pg_temp.create_with('02', 'plumbing') a$$,
  $$values ('existing', 'plumbing', 'plumbing')$$,
  'Given a business created with "other", when the request is sent again with plumbing, then the trade becomes plumbing'
);

-- The API version from before

select results_eq(
  $$select a ->> 'outcome', pg_temp.trade_of('03') from pg_temp.create_with('03', null) a$$,
  $$values ('created', null::text)$$,
  'Given the API version from before calls identity.create_business with 4 values, then it works, with no trade saved'
);

select results_eq(
  $$select a ->> 'outcome', a #>> '{business,trade}', pg_temp.trade_of('03')
      from pg_temp.create_with('03', 'plumbing') a$$,
  $$values ('existing', null::text, null::text)$$,
  'Given a business from before (no trade), when its create is sent again, then the trade stays left out'
);

create function pg_temp.update_as(person uuid, args text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select identity.update_business(%L, %s)',
    '00000000-0000-0000-0000-00000005370a', args))
$$;
create temp table alone_saved as select pg_temp.update_as('00000000-0000-0000-0000-0000000537a0',
  'null, null, false, null, null, false, null, false, null, true') as answer;
select results_eq(
  $$select s.answer ->> 'outcome', s.answer #> '{business,works_alone}', a ->> 'outcome',
           a #>> '{business,name}', a #> '{business,works_alone}',
           pg_temp.saved('00000000-0000-0000-0000-00000005370a', 'works_alone')
      from alone_saved s, pg_temp.update_as('00000000-0000-0000-0000-0000000537a0',
             '''Sun Keys'', null, false, null, null, false, null, false, null::smallint') a$$,
  $$values ('updated', 'true'::jsonb, 'updated', 'Sun Keys', 'true'::jsonb, 'true')$$,
  'Given the API version from before calls identity.update_business with 10 values, then it works, with works_alone kept'
);

-- Permissions

select results_eq(
  $$select a, pg_temp.saved('00000000-0000-0000-0000-00000005370a', 'works_alone')
      from pg_temp.update_as('00000000-0000-0000-0000-0000000537a1',
             'null, null, false, null, null, false, null, false, null, false') a$$,
  $$values ('{"error": "42501"}'::jsonb, 'true')$$,
  'Given a tech (no business.manage), when they call identity.update_business with works_alone, then they are refused and nothing is saved'
);

select results_eq(
  $$select f, array(select r from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
                     where has_function_privilege(r, to_regprocedure(f)::oid, 'EXECUTE') order by r)
      from unnest(array['identity.create_business(uuid,text,text,smallint,text)',
                        'identity.update_business(uuid,text,text,boolean,text,jsonb,boolean,jsonb,boolean,smallint,boolean,integer,boolean,boolean)']) f
     order by f$$,
  $$values ('identity.create_business(uuid,text,text,smallint,text)', array['jovi_api']),
           ('identity.update_business(uuid,text,text,boolean,text,jsonb,boolean,jsonb,boolean,smallint,boolean,integer,boolean,boolean)', array['jovi_api'])$$,
  'Given the changed database functions, then only jovi_api may run create_business and update_business'
);

select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'identity'::regnamespace and proname in ('create_business', 'update_business')
      and pronargs in (5, 14)),
  (select count(*)::int from pg_proc
    where pronamespace = 'identity'::regnamespace and proname in ('create_business', 'update_business')),
  'Given the changed database functions, when functions are listed, then the ones with 4 and 10 values are gone (a call with fewer would be ambiguous)'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000537a0","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$update identity.businesses set trade = 'plumbing' where id = '00000000-0000-0000-0000-00000005370a'$$,
  '42501', null,
  'Given a member, when they write trade directly, then the database refuses it'
);
select throws_ok(
  $$update identity.businesses set works_alone = false where id = '00000000-0000-0000-0000-00000005370a'$$,
  '42501', null,
  'Given a member, when they write works_alone directly, then the database refuses it'
);
reset role;

select * from finish();
rollback;
