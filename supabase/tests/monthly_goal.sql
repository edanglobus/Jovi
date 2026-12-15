-- B159 acceptance: a tech's personal monthly goal (analytics.monthly_goals, set_monthly_goal,
-- my_month.goal_cents in analytics.month_numbers). Spec: agent-os/specs/2026-12-15-0110-monthly-goal
-- The API calls the functions as jovi_api with the caller's claims.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Olive owns Key Pro. Ann and Dan are its techs; Ann is also a tech of Bob Locks. Eve was a
-- tech of Key Pro and is disabled. Bob owns Bob Locks only.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000075a0', '+15550007510', now()),
  ('00000000-0000-0000-0000-0000000075a1', '+15550007511', now()),
  ('00000000-0000-0000-0000-0000000075a3', '+15550007513', now()),
  ('00000000-0000-0000-0000-0000000075a4', '+15550007514', now()),
  ('00000000-0000-0000-0000-0000000075b0', '+15550007520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000075a0', '+15550007510', 'Olive'),
  ('00000000-0000-0000-0000-0000000075a1', '+15550007511', 'Ann'),
  ('00000000-0000-0000-0000-0000000075a3', '+15550007513', 'Dan'),
  ('00000000-0000-0000-0000-0000000075a4', '+15550007514', 'Eve'),
  ('00000000-0000-0000-0000-0000000075b0', '+15550007520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000750a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000750b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000075ad', '00000000-0000-0000-0000-00000000750a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000075ae', '00000000-0000-0000-0000-00000000750a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000075bd', '00000000-0000-0000-0000-00000000750b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000075be', '00000000-0000-0000-0000-00000000750b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000750a'::uuid, '00000000-0000-0000-0000-0000000075ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a0', '00000000-0000-0000-0000-0000000075ad', true),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a1', '00000000-0000-0000-0000-0000000075ae', true),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a3', '00000000-0000-0000-0000-0000000075ae', true),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a4', '00000000-0000-0000-0000-0000000075ae', false),
  ('00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075b0', '00000000-0000-0000-0000-0000000075bd', true),
  ('00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075a1', '00000000-0000-0000-0000-0000000075be', true);

grant usage on schema extensions to jovi_api;

create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000750a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000750b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a3'::uuid $$;
create function pg_temp.eve() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a4'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075b0'::uuid $$;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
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
-- Goals stored for a person in a business, read as the database owner.
create function pg_temp.goals_of(person uuid, business uuid) returns bigint[] language sql security definer as $$
  select coalesce(array_agg(g.goal_cents order by g.goal_cents), '{}')
    from analytics.monthly_goals g where g.user_id = person and g.business_id = business
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Table shape

select has_table('analytics', 'monthly_goals', 'Given the migration, when the schema is read, then analytics.monthly_goals exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'analytics.monthly_goals'::regclass),
  'Given analytics.monthly_goals, when it is checked, then row level security is on'
);
select ok(
  pg_temp.fails_with($$insert into analytics.monthly_goals (business_id, user_id, goal_cents) values ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a3', 0)$$, '23514')
  and pg_temp.fails_with($$insert into analytics.monthly_goals (business_id, user_id, goal_cents) values ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a3', 100000001)$$, '23514'),
  'Given a goal of 0 or more than 100000000 cents, when it is written, then the table refuses it'
);

-- Set a goal

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_450', analytics.set_monthly_goal(pg_temp.key_pro(), 450000));
select pg_temp.as_owner();
select is(
  array[(select answer from answers where name = 'ann_450'),
        to_jsonb(pg_temp.goals_of(pg_temp.ann(), pg_temp.key_pro()))],
  array['{"outcome": "ok", "goal_cents": 450000}'::jsonb, '[450000]'::jsonb],
  'Given a tech of the business, when they set a goal of 450000 cents, then the answer is ok with 450000 and it is stored for them in that business'
);

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_500', analytics.set_monthly_goal(pg_temp.key_pro(), 500000));
select pg_temp.as_owner();
select is(
  array[(select answer from answers where name = 'ann_500'),
        to_jsonb(pg_temp.goals_of(pg_temp.ann(), pg_temp.key_pro()))],
  array['{"outcome": "ok", "goal_cents": 500000}'::jsonb, '[500000]'::jsonb],
  'Given a tech with a goal, when they set 500000, then the one stored goal becomes 500000 (no second row)'
);

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_500_again', analytics.set_monthly_goal(pg_temp.key_pro(), 500000));
select pg_temp.as_owner();
select is(
  array[(select answer from answers where name = 'ann_500_again'),
        to_jsonb(pg_temp.goals_of(pg_temp.ann(), pg_temp.key_pro()))],
  array['{"outcome": "ok", "goal_cents": 500000}'::jsonb, '[500000]'::jsonb],
  'Given the same goal set twice, when the tech sets it again, then the answer is the same and there is still one row'
);

select pg_temp.as_caller(pg_temp.dan());
select ok(
  pg_temp.fails_with($$select analytics.set_monthly_goal('00000000-0000-0000-0000-00000000750a', 0)$$, '23514')
  and pg_temp.fails_with($$select analytics.set_monthly_goal('00000000-0000-0000-0000-00000000750a', -100)$$, '23514')
  and pg_temp.fails_with($$select analytics.set_monthly_goal('00000000-0000-0000-0000-00000000750a', 100000001)$$, '23514'),
  'Given a goal of 0, a negative or more than MAX_MONTHLY_GOAL_CENTS, when the tech sets it, then the database refuses it'
);
select pg_temp.as_owner();
select is(pg_temp.goals_of(pg_temp.dan(), pg_temp.key_pro()), '{}'::bigint[],
  'Given a refused goal, when the goals are read, then nothing is stored');

select pg_temp.as_caller(pg_temp.bob());
insert into answers values ('bob_key_pro', analytics.set_monthly_goal(pg_temp.key_pro(), 450000));
select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('eve_key_pro', analytics.set_monthly_goal(pg_temp.key_pro(), 450000));
select pg_temp.as_owner();
select is(
  array[(select answer from answers where name = 'bob_key_pro'), (select answer from answers where name = 'eve_key_pro'),
        to_jsonb(pg_temp.goals_of(pg_temp.bob(), pg_temp.key_pro())), to_jsonb(pg_temp.goals_of(pg_temp.eve(), pg_temp.key_pro()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}'::jsonb, '[]'::jsonb, '[]'::jsonb],
  'Given someone not in the business (or no longer active), when they set a goal, then the answer is not_found and nothing is stored'
);

-- Read the goal in month_numbers

select pg_temp.as_caller(pg_temp.ann());
select is(
  array[analytics.month_numbers(pg_temp.key_pro(), '2026-11') #> '{my_month,goal_cents}',
        analytics.month_numbers(pg_temp.key_pro(), '2020-01') #> '{my_month,goal_cents}'],
  array['500000'::jsonb, '500000'::jsonb],
  'Given a tech with a goal, when they ask any month (past months too), then my_month.goal_cents is their goal'
);

select pg_temp.as_caller(pg_temp.dan());
select is(
  analytics.month_numbers(pg_temp.key_pro(), '2026-11') #> '{my_month,goal_cents}', 'null'::jsonb,
  'Given a tech with no goal, when they ask a month, then my_month.goal_cents is null'
);
select ok(
  (analytics.month_numbers(pg_temp.key_pro(), '2026-11') -> 'my_month') ? 'goal_cents',
  'Given a tech with no goal, when they ask a month, then my_month still has the goal_cents key'
);

select analytics.set_monthly_goal(pg_temp.key_pro(), 300000);
select is(
  analytics.month_numbers(pg_temp.key_pro(), '2026-11') #> '{my_month,goal_cents}', '300000'::jsonb,
  'Given two techs of one business with different goals, when Dan asks, then he gets only his own goal'
);
select pg_temp.as_caller(pg_temp.ann());
select is(
  analytics.month_numbers(pg_temp.key_pro(), '2026-11') #> '{my_month,goal_cents}', '500000'::jsonb,
  'Given two techs of one business with different goals, when Ann asks, then she gets only her own goal'
);

select is(
  analytics.month_numbers(pg_temp.bob_locks(), '2026-11') #> '{my_month,goal_cents}', 'null'::jsonb,
  'Given a tech with a goal in business A, when they ask business B, then my_month.goal_cents is null'
);
select analytics.set_monthly_goal(pg_temp.bob_locks(), 120000);
select is(
  array[analytics.month_numbers(pg_temp.bob_locks(), '2026-11') #> '{my_month,goal_cents}',
        analytics.month_numbers(pg_temp.key_pro(), '2026-11') #> '{my_month,goal_cents}'],
  array['120000'::jsonb, '500000'::jsonb],
  'Given a tech with a goal in each of two businesses, when they ask each, then each business gives its own goal'
);

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('olive_set', analytics.set_monthly_goal(pg_temp.key_pro(), 900000));
select is(
  array[analytics.month_numbers(pg_temp.key_pro(), '2026-11') -> 'my_month',
        to_jsonb(analytics.month_numbers(pg_temp.key_pro(), '2026-11')::text like '%goal_cents%')],
  array['null'::jsonb, 'false'::jsonb],
  'Given an owner (analytics.view_all), when they ask a month, then my_month is null as before and no goal of a tech shows'
);
select pg_temp.as_owner();

-- Direct reads and writes

-- Ann's Bob Locks membership ends: her goal there is no longer hers to read.
update identity.memberships set active = false where business_id = pg_temp.bob_locks() and user_id = pg_temp.ann();
select pg_temp.as_user(pg_temp.ann());
select is(
  (select coalesce(array_agg(format('%s %s %s', business_id, user_id, goal_cents) order by business_id), '{}')
     from analytics.monthly_goals),
  array[format('%s %s 500000', pg_temp.key_pro(), pg_temp.ann())],
  'Given a signed-in user, when they read analytics.monthly_goals directly, then they see only their own rows in businesses they are active in'
);
select ok(
  pg_temp.fails_with($$insert into analytics.monthly_goals (business_id, user_id, goal_cents) values ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a1', 1000)$$, '42501')
  and pg_temp.fails_with($$update analytics.monthly_goals set goal_cents = 1000$$, '42501')
  and pg_temp.fails_with($$delete from analytics.monthly_goals$$, '42501'),
  'Given a signed-in user, when they insert, update or delete analytics.monthly_goals directly, then the database refuses'
);
select pg_temp.as_owner();
select is(pg_temp.goals_of(pg_temp.ann(), pg_temp.key_pro()), array[500000]::bigint[],
  'Given refused direct writes, when the goals are read, then Ann''s goal is unchanged');

select ok(
  (select format_type(atttypid, atttypmod) = 'bigint' from pg_attribute
    where attrelid = 'analytics.monthly_goals'::regclass and attname = 'goal_cents')
  and exists (select 1 from pg_trigger where tgrelid = 'analytics.monthly_goals'::regclass
                and tgfoid = 'platform.set_updated_at()'::regprocedure)
  and not exists (select 1 from pg_constraint where conrelid = 'analytics.monthly_goals'::regclass
                    and contype = 'f' and confdeltype <> 'r')
  and exists (select 1 from pg_index where indrelid = 'analytics.monthly_goals'::regclass
                and indkey[0] = (select attnum from pg_attribute
                                  where attrelid = 'analytics.monthly_goals'::regclass and attname = 'user_id')),
  'Given analytics.monthly_goals, when its shape is read, then goal_cents is bigint, updated_at has the platform trigger, both keys restrict delete, and user_id has an index'
);

-- Inserts don't fire the trigger, so an old updated_at stays until the goal is overwritten.
insert into analytics.monthly_goals (business_id, user_id, goal_cents, updated_at)
  values (pg_temp.bob_locks(), pg_temp.bob(), 200000, '2020-01-01');
select pg_temp.as_caller(pg_temp.bob());
select analytics.set_monthly_goal(pg_temp.bob_locks(), 600000);
select pg_temp.as_owner();
select ok(
  (select goal_cents = 600000 and updated_at > '2020-01-01' from analytics.monthly_goals
    where business_id = pg_temp.bob_locks() and user_id = pg_temp.bob()),
  'Given a stored goal, when it is overwritten, then updated_at moves forward'
);

-- Audit and grants

select ok(
  (select count(*) from audit.log where table_name = 'analytics.monthly_goals') > 0
  and exists (select 1 from audit.columns where table_name = 'analytics.monthly_goals'),
  'Given goals set, when the audit log is read, then their writes are there and the table is in audit.columns'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'analytics.set_monthly_goal(uuid,bigint)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given analytics.set_monthly_goal, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
