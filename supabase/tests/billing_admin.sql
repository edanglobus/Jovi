-- B681: the admin functions of billing: who may run them, and what a write does.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b681.md
-- "At once" and what an answer holds are in apps/api admin.routes.db.test.ts.
-- What these tests expect of the functions, beyond the spec's table:
--   a write answers jsonb {outcome}; `seen` is the plan's key, or jsonb {choice, month_limit, ends_at}
--   admin_business answers jsonb {features: [{key, choice, ...}]}; null when there is no such business
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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
  select overlay(overlay(md5('b681 ' || name) placing '4' from 13) placing '8' from 17)::uuid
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

create function pg_temp.set_plan(
  business text, plan text, reason text, seen text, person text default 'ada')
returns text language sql as $$
  select pg_temp.as_person(person, format(
    'select billing.admin_set_business_plan(%L::uuid, %L::uuid, %L, %L, %L) ->> ''outcome''',
    pg_temp.id(coalesce(person, 'ada')), pg_temp.id(business), plan, reason, seen))
$$;
create function pg_temp.own(choice text, month_limit int default null, ends_at timestamptz default null)
returns jsonb language sql as $$
  select jsonb_build_object('choice', choice, 'month_limit', month_limit, 'ends_at', ends_at)
$$;
create function pg_temp.set_feature(
  business text, feature text, wish jsonb, reason text, seen jsonb, person text default 'ada')
returns text language sql as $$
  select pg_temp.as_person(person, format(
    'select billing.admin_set_business_feature(%L::uuid, %L::uuid, %L, %L, %L::integer, %L::timestamptz, %L, %L::jsonb)
            ->> ''outcome''',
    pg_temp.id(coalesce(person, 'ada')), pg_temp.id(business), feature,
    wish ->> 'choice', wish ->> 'month_limit', wish ->> 'ends_at', reason, seen))
$$;
create function pg_temp.read_business(business text) returns text language sql as $$
  select pg_temp.as_person('ada', format('select billing.admin_business(%L::uuid, %L::uuid)::text',
                                         pg_temp.id('ada'), pg_temp.id(business)))
$$;
create function pg_temp.read_choice(business text, feature text) returns text language plpgsql as $$
declare
  answer text := pg_temp.read_business(business);
begin
  if answer is null or answer like 'error %' then return answer; end if;
  return jsonb_path_query_first(answer::jsonb, '$.features[*] ? (@.key == $key).choice',
                                jsonb_build_object('key', feature)) #>> '{}';
end
$$;

-- What is saved, read as the owner of the database.
create function pg_temp.rule(business text, feature text) returns text language sql as $$
  select concat(r.is_on, ' ', coalesce(r.month_limit::text, 'none'))
    from billing.rules_of(pg_temp.id(business), now()) r where r.feature = rule.feature
$$;
create function pg_temp.plan_of(business text) returns text language sql as $$
  select p.plan from billing.business_plans p where p.business_id = pg_temp.id(business)
$$;
create function pg_temp.live_rows(business text, feature text) returns int language sql as $$
  select count(*)::int from billing.business_features f
   where f.business_id = pg_temp.id(business) and f.feature = live_rows.feature and f.deleted_at is null
$$;
create function pg_temp.changes(reason text default null) returns int language sql as $$
  select count(*)::int from billing.admin_changes c
   where changes.reason is null or c.reason = changes.reason
$$;
create function pg_temp.events() returns int language sql as $$
  select count(*)::int from platform.outbox where name = 'AdminChangeSaved'
$$;
-- Puts a business back on early_access with no change of its own.
create function pg_temp.fresh(business text default 'key pro') returns void language sql as $$
  delete from billing.business_features where business_id = pg_temp.id(business);
  update billing.business_plans set plan = 'early_access' where business_id = pg_temp.id(business);
  delete from platform.outbox where name = 'AdminChangeSaved';
$$;

-- ada, bea: admins with a code. nora: an admin with no code. rem: an admin whose row was removed.
-- ban: an admin whose login is banned. olive: the owner. tim: a tech.
insert into auth.users (id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into identity.users (id, name) values
  (pg_temp.id('olive'), 'Olive'), (pg_temp.id('tim'), 'Tim');
insert into identity.user_logins (user_id, email)
  select pg_temp.id(p), p || '@b681.test' from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('key pro'), 'Key Pro', 'America/Chicago', 35),
  (pg_temp.id('bob locks'), 'Bob Locks', 'America/Chicago', 35),
  (pg_temp.id('closed'), 'Closed Keys', 'America/Chicago', 35);
update identity.businesses set deleted_at = now() where id = pg_temp.id('closed');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner role'), pg_temp.id('key pro'), 'owner', 'Owner'),
  (pg_temp.id('tech role'), pg_temp.id('key pro'), 'tech', 'Tech');
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('key pro'), pg_temp.id('olive'), pg_temp.id('owner role')),
  (pg_temp.id('key pro'), pg_temp.id('tim'), pg_temp.id('tech role'));
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  select pg_temp.id(p || ' device'), pg_temp.id(p), 'totp', 'verified', now(), now()
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into platform.admins (user_id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'nora', 'rem', 'ban']) p;
delete from platform.admins where user_id = pg_temp.id('rem');
update auth.users set banned_until = now() + interval '1 day' where id = pg_temp.id('ban');
-- A session has its person's name. All took a code now, only nora just logged in.
insert into auth.sessions (id, user_id, aal, factor_id)
  select pg_temp.id(p), pg_temp.id(p),
         case when p = 'nora' then 'aal1' else 'aal2' end::auth.aal_level, pg_temp.id(p || ' device')
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;
insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
  select gen_random_uuid(), pg_temp.id(p), case when p = 'nora' then 'otp' else 'totp' end, now(), now()
    from unnest(array['ada', 'bea', 'nora', 'rem', 'ban', 'olive', 'tim']) p;

-- Every function an admin calls, with a wish that would be saved.
create function pg_temp.admin_calls(session text) returns table (name text, query text) language sql as $$
  select c.name, format('select x::text from billing.%s(%L::uuid, %s) x limit 1', c.name, pg_temp.id(session), c.rest)
    from (values
      ('admin_businesses', 'null, null, null, 25'),
      ('admin_business', format('%L::uuid', pg_temp.id('key pro'))),
      ('admin_changes_page', 'null, null, null, 25'),
      ('admin_set_business_plan', format('%L::uuid, ''solo'', ''AB: not allowed'', ''early_access''', pg_temp.id('key pro'))),
      ('admin_set_business_feature',
       format('%L::uuid, ''address_search'', ''off'', null, null, ''AB: not allowed'', %L::jsonb',
              pg_temp.id('key pro'), pg_temp.own('plan')))) c (name, rest)
  union all
  select 'admin_plans', format('select x::text from billing.admin_plans(%L::uuid) x limit 1', pg_temp.id(session))
$$;
create function pg_temp.untouched() returns text language sql as $$
  select concat_ws(' ', pg_temp.changes('AB: not allowed'), pg_temp.events(), pg_temp.plan_of('key pro'),
                   pg_temp.rule('key pro', 'address_search'))
$$;

-- Who may

select is(
  array(select distinct pg_temp.as_person(p.person, c.query)
          from (values ('olive', 'olive'), ('tim', 'tim'), ('rem', 'rem'), (null, 'ada')) p (person, session),
               pg_temp.admin_calls(p.session) c)
  || pg_temp.untouched(),
  array['error 42501 not_admin', '0 0 early_access t 500'],
  'Given an owner, a tech, a removed admin or no caller, when any admin function runs, then 42501 `not_admin` and nothing is read or saved');

select is(
  array(select distinct pg_temp.as_person('nora', c.query) from pg_temp.admin_calls('nora') c)
  || array(select distinct pg_temp.as_person('ada', c.query) from pg_temp.admin_calls('no such session') c)
  || pg_temp.untouched(),
  array['error 42501 second_step_needed', 'error 42501 second_step_needed', '0 0 early_access t 500'],
  'Given the API skips its own check, when an admin function runs without the code, then the database refuses it with `second_step_needed`');

create temp table doors (door text, for_api boolean);
insert into doors values
  ('billing.admin_businesses', true), ('billing.admin_business', true), ('billing.admin_plans', true),
  ('billing.admin_changes_page', true), ('billing.admin_set_business_plan', true),
  ('billing.admin_set_business_feature', true), ('billing.admin_change_email', true),
  -- Only for the functions above.
  ('identity.admin_businesses', false), ('identity.admin_login_email', false), ('platform.admin_ids', false);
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
  'Given `anon`, `authenticated` or `service_role`, when it runs an admin function, then it is refused; the three doors to other modules are for no role at all');

select ok(
  pg_temp.as_person('ada', format('select billing.admin_change_email(%L::uuid, %L::uuid)::text',
                                  pg_temp.id('no change'), pg_temp.id('ada'))) like 'error 42501 %'
  and pg_temp.as_person(null, format('select billing.admin_change_email(%L::uuid, %L::uuid)::text',
                                     pg_temp.id('no change'), pg_temp.id('ada'))) is null,
  'Given a signed-in caller, an admin too, when it runs `admin_change_email`, then it is refused; the system gets an answer');

-- A write

select pg_temp.fresh() \g /dev/null
insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
values (pg_temp.id('key pro'), 'texts', 'stops', true, 5);
create temp table moved as
  select pg_temp.set_plan('key pro', 'solo', 'AB: to solo', 'early_access') as answer;
select is(
  array[(select answer from moved), pg_temp.plan_of('key pro'),
        pg_temp.rule('key pro', 'address_search'), pg_temp.rule('key pro', 'texts'),
        pg_temp.q($q$ select jsonb_agg(jsonb_build_object('who', changed_by, 'business', business_id, 'what', what,
                                         'before', before, 'after', after))::text
                        from billing.admin_changes where reason = 'AB: to solo' $q$)],
  array['saved', 'solo', 'f none', 't 5',
        jsonb_build_array(jsonb_build_object('who', pg_temp.id('ada'), 'business', pg_temp.id('key pro'),
          'what', 'business.plan', 'before', jsonb_build_object('plan', 'early_access'),
          'after', jsonb_build_object('plan', 'solo')))::text],
  'Given a business on a plan, when its plan is changed, then the new plan decides at once, its own changes of a feature stay, and one change row has who, before, after and reason');

select pg_temp.fresh() \g /dev/null
create temp table steps (n int, answer text, rule text, other text);
insert into steps select 1, pg_temp.set_feature('key pro', 'address_search', pg_temp.own('on', 900), 'AB: 1 on', pg_temp.own('plan'));
update steps set rule = pg_temp.rule('key pro', 'address_search'), other = pg_temp.rule('bob locks', 'address_search') where n = 1;
insert into steps select 2, pg_temp.set_feature('key pro', 'address_search', pg_temp.own('off'), 'AB: 2 off', pg_temp.own('on', 900));
update steps set rule = pg_temp.rule('key pro', 'address_search'), other = pg_temp.rule('bob locks', 'address_search') where n = 2;
insert into steps select 3, pg_temp.set_feature('key pro', 'address_search', pg_temp.own('plan'), 'AB: 3 plan', pg_temp.own('off'));
update steps set rule = pg_temp.rule('key pro', 'address_search'), other = pg_temp.rule('bob locks', 'address_search') where n = 3;
select is(
  (select array_agg(concat_ws(', ', answer, rule, other) order by n) from steps)
  || (select array_agg(jsonb_build_array(what, before, after)::text order by reason)
        from billing.admin_changes where reason in ('AB: 1 on', 'AB: 2 off', 'AB: 3 plan')),
  array['saved, t 900, t 500', 'saved, f none, t 500', 'saved, t 500, t 500',
    jsonb_build_array('business_feature.address_search', pg_temp.own('plan', 500) || '{"on": true}',
                      pg_temp.own('on', 900) || '{"on": true}')::text,
    jsonb_build_array('business_feature.address_search', pg_temp.own('on', 900) || '{"on": true}',
                      pg_temp.own('off') || '{"on": false}')::text,
    jsonb_build_array('business_feature.address_search', pg_temp.own('off') || '{"on": false}',
                      pg_temp.own('plan', 500) || '{"on": true}')::text],
  'Given a feature is set on, off or back to the plan for one business, when it is saved, then `rules_of` follows, another business does not change, and one change row holds what it came to before and after');

select pg_temp.fresh() \g /dev/null
insert into billing.business_features (business_id, feature, kind, is_on, month_limit, ends_at)
values (pg_temp.id('key pro'), 'texts', 'stops', true, 5, now() - interval '1 second');
create temp table ended as select pg_temp.read_choice('key pro', 'texts') as choice, null::text as answer;
update ended set answer = pg_temp.set_feature('key pro', 'texts', pg_temp.own('on', 7), 'AB: new one', pg_temp.own('plan'));
select is(
  (select array[choice, answer] from ended)
  || array[pg_temp.read_choice('key pro', 'texts'), pg_temp.live_rows('key pro', 'texts')::text,
           pg_temp.rule('key pro', 'texts')],
  array['plan', 'saved', 'on', '1', 't 7'],
  'Given a change whose end passed, when the business is read, then it says `plan`; when a new one is saved, then there is one live row');

-- What the admin saw

select pg_temp.fresh() \g /dev/null
insert into billing.business_features (business_id, feature, kind, is_on, month_limit, ends_at) values
  (pg_temp.id('key pro'), 'address_search', 'stops', true, 900, null),
  (pg_temp.id('key pro'), 'texts', 'stops', true, 5, now() - interval '1 second'),
  (pg_temp.id('key pro'), 'emails', 'counts', false, null, '2100-01-01 00:00:00.123456+00');
create temp table stale (n int, answer text);
insert into stale values
  (1, pg_temp.set_plan('key pro', 'team', 'AB: stale', 'solo')),
  (2, pg_temp.set_feature('key pro', 'address_search', pg_temp.own('off'), 'AB: stale', pg_temp.own('plan'))),
  (3, pg_temp.set_feature('key pro', 'address_search', pg_temp.own('off'), 'AB: stale', pg_temp.own('on', 500))),
  (4, pg_temp.set_feature('key pro', 'texts', pg_temp.own('off'), 'AB: stale',
                          pg_temp.own('on', 5, now() - interval '1 second')));
create temp table after_stale as
  select concat_ws(' ', pg_temp.changes('AB: stale'), pg_temp.events(), pg_temp.plan_of('key pro'),
                   pg_temp.rule('key pro', 'address_search')) as saved;
-- The API gives a time to the millisecond; the database keeps microseconds.
select is(
  (select array_agg(answer order by n) from stale) || (select saved from after_stale)
  || pg_temp.set_feature('key pro', 'emails', pg_temp.own('plan'), 'AB: seen in milliseconds',
                         pg_temp.own('off', null, '2100-01-01 00:00:00.123+00')),
  array['changed_since', 'changed_since', 'changed_since', 'changed_since', '0 0 early_access t 900', 'saved'],
  'Given what the admin saw is not what is there, when they save, then `changed_since` and nothing is saved, also for a change whose end passed meanwhile');

select pg_temp.fresh() \g /dev/null
create temp table twice (n int, answer text, events int);
insert into twice select 1, pg_temp.set_plan('key pro', 'team', 'AB: twice', 'early_access');
insert into twice select 2, pg_temp.set_feature('key pro', 'texts', pg_temp.own('on', 9, '2100-01-01 00:00+00'), 'AB: twice', pg_temp.own('plan'));
create temp table once as select pg_temp.changes('AB: twice') as changes, pg_temp.events() as events;
insert into twice select 3, pg_temp.set_plan('key pro', 'team', 'AB: twice', 'early_access');
insert into twice select 4, pg_temp.set_feature('key pro', 'texts', pg_temp.own('on', 9, '2100-01-01 00:00+00'), 'AB: twice', pg_temp.own('plan'));
insert into twice select 5, pg_temp.set_feature('key pro', 'photos', pg_temp.own('plan'), 'AB: twice', pg_temp.own('plan'));
select is(
  (select array_agg(answer order by n) from twice)
  || array[(select changes::text from once), pg_temp.changes('AB: twice')::text,
           (pg_temp.events() - (select events from once))::text],
  array['saved', 'saved', 'saved', 'saved', 'saved', '2', '2', '0'],
  'Given the business already is as asked, when it is sent (a retry), then it answers the same, with no change row and no event');

select pg_temp.fresh() \g /dev/null
select is(
  array[pg_temp.set_feature('key pro', 'texts', pg_temp.own('on'), 'AB: limits', pg_temp.own('plan')),
        pg_temp.set_feature('key pro', 'photos', pg_temp.own('on', 10), 'AB: limits', pg_temp.own('plan')),
        pg_temp.changes('AB: limits')::text, pg_temp.rule('key pro', 'texts'), pg_temp.rule('key pro', 'photos')],
  array['limit_needed', 'no_limit_here', '0', 'f none', 't none'],
  'Given a feature that stops, when it is set on with no limit, then `limit_needed`; a feature only counted with a number is refused');

select pg_temp.fresh() \g /dev/null
create temp table bad_reasons as
  select r.reason, a.answer, pg_temp.changes() as changes
    from (values (null::text), ('zq'), ('  zq  '), (repeat('zq', 250) || 'z')) r (reason)
   cross join lateral (values
      (pg_temp.set_plan('key pro', 'solo', r.reason, 'early_access')),
      (pg_temp.set_feature('key pro', 'address_search', pg_temp.own('off'), r.reason, pg_temp.own('plan')))) a (answer);
select is(
  array[(select string_agg(distinct split_part(answer, ' ', 1) || ' ' || split_part(answer, ' ', 2), ',') from bad_reasons),
        (select count(*)::text from bad_reasons where position(btrim(reason) in answer) > 0),
        (select count(distinct changes)::text from bad_reasons),
        pg_temp.plan_of('key pro'), pg_temp.rule('key pro', 'address_search')],
  array['error 22023', '0', '1', 'early_access', 't 500'],
  'Given a write with no reason, or one under 3 or over 500 characters, when it is sent, then it is refused and the error does not hold it');

create temp table gone as
  select b.name, pg_temp.read_business(b.name) as read,
         pg_temp.set_plan(b.name, 'solo', 'AB: gone', 'early_access') as plan,
         pg_temp.set_feature(b.name, 'address_search', pg_temp.own('off'), 'AB: gone', pg_temp.own('plan')) as feature
    from (values ('closed'), ('no such business')) b (name);
create temp table listed as
  select pg_temp.as_person('ada', format(
    'select string_agg(x::text, '' '') from billing.admin_businesses(%L::uuid, null, null, null, 25) x',
    pg_temp.id('ada'))) as answer;
select is(
  (select array_agg(concat_ws(' ', coalesce(read, 'null'), plan, feature) order by name) from gone)
  || array[pg_temp.changes('AB: gone')::text,
           (select (answer like '%' || pg_temp.id('key pro') || '%')::text from listed),
           (select (answer like '%' || pg_temp.id('closed') || '%')::text from listed)],
  array['null not_found not_found', 'null not_found not_found', '0', 'true', 'false'],
  'Given a closed or unknown business, when it is read or changed, then `not_found`, and the list leaves it out');

-- The event

select pg_temp.fresh() \g /dev/null
select pg_temp.set_plan('key pro', 'solo', 'AB: one event each', 'early_access') \g /dev/null
select is(
  (select array[count(*)::text,
                -- Nothing but ids: no name, email, plan or reason.
                coalesce(sum((select count(*) from jsonb_each_text(o.payload) v
                               where v.value !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')), 0)::text,
                count(*) filter (where o.business_id = pg_temp.id('key pro'))::text,
                count(*) filter (where o.payload::text like
                  '%' || (select c.id from billing.admin_changes c where c.reason = 'AB: one event each') || '%')::text]
     from platform.outbox o where o.name = 'AdminChangeSaved')
  || array(select p.name || ' ' || (select count(*) from platform.outbox o
             where o.name = 'AdminChangeSaved' and o.payload::text like '%' || pg_temp.id(p.name) || '%')
             from unnest(array['ada', 'ban', 'bea', 'nora', 'rem']) p (name) order by 1),
  array['3', '0', '3', '3', 'ada 1', 'ban 0', 'bea 1', 'nora 1', 'rem 0'],
  'Given a write, when it is saved, then one event `AdminChangeSaved` waits for each admin, with ids only, in the same transaction');

create temp table before_hand as select pg_temp.events() as events;
select billing.set_feature('address_search', 'AB: by hand', paused => true) \g /dev/null
update billing.business_plans set plan = 'team' where business_id = pg_temp.id('key pro');
select is(
  array[(select events from before_hand), pg_temp.changes('AB: by hand'), pg_temp.events()], array[3, 1, 3],
  'Given a write by hand in the database, when it is saved, then there is no event');

-- The same rule is written twice: for the caller, and for all admins. After the events, which count admins.
insert into auth.users (id, banned_until) values
  (pg_temp.id('was banned'), now() - interval '1 second'), (pg_temp.id('erased'), null);
insert into identity.users (id, name) values (pg_temp.id('erased'), 'Erased');
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  select pg_temp.id(p || ' device'), pg_temp.id(p), 'totp', 'verified', now(), now()
    from unnest(array['was banned', 'erased']) p;
insert into platform.admins (user_id) values (pg_temp.id('was banned')), (pg_temp.id('erased'));
update identity.users set deleted_at = now() where id = pg_temp.id('erased');
select is(
  array(select concat_ws(' ', p.name, pg_temp.as_person(p.name, 'select platform.is_admin()::text'),
                         pg_temp.id(p.name) in (select a.id from platform.admin_ids() a (id)))
          from unnest(array['ada', 'ban', 'erased', 'rem', 'was banned']) p (name) order by p.name),
  array['ada true t', 'ban false f', 'erased false f', 'rem false f', 'was banned true t'],
  'Given a live, banned, erased or removed admin, or one whose ban ended, when `is_admin` and `admin_ids` run, then they agree');

select * from finish();
rollback;
