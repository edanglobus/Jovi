-- B848: changing a plan and the switches from the admin page: who may, and what a write does.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b848.md
-- "At once" for two connections and what an answer holds are in apps/api admin.routes.db.test.ts.
-- What these tests expect of the functions, beyond the spec's table:
--   a write answers jsonb {outcome}
--   admin_switches answers jsonb {new_day_at, features: [{key, kind, cost_micros_each, paused_since,
--     day_limit, used_today, full_since}]}
--   admin_emails answers jsonb [{id, email}]
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

grant usage on schema extensions to anon, authenticated, service_role, jovi_api;

-- The first value of a query, or its sqlstate and message: a missing part fails one test, not all.
create function pg_temp.q(query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute query into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate || ' ' || sqlerrm;
end
$$;
create function pg_temp.q_as(role_name text, query text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute format('set local role %I', role_name);
  answer := pg_temp.q(query);
  reset role;
  return answer;
end
$$;

-- People, sessions and businesses by a short name.
create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select overlay(overlay(md5('b848 ' || name) placing '4' from 13) placing '8' from 17)::uuid
$$;
-- As the API: role jovi_api with the person's claims (null: no caller).
create function pg_temp.as_person(person text, query text) returns text language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims', case when person is null then ''
    else json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text end, true);
  answer := pg_temp.q_as('jovi_api', query);
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;

-- A plan as saved, in the shape of `wish` and `seen`: a feature with no line is off with no limit.
create function pg_temp.plan_now(plan text) returns jsonb language sql as $$
  select jsonb_build_object('name', p.name, 'visible', p.visible, 'price_cents', p.price_cents,
    'features', (select jsonb_agg(jsonb_build_object('key', f.key, 'on', coalesce(l.is_on, false),
                                                     'month_limit', l.month_limit) order by f.key)
                   from billing.features f
                   left join billing.plan_features l on l.plan = p.key and l.feature = f.key
                  where f.key <> 'hologram'))
    from billing.plans p where p.key = plan_now.plan
$$;
create function pg_temp.line(doc jsonb, feature text, is_on boolean, month_limit int default null)
returns jsonb language sql immutable as $$
  select jsonb_set(doc, '{features}', (
    select jsonb_agg(case when x ->> 'key' = feature
             then jsonb_build_object('key', feature, 'on', is_on, 'month_limit', month_limit)
             else x end order by x ->> 'key')
      from jsonb_array_elements(doc -> 'features') x))
$$;
create function pg_temp.set_plan(
  plan text, wish jsonb, reason text, seen jsonb default null, person text default 'ada')
returns text language sql as $$
  select pg_temp.as_person(person, format(
    'select billing.admin_set_plan(%L::uuid, %L, %L::jsonb, %L, %L::jsonb) ->> ''outcome''',
    pg_temp.id(coalesce(person, 'ada')), plan, wish, reason, coalesce(seen, pg_temp.plan_now(plan))))
$$;
-- `seen` null: what is saved now.
create function pg_temp.set_switch(
  feature text, paused boolean, day_limit int, reason text, seen jsonb default null)
returns text language sql as $$
  select pg_temp.as_person('ada', format(
    'select billing.admin_set_switch(%L::uuid, %L, %L::boolean, %L::integer, %L, %L::jsonb) ->> ''outcome''',
    pg_temp.id('ada'), feature, paused, day_limit, reason,
    coalesce(seen, (select jsonb_build_object('paused', f.paused_since is not null, 'day_limit', f.day_limit)
                      from billing.features f where f.key = set_switch.feature))))
$$;
create function pg_temp.switch(feature text, field text) returns text language plpgsql as $$
declare
  answer text := pg_temp.as_person('ada', format('select billing.admin_switches(%L::uuid)::text',
                                                 pg_temp.id('ada')));
begin
  if answer like 'error %' then return answer; end if;
  return jsonb_path_query_first(answer::jsonb, '$.features[*] ? (@.key == $key)',
                                jsonb_build_object('key', feature)) ->> field;
end
$$;

-- What is saved, read as the owner of the database.
create function pg_temp.rule(business text, feature text) returns text language sql as $$
  select concat(r.is_on, ' ', coalesce(r.month_limit::text, 'none'))
    from billing.rules_of(pg_temp.id(business), now()) r where r.feature = rule.feature
$$;
create function pg_temp.take(business text, feature text, key text) returns text language sql as $$
  select pg_temp.q(format('select billing.take(%L, %L, %L, 1) ->> ''outcome''',
                          pg_temp.id(business), feature, key))
$$;
create function pg_temp.lines(plan text) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', l.feature, l.is_on, coalesce(l.month_limit::text, 'none')),
                             ', ' order by l.feature), '')
    from billing.plan_features l where l.plan = lines.plan
$$;
create function pg_temp.state(feature text) returns text language sql as $$
  select concat(f.paused_since is not null, ' ', coalesce(f.day_limit::text, 'none'))
    from billing.features f where f.key = state.feature
$$;
create function pg_temp.changes(reason text default null) returns int language sql as $$
  select count(*)::int from billing.admin_changes c
   where changes.reason is null or c.reason = changes.reason
$$;
create function pg_temp.events() returns int language sql as $$
  select count(*)::int from platform.outbox where name = 'AdminChangeSaved'
$$;
-- The seeded plans and switches, and no use, no own change and no waiting event.
create function pg_temp.fresh() returns void language sql as $$
  delete from billing.usage_keys;
  delete from billing.usage;
  delete from billing.usage_days;
  delete from billing.business_features;
  delete from platform.outbox where name = 'AdminChangeSaved';
  delete from billing.plan_features;
  delete from billing.features where key = 'hologram';
  insert into billing.plan_features (plan, feature, kind, is_on, month_limit) values
    ('early_access', 'address_search', 'stops', true, 500), ('early_access', 'texts', 'stops', false, null),
    ('early_access', 'emails', 'counts', true, null), ('early_access', 'photos', 'counts', true, null);
  update billing.plans set visible = false, price_cents = null;
  update billing.features set paused_since = null,
         day_limit = case key when 'address_search' then 2000 when 'texts' then 1000 end;
$$;

-- ada, bea: admins with a code. nora: an admin with no code. rem: an admin whose row was removed.
-- ban: an admin whose login is banned. olive: the owner. tim: a tech.
insert into auth.users (id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into identity.users (id, name) values
  (pg_temp.id('olive'), 'Olive'), (pg_temp.id('tim'), 'Tim');
insert into identity.user_logins (user_id, email)
  select pg_temp.id(p), p || '@b848.test' from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  select pg_temp.id(p || ' device'), pg_temp.id(p), 'totp', 'verified', now(), now()
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into platform.admins (user_id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'nora', 'rem', 'ban']) p;
delete from platform.admins where user_id = pg_temp.id('rem');
update auth.users set banned_until = now() + interval '1 day' where id = pg_temp.id('ban');
insert into auth.sessions (id, user_id, aal, factor_id)
  select pg_temp.id(p), pg_temp.id(p),
         case when p = 'nora' then 'aal1' else 'aal2' end::auth.aal_level, pg_temp.id(p || ' device')
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
  select gen_random_uuid(), pg_temp.id(p), case when p = 'nora' then 'otp' else 'totp' end, now(), now()
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;

-- Before any business is made.

create temp table empty as
  select (select count(*)::int from identity.businesses) as businesses,
         pg_temp.set_switch('address_search', true, 2000, 'AB: nobody yet') as answer;
select is(
  (select array[businesses::text, answer] from empty)
  || array[pg_temp.state('address_search'), pg_temp.changes('AB: nobody yet')::text, pg_temp.events()::text],
  array['0', 'saved', 't 2000', '1', '0'],
  'Given no business exists yet, when a switch is saved, then it is saved, with its history and no event');

-- `oldest` is closed. key pro and bob locks are on early_access, cy keys on solo.
insert into identity.businesses (id, name, time_zone, default_tech_percent, created_at) values
  (pg_temp.id('oldest'), 'Old Keys', 'America/Chicago', 35, '2020-01-01'),
  (pg_temp.id('key pro'), 'Key Pro', 'America/Chicago', 35, '2021-01-01'),
  (pg_temp.id('bob locks'), 'Bob Locks', 'America/Chicago', 35, '2022-01-01'),
  (pg_temp.id('cy keys'), 'Cy Keys', 'America/Chicago', 35, '2023-01-01');
update identity.businesses set deleted_at = now() where id = pg_temp.id('oldest');
update billing.business_plans set plan = 'solo' where business_id = pg_temp.id('cy keys');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner role'), pg_temp.id('key pro'), 'owner', 'Owner'),
  (pg_temp.id('tech role'), pg_temp.id('key pro'), 'tech', 'Tech');
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('key pro'), pg_temp.id('olive'), pg_temp.id('owner role')),
  (pg_temp.id('key pro'), pg_temp.id('tim'), pg_temp.id('tech role'));

-- Who may

select pg_temp.fresh() \g /dev/null
-- Every function of part 2 an admin calls, with a wish that would be saved.
create function pg_temp.admin_calls(session text) returns table (query text) language sql as $$
  select format('select billing.admin_set_plan(%L::uuid, ''early_access'', %L::jsonb, ''AB: not allowed'', %L::jsonb)::text',
                pg_temp.id(session),
                pg_temp.line(pg_temp.plan_now('early_access'), 'address_search', true, 900),
                pg_temp.plan_now('early_access'))
  union all
  select format('select billing.admin_switches(%L::uuid)::text', pg_temp.id(session))
  union all
  select format('select billing.admin_set_switch(%L::uuid, ''address_search'', true, 2000, ''AB: not allowed'', %L::jsonb)::text',
                pg_temp.id(session), '{"paused": false, "day_limit": 2000}')
$$;
create function pg_temp.untouched() returns text language sql as $$
  select concat_ws(' ', pg_temp.changes('AB: not allowed'), pg_temp.events(),
                   pg_temp.rule('key pro', 'address_search'), pg_temp.state('address_search'))
$$;

select is(
  array(select distinct pg_temp.as_person(p.person, c.query)
          from (values ('olive', 'olive'), ('tim', 'tim'), ('rem', 'rem'), (null, 'ada')) p (person, session),
               pg_temp.admin_calls(p.session) c)
  || array(select distinct pg_temp.as_person('nora', c.query) from pg_temp.admin_calls('nora') c)
  || pg_temp.untouched(),
  array['error 42501 not_admin', 'error 42501 second_step_needed', '0 0 t 500 f 2000'],
  'Given an owner, a tech, a removed admin, no caller, or an admin without the code, when a function of part 2 runs, then it is refused and nothing is read or saved');

create temp table doors (door text, for_api boolean);
insert into doors values
  ('billing.admin_set_plan', true), ('billing.admin_switches', true), ('billing.admin_set_switch', true),
  ('billing.admin_emails', true), ('billing.tell_admins', false), ('billing.set_feature', false);
select is(
  (select coalesce(array_agg(format('%s: %s', d.door, coalesce(may.roles, 'missing')) order by d.door), '{}')
     from doors d
     left join lateral (
       select coalesce(string_agg(case when has_function_privilege(r, p.oid, 'execute') then r end, ' ' order by r), 'no one') as roles
         from pg_proc p cross join unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
        where p.oid::regproc::text = d.door
       having count(*) > 0) may on true
    where coalesce(may.roles, 'missing') <> case when d.for_api then 'jovi_api' else 'no one' end),
  '{}'::text[],
  'Given `anon`, `authenticated` or `service_role`, when it runs a function of part 2, then it is refused; `jovi_api` still can''t run `billing.set_feature`');

-- A plan

select pg_temp.fresh() \g /dev/null
create temp table saved_plan as
  select pg_temp.set_plan('early_access',
    pg_temp.line(pg_temp.plan_now('early_access'), 'address_search', true, 800), 'AB: more searches') as answer;
select is(
  array[(select answer from saved_plan), pg_temp.rule('key pro', 'address_search'),
        pg_temp.rule('bob locks', 'address_search'), pg_temp.rule('cy keys', 'address_search'),
        pg_temp.q($q$
          select string_agg(concat_ws(' ', changed_by, coalesce(business_id::text, 'everyone'), what,
                   jsonb_path_query_first(before, '$.features[*] ? (@.key == "address_search").month_limit'),
                   jsonb_path_query_first(after, '$.features[*] ? (@.key == "address_search").month_limit'),
                   before ->> 'name', after ->> 'name'), '; ')
            from billing.admin_changes where reason = 'AB: more searches' $q$)],
  array['saved', 't 800', 't 800', 'f none',
        concat_ws(' ', pg_temp.id('ada'), 'everyone', 'plan.early_access', '500', '800', 'Early access', 'Early access')],
  'Given two businesses on a plan and one on another, when the plan is saved, then `rules_of` follows at once for the two, the third does not change, and one change row has who, before, after and reason');

select pg_temp.fresh() \g /dev/null
insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
values (pg_temp.id('key pro'), 'address_search', 'stops', true, 900);
create temp table kept as
  select pg_temp.set_plan('early_access',
    pg_temp.line(pg_temp.plan_now('early_access'), 'address_search', false), 'AB: no searches') as answer;
select is(
  array[(select answer from kept), pg_temp.rule('key pro', 'address_search'),
        pg_temp.rule('bob locks', 'address_search')],
  array['saved', 't 900', 'f none'],
  'Given a business with its own change of a feature, when its plan turns that feature off, then the business keeps it');

select pg_temp.fresh() \g /dev/null
insert into billing.usage (business_id, feature, month, used)
values (pg_temp.id('key pro'), 'address_search', date_trunc('month', now() at time zone 'utc')::date, 10);
create temp table lower_limit as
  select pg_temp.set_plan('early_access',
    pg_temp.line(pg_temp.plan_now('early_access'), 'address_search', true, 5), 'AB: lower') as answer;
select is(
  array[(select answer from lower_limit), pg_temp.take('key pro', 'address_search', 'under'),
        (select used::text from billing.usage
          where business_id = pg_temp.id('key pro') and feature = 'address_search')],
  array['saved', 'limit_reached', '10'],
  'Given a plan''s limit set under what was used, when a business on it asks, then it is `limit_reached` and what was used stays');

select pg_temp.fresh() \g /dev/null
create temp table no_limit as
  select pg_temp.set_plan('early_access',
    pg_temp.line(pg_temp.plan_now('early_access'), 'texts', true) || '{"price_cents": 4900}',
    'AB: no number') as answer;
select is(
  array[(select answer from no_limit), pg_temp.changes('AB: no number')::text,
        pg_temp.plan_now('early_access') ->> 'price_cents', pg_temp.rule('key pro', 'texts')],
  array['limit_needed', '0', null, 'f none'],
  'Given a plan with a feature of kind `stops` turned on, when it is saved with no limit, then `limit_needed` and nothing is saved');

select pg_temp.fresh() \g /dev/null
create temp table gaps as
  select pg_temp.set_plan('team', pg_temp.plan_now('team'), 'AB: every line') as answer;
select is(
  array[(select answer from gaps), pg_temp.lines('team'),
        pg_temp.q($q$ select concat(jsonb_array_length(before -> 'features'), ' ', jsonb_array_length(after -> 'features'))
                        from billing.admin_changes where reason = 'AB: every line' $q$)],
  array['saved', 'address_search f none, emails f none, photos f none, texts f none', '0 4'],
  'Given a plan with no line for a feature, when it is saved with that feature off, then it has a line, and the history shows it had none');

select pg_temp.fresh() \g /dev/null
insert into billing.features (key, kind, cost_micros) values ('hologram', 'counts', 0);
insert into billing.plan_features (plan, feature, kind, is_on) values ('solo', 'hologram', 'counts', true);
create temp table unnamed as
  select pg_temp.set_plan('solo', pg_temp.line(pg_temp.plan_now('solo'), 'emails', true), 'AB: not all') as answer;
select is(
  array[(select answer from unnamed), pg_temp.rule('cy keys', 'hologram'), pg_temp.rule('cy keys', 'emails')],
  array['saved', 't none', 't none'],
  'Given a feature the save doesn''t name, when the plan is saved, then its line stays as it was');

-- A switch

select pg_temp.fresh() \g /dev/null
create temp table flips (n int, answer text, asked text);
insert into flips (n, answer) select 1, pg_temp.set_switch('address_search', true, 2000, 'AB: 1 pause');
update flips set asked = pg_temp.take('key pro', 'address_search', 'one') where n = 1;
insert into flips (n, answer) select 2, pg_temp.set_switch('address_search', false, 2000, 'AB: 2 back');
update flips set asked = pg_temp.take('key pro', 'address_search', 'two') where n = 2;
select is(
  (select array_agg(concat_ws(' ', answer, asked) order by n) from flips)
  || array(select concat_ws(' ', changed_by, coalesce(business_id::text, 'everyone'), what,
                            before ->> 'paused', after ->> 'paused', after ->> 'day_limit', reason)
             from billing.admin_changes where reason in ('AB: 1 pause', 'AB: 2 back') order by reason),
  array['saved paused', 'saved taken',
        concat_ws(' ', pg_temp.id('ada'), 'everyone', 'feature.address_search', 'false', 'true', '2000', 'AB: 1 pause'),
        concat_ws(' ', pg_temp.id('ada'), 'everyone', 'feature.address_search', 'true', 'false', '2000', 'AB: 2 back')],
  'Given a feature is paused, when the next request asks, then it is `paused`; turned back on, the next is `taken`; one change row each has who, before, after and reason');

select pg_temp.fresh() \g /dev/null
create temp table numbers (n int, answer text, asked text, full_since text);
insert into numbers (n, answer) select 1, pg_temp.set_switch('address_search', false, 1, 'AB: one a day');
update numbers set asked = concat_ws(' ', pg_temp.take('key pro', 'address_search', 'a'),
                                     pg_temp.take('key pro', 'address_search', 'b')) where n = 1;
update numbers set full_since = (pg_temp.switch('address_search', 'full_since') is not null)::text where n = 1;
insert into numbers (n, answer) select 2, pg_temp.set_switch('address_search', false, 3, 'AB: three a day');
update numbers set full_since = coalesce(pg_temp.switch('address_search', 'full_since'), 'not full') where n = 2;
update numbers set asked = pg_temp.take('key pro', 'address_search', 'c') where n = 2;
select is(
  (select array_agg(concat_ws(', ', answer, asked, full_since) order by n) from numbers),
  array['saved, taken paused, true', 'saved, taken, not full'],
  'Given a number a day is changed, when the next request asks, then the new number counts; a day that was full and now has room is not `fullSince`');

select pg_temp.fresh() \g /dev/null
select is(
  array[pg_temp.set_switch('address_search', false, null, 'AB: bad number'),
        pg_temp.set_switch('emails', false, 5, 'AB: bad number'),
        pg_temp.set_switch('address_search', false, 20001, 'AB: bad number'),
        pg_temp.state('address_search'), pg_temp.state('emails'), pg_temp.changes('AB: bad number')::text],
  array['day_limit_needed', 'no_limit_here', 'day_limit_too_high', 'f 2000', 'f none', '0'],
  'Given a number a day is removed, put on a feature only counted, or a new one is over 20,000, when it is sent, then it is refused and nothing is saved');

select pg_temp.fresh() \g /dev/null
update billing.features set day_limit = 50000 where key = 'address_search';
create temp table high as
  select pg_temp.set_switch('address_search', true, 50000, 'AB: stop it') as answer;
select is(
  array[(select answer from high), pg_temp.state('address_search')],
  array['saved', 't 50000'],
  'Given a number over 20,000 set by hand, when the feature is paused with that number unchanged, then it is paused');

-- What the admin saw, retries and reasons

select pg_temp.fresh() \g /dev/null
create temp table stale (n int, answer text);
insert into stale values
  (1, pg_temp.set_plan('early_access', pg_temp.plan_now('early_access') || '{"price_cents": 4900}', 'AB: stale',
                       pg_temp.plan_now('early_access') || '{"price_cents": 100}')),
  (2, pg_temp.set_plan('early_access', pg_temp.plan_now('early_access') || '{"price_cents": 4900}', 'AB: stale',
                       pg_temp.line(pg_temp.plan_now('early_access'), 'address_search', true, 400))),
  (3, pg_temp.set_switch('address_search', true, 2000, 'AB: stale', '{"paused": false, "day_limit": 1500}')),
  (4, pg_temp.set_switch('address_search', false, 3000, 'AB: stale', '{"paused": true, "day_limit": 2000}'));
select is(
  (select array_agg(answer order by n) from stale)
  || array[pg_temp.changes('AB: stale')::text, pg_temp.events()::text,
           pg_temp.plan_now('early_access') ->> 'price_cents', pg_temp.state('address_search')],
  array['changed_since', 'changed_since', 'changed_since', 'changed_since', '0', '0', null, 'f 2000'],
  'Given what the admin saw is not what is there, when they save a plan or a switch, then `changed_since` and nothing is saved');

select pg_temp.fresh() \g /dev/null
create temp table seen_first as select pg_temp.plan_now('early_access') as plan;
create temp table twice (n int, answer text);
insert into twice select 1, pg_temp.set_plan('early_access', plan || '{"price_cents": 4900}', 'AB: twice', plan) from seen_first;
insert into twice select 2, pg_temp.set_switch('texts', true, 1000, 'AB: twice', '{"paused": false, "day_limit": 1000}');
create temp table once as select pg_temp.changes('AB: twice') as changes, pg_temp.events() as events;
insert into twice select 3, pg_temp.set_plan('early_access', plan || '{"price_cents": 4900}', 'AB: twice', plan) from seen_first;
insert into twice select 4, pg_temp.set_switch('texts', true, 1000, 'AB: twice', '{"paused": false, "day_limit": 1000}');
select is(
  (select array_agg(answer order by n) from twice)
  || array[(select changes::text from once), pg_temp.changes('AB: twice')::text,
           (pg_temp.events() - (select events from once))::text],
  array['saved', 'saved', 'saved', 'saved', '2', '2', '0'],
  'Given it already is as asked, when it is sent (a retry), then it answers `saved`, with no change row and no event');

select pg_temp.fresh() \g /dev/null
create temp table bad_reasons as
  select r.reason, a.answer
    from (values (null::text), ('zq'), ('  zq  '), (repeat('zq', 250) || 'z')) r (reason)
   cross join lateral (values
      (pg_temp.set_plan('early_access', pg_temp.plan_now('early_access') || '{"price_cents": 4900}', r.reason)),
      (pg_temp.set_switch('address_search', true, 2000, r.reason))) a (answer);
select is(
  array[(select string_agg(distinct split_part(answer, ' ', 1) || ' ' || split_part(answer, ' ', 2), ',') from bad_reasons),
        (select count(*)::text from bad_reasons where position(btrim(reason) in answer) > 0),
        pg_temp.plan_now('early_access') ->> 'price_cents', pg_temp.state('address_search')],
  array['error 22023', '0', null, 'f 2000'],
  'Given a write with no reason, or one under 3 or over 500 characters, when it is sent, then it is refused and the error does not hold it');

-- Events

select pg_temp.fresh() \g /dev/null
select pg_temp.set_plan('early_access', pg_temp.plan_now('early_access') || '{"price_cents": 4900}', 'AB: tell all'),
       pg_temp.set_switch('address_search', true, 2000, 'AB: tell all') \g /dev/null
select is(
  array(select concat_ws(' ', count(*),
                 count(*) filter (where o.business_id = pg_temp.id('oldest')),
                 count(distinct o.payload ->> 'changeId'),
                 sum((select count(*) from jsonb_object_keys(o.payload) k where k not in ('changeId', 'adminId'))))
          from platform.outbox o where o.name = 'AdminChangeSaved')
  || array(select p.name || ' ' || (select count(*) from platform.outbox o
             where o.name = 'AdminChangeSaved' and o.payload ->> 'adminId' = pg_temp.id(p.name)::text)
             from unnest(array['ada', 'ban', 'bea', 'nora', 'rem']) p (name) order by 1),
  array['6 6 2 0', 'ada 2', 'ban 0', 'bea 2', 'nora 2', 'rem 0'],
  'Given a write for everyone, when it is saved, then one `AdminChangeSaved` waits for each admin, on the oldest business, with ids only');

select pg_temp.fresh() \g /dev/null
create temp table by_hand as
  select pg_temp.q($q$ select billing.set_feature('address_search', 'AB: by hand', paused => true)::text $q$) as answer;
select is(
  array[pg_temp.changes('AB: by hand')::text, pg_temp.events()::text,
        (select case when answer like 'error %' then answer else answer::jsonb ->> 'change' end from by_hand)],
  array['1', '0', (select id::text from billing.admin_changes where reason = 'AB: by hand')],
  'Given a switch set by hand, when it is saved, then there is still no event');

select ok(
  pg_temp.as_person('ada', 'select billing.admin_emails()::text') like 'error 42501 %'
  and pg_temp.q($q$
    select string_agg(e ->> 'email', ',' order by e ->> 'email')
      from jsonb_array_elements(pg_temp.as_person(null, 'select billing.admin_emails()::text')::jsonb) e $q$)
      = 'ada@b848.test,bea@b848.test,nora@b848.test',
  'Given a caller, when `billing.admin_emails` runs, then it is refused; the system gets only the admins who may open the door now');

select * from finish();
rollback;
