-- B809 acceptance "Planning", "Send" and "Permissions": the hourly planner adds one
-- 'messaging.settle_up_reminder' item for 17:00 local on a business's settle-up day;
-- messaging.settle_up_reminder writes one settle_up_day row to each person who may settle up.
-- Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
-- now() is fixed for the transaction, so a line that needs a local hour picks a time zone where it is
-- that hour now. Statements on new objects go through pg_temp.answer, so one red line stops no other.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000809' || tag)::uuid
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails.
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- A fixed-offset zone where the local hour is `hour` right now (Etc/GMT-3 is UTC+3).
create function pg_temp.zone_at(hour int) returns text language sql stable as $$
  select z from (
    select h, case when h > 0 then 'Etc/GMT-' || h when h < 0 then 'Etc/GMT+' || -h
                   else 'Etc/GMT' end as z
      from generate_series(-12, 14) h) s
   where extract(hour from now() at time zone z) = hour
   order by abs(h) limit 1
$$;
create function pg_temp.today(zone text) returns date language sql stable as $$
  select (now() at time zone zone)::date
$$;

-- Planner businesses: b01 at 15:00, b02 at 13:00, b03 at 18:00, b04 at 15:00 on another weekday, b05 at
-- 15:00 but deleted. Send businesses (New York): b11 Lock Pros, b12 Even Keys (settled), b13 Off Keys,
-- b14 Quiet Keys, b15 Own Keys, b16 Moved Keys, b17 Gone Keys (deleted), b18 Half Keys, b19 Bob Locks.
create temp table shops (bb text primary key, name text, zone text, shift int, gone boolean);
insert into shops values
  ('01', 'Day Keys', pg_temp.zone_at(15), 0, false), ('02', 'Early Keys', pg_temp.zone_at(13), 0, false),
  ('03', 'Late Keys', pg_temp.zone_at(18), 0, false), ('04', 'Other Keys', pg_temp.zone_at(15), 1, false),
  ('05', 'Shut Keys', pg_temp.zone_at(15), 0, true), ('11', 'Lock Pros', 'America/New_York', 0, false),
  ('12', 'Even Keys', 'America/New_York', 0, false), ('13', 'Off Keys', 'America/New_York', 0, false),
  ('14', 'Quiet Keys', 'America/New_York', 0, false), ('15', 'Own Keys', 'America/New_York', 0, false),
  ('16', 'Moved Keys', 'America/New_York', 1, false), ('17', 'Gone Keys', 'America/New_York', 0, true),
  ('18', 'Half Keys', 'America/New_York', 0, false), ('19', 'Bob Locks', 'America/New_York', 0, false);

-- a00 Olive owns every send business but Bob Locks, a01 Cody co-owns Off Keys, a02 Dani and a03 Mike are
-- techs, a04 Ned is a disabled owner and a05 Sue may only settle (both in Half Keys), a06 Bob.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('a0' || n), '+1555080900' || n, now() from generate_series(0, 6) n;
insert into identity.users (id, phone, name)
  select pg_temp.id('a0' || n), '+1555080900' || n,
         (array['Olive', 'Cody', 'Dani', 'Mike', 'Ned', 'Sue', 'Bob'])[n + 1] from generate_series(0, 6) n;
insert into identity.businesses (id, name, time_zone, settle_up_weekday, deleted_at)
  select pg_temp.id('b' || s.bb), s.name, s.zone,
         (extract(dow from pg_temp.today(s.zone))::int + s.shift) % 7,
         case when s.gone then now() - interval '1 day' end
    from shops s;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id('d' || bb), pg_temp.id('b' || bb), 'owner', 'Owner' from shops
  union all select pg_temp.id('e' || bb), pg_temp.id('b' || bb), 'technician', 'Technician' from shops
  union all select pg_temp.id('f18'), pg_temp.id('b18'), 'settler', 'Settler';
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b' || bb), pg_temp.id('d' || bb), p.key from shops cross join identity.permissions p
  union all select pg_temp.id('b' || bb), pg_temp.id('e' || bb), k
              from shops cross join unnest(array['job.accept', 'balance.view_own']) k
  union all select pg_temp.id('b18'), pg_temp.id('f18'), 'settlement.manage';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active)
  select pg_temp.id('b' || bb), pg_temp.id('a00'), pg_temp.id('d' || bb), null, true
    from shops where bb between '11' and '18'
  union all select pg_temp.id('b' || bb), pg_temp.id('a02'), pg_temp.id('e' || bb), 40, true
              from shops where bb > '10'
  union all values
    (pg_temp.id('b11'), pg_temp.id('a03'), pg_temp.id('e11'), 40, true),
    (pg_temp.id('b13'), pg_temp.id('a01'), pg_temp.id('d13'), null, true),
    (pg_temp.id('b18'), pg_temp.id('a04'), pg_temp.id('d18'), null, false),
    (pg_temp.id('b18'), pg_temp.id('a05'), pg_temp.id('f18'), null, true),
    (pg_temp.id('b19'), pg_temp.id('a06'), pg_temp.id('d19'), null, true);

insert into messaging.settings (business_id, user_id, category, enabled)
  select pg_temp.id('b13'), pg_temp.id('a00'), 'settle_up_day', false
   where messaging.is_category('settle_up_day');
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.id('b14'), pg_temp.id('a00'),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);

-- Unsettled lines, with no job behind them. Even Keys: one tech's lines sum to zero, the other is settled.
set local session_replication_role = replica;
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
  select pg_temp.id('c' || lpad(l.n::text, 2, '0')), pg_temp.id('b' || l.bb), pg_temp.id(l.tech),
         gen_random_uuid(), 'job', l.cents
    from (values (1, '11', 'a02', -31000), (2, '11', 'a03', 12050), (3, '12', 'a02', -500),
                 (4, '12', 'a02', 500), (5, '12', 'a03', -900), (6, '13', 'a02', -100),
                 (7, '14', 'a02', -100), (8, '15', 'a00', -700), (9, '16', 'a02', -100),
                 (10, '17', 'a02', -100), (11, '18', 'a02', -100), (12, '19', 'a02', -77700)
         ) l(n, bb, tech, cents);
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count)
  values (pg_temp.id('501'), pg_temp.id('b12'), pg_temp.id('a03'), -900, 1);
insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  values (pg_temp.id('b12'), pg_temp.id('501'), pg_temp.id('c05'));
set local session_replication_role = origin;

grant usage on schema extensions to jovi_api;

-- The reminder as the API runs it: jovi_api with no caller.
create function pg_temp.send(bb text, day date default pg_temp.today('America/New_York'))
returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role jovi_api';
  result := pg_temp.answer(format('select messaging.settle_up_reminder(%L, %L)', pg_temp.id('b' || bb), day));
  reset role;
  return result;
end
$$;

-- Who has settle_up_day rows in a business: "name:job", one per row ('-' for no job).
create function pg_temp.told(bb text) returns text[] language sql as $$
  select coalesce(array_agg(u.name || ':' || coalesce(n.job_id::text, '-') order by u.name), '{}')
    from messaging.notifications n join identity.users u on u.id = n.user_id
   where n.business_id = pg_temp.id('b' || bb) and n.category = 'settle_up_day'
$$;

create function pg_temp.items(bb text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('state', q.state, 'payload', q.payload,
           'local', q.run_at at time zone s.zone, 'by', q.requested_by)), '[]')
    from platform.queue q join shops s on q.business_id = pg_temp.id('b' || s.bb)
   where s.bb = items.bb and q.kind = 'messaging.settle_up_reminder'
$$;

-- Planning ---------------------------------------------------------------------------------------

select pg_temp.answer('select to_jsonb(messaging.plan_settle_up_reminders())');
select pg_temp.answer('select to_jsonb(messaging.plan_settle_up_reminders())');

select is(
  pg_temp.items('01'),
  jsonb_build_array(jsonb_build_object('state', 'waiting',
    'payload', jsonb_build_object('day', pg_temp.today(pg_temp.zone_at(15))),
    'local', pg_temp.today(pg_temp.zone_at(15)) + time '17:00', 'by', null)),
  'Given a live business on its settle-up day at 15:00 local, when the planner runs twice, then it has one waiting item with today''s date, due at 17:00 local, with no requester'
);
select is(
  jsonb_build_array(pg_temp.items('02'), pg_temp.items('03')), '[[], []]',
  'Given a business at 13:00 or at 18:00 on its settle-up day, when the planner runs, then it gets no item'
);
select is(pg_temp.items('04'), '[]',
  'Given a business at 15:00 on another weekday, when the planner runs, then it gets no item');
select is(pg_temp.items('05'), '[]', 'Given a deleted business, when the planner runs, then it gets no item');
select results_eq(
  $$select schedule, command from cron.job where jobname = 'plan-settle-up-reminders'$$,
  $$values ('52 * * * *', 'select messaging.plan_settle_up_reminders()')$$,
  'Given the migrations ran, when cron.job is read, then one ''plan-settle-up-reminders'' job runs the planner at minute 52 of each hour'
);

-- Send -------------------------------------------------------------------------------------------

create temp table answers (name text primary key, answer jsonb);
insert into answers select 'first', pg_temp.send('11');

select is(
  (select jsonb_build_object('outcome', a.answer -> 'outcome', 'name', a.answer -> 'businessName',
            'balances', a.answer -> 'balances', 'count', jsonb_array_length(a.answer -> 'notifications'),
            'user', a.answer #> '{notifications,0,user_id}', 'push', a.answer #> '{notifications,0,push}',
            'told', pg_temp.told('11'))
     from answers a where a.name = 'first'),
  jsonb_build_object('outcome', 'ok', 'name', 'Lock Pros',
    'balances', jsonb_build_array(
      jsonb_build_object('tech_id', pg_temp.id('a02'), 'tech_name', 'Dani', 'balance_cents', -31000),
      jsonb_build_object('tech_id', pg_temp.id('a03'), 'tech_name', 'Mike', 'balance_cents', 12050)),
    'count', 1, 'user', pg_temp.id('a00'), 'push', true, 'told', array['Olive:-']),
  'Given a tech who owes and one who is owed, when the reminder runs, then the owner gets one center row with no job, the techs get none, and the answer has both balances and one notification with push true'
);
select is(
  jsonb_build_array(pg_temp.send('11') -> 'notifications', pg_temp.told('11')), '[[], ["Olive:-"]]',
  'Given the reminder already ran, when it runs again the same day, then nobody gets a second row'
);
select is(
  jsonb_build_array(pg_temp.send('12') -> 'notifications', pg_temp.told('12')), '[[], []]',
  'Given every balance is zero or settled, when the reminder runs, then nobody gets a row'
);
select is(
  jsonb_build_array(pg_temp.send('13') -> 'outcome', pg_temp.told('13')), '["ok", ["Cody:-"]]',
  'Given an owner who turned settle_up_day off, when the reminder runs, then that owner gets no row and a co-owner does'
);
select is(
  jsonb_build_array(pg_temp.send('14') #> '{notifications,0,push}', pg_temp.told('14')), '[false, ["Olive:-"]]',
  'Given an owner in quiet hours, when the reminder runs, then the center row is saved and its notification has push false'
);
select is(
  jsonb_build_array(pg_temp.send('15') -> 'notifications', pg_temp.told('15')), '[[], []]',
  'Given only the owner''s own balance is open, when the reminder runs, then that owner gets no row'
);
select is(
  jsonb_build_array(pg_temp.send('19', pg_temp.today('America/New_York') - 1),
                    pg_temp.send('19', pg_temp.today('America/New_York') + 1), pg_temp.told('19')),
  '[{"outcome": "skipped", "reason": "not_today"}, {"outcome": "skipped", "reason": "not_today"}, []]',
  'Given the item''s day is not today, when it runs, then it answers skipped not_today and writes nothing'
);
select is(
  jsonb_build_array(pg_temp.send('16'), pg_temp.told('16')),
  '[{"outcome": "skipped", "reason": "day_changed"}, []]',
  'Given the owner picked another weekday since, when it runs, then it answers skipped day_changed and writes nothing'
);
select is(
  jsonb_build_array(pg_temp.send('17') -> 'notifications', pg_temp.told('17')), '[[], []]',
  'Given a deleted business, when the reminder runs, then nobody gets a row'
);

-- Permissions ------------------------------------------------------------------------------------

select is(
  jsonb_build_array(pg_temp.send('18') -> 'outcome', pg_temp.told('18')), '["ok", ["Olive:-"]]',
  'Given someone with `settlement.manage` but not `balance.view_all`, or a disabled owner, when the reminder runs, then they get no row'
);
select is(
  (select jsonb_build_array(
            (select count(*) from messaging.notifications n
              where n.user_id = pg_temp.id('a06') and n.category = 'settle_up_day'),
            a.answer -> 'outcome', a.answer::text like '%77700%')
     from answers a where a.name = 'first'),
  '[0, "ok", false]',
  'Given business B''s owner, when business A''s reminder runs, then they get nothing and no balance of B is in the answer'
);
select is(
  jsonb_build_array(pg_temp.runners('messaging.plan_settle_up_reminders()'),
                    pg_temp.runners('identity.settle_up_days()'),
                    pg_temp.runners('messaging.settle_up_reminder(uuid,date)')),
  '[[], [], ["jovi_api"]]',
  'Given the app roles, when they call the planner, the door or the reminder, then only `jovi_api` may run the reminder'
);
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
set local role jovi_api;
select throws_ok(
  format('select platform.enqueue(%L, ''messaging.settle_up_reminder'', %L)', pg_temp.id('b11'), '{"day": "2026-12-25"}'),
  '42501', null, 'Given an owner, when they enqueue the reminder''s item, then it is refused'
);
select throws_ok(
  format('select messaging.settle_up_reminder(%L, %L)', pg_temp.id('b19'), pg_temp.today('America/New_York')),
  '42501', null, 'Given a signed-in caller, when the reminder is asked for as them, then it is refused'
);
reset role;

select * from finish();
rollback;
