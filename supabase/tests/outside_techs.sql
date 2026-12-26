-- B652: people a business saves with a name and phone and no login, in the database.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md. The answers of the three routes:
-- outside-techs.routes.db.test.ts. Two calls at once: outside-techs.repo.db.test.ts.
-- Outside techs are made with the door, identity.outside_tech_to_send. Until it exists they get a
-- made-up id, so each line fails by itself.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b652 outside ' || name)::uuid $$;

-- Business a: Olive (owner), Ann (tech), Gus (only job.assign), Mia (only team.manage). b: Bob.
-- c: Cody and d: Dora, each the only owner. Mia's phone is changed below to one Olive saved.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555653' || n, now()
    from (values ('olive', '0001'), ('ann', '0002'), ('gus', '0003'), ('mia', '0004'), ('bob', '0005'),
                 ('cody', '0006'), ('dora', '0007')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555653' || n, initcap(p)
    from (values ('olive', '0001'), ('ann', '0002'), ('gus', '0003'), ('mia', '0004'), ('bob', '0005'),
                 ('cody', '0006'), ('dora', '0007')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), 'Shop ' || b, 'America/New_York', 40 from unnest(array['a', 'b', 'c', 'd']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['a', 'b', 'c', 'd']) b
  union all select pg_temp.id(r), pg_temp.id('a'), r, r from unnest(array['technician', 'assigner', 'manager']) r;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, unnest(array['a', 'b', 'c', 'd']) b
  union all select pg_temp.id('a'), pg_temp.id('technician'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all select pg_temp.id('a'), pg_temp.id('assigner'), 'job.assign'
  union all select pg_temp.id('a'), pg_temp.id('manager'), 'team.manage';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(r)
    from (values ('a', 'olive', 'aowner'), ('a', 'ann', 'technician'), ('a', 'gus', 'assigner'),
                 ('a', 'mia', 'manager'), ('b', 'bob', 'bowner'), ('c', 'cody', 'cowner'),
                 ('d', 'dora', 'downer')) x(b, p, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'b', 'c', 'd']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551653001', 'Grace', '7 Cedar Ct', 1
    from unnest(array['a', 'b', 'c', 'd']) b;

-- The door's answer, or {error: SQLSTATE}.
create function pg_temp.door(business text, person uuid, name text, phone text, percent integer default null)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select identity.outside_tech_to_send($1, $2, $3, $4, $5::smallint)'
    into answer using pg_temp.id(business), person, name, phone, percent;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.save(business text, name text, phone text, percent integer default null)
returns uuid language sql as $$
  select coalesce((pg_temp.door(business, null, name, phone, percent) ->> 'tech_id')::uuid, pg_temp.id(name))
$$;
-- Rosa has work of every kind. Nell has nothing. Ira's phone goes to a member. Pam is removed.
-- Val is only read. Bea is b's, Cal is c's, Dee is d's.
create temp table saved as
  select pg_temp.save('a', 'Rosa', '+15556539001', 45) as rosa, pg_temp.save('a', 'Nell', '+15556539002') as nell,
         pg_temp.save('a', 'Ira', '+15556539003', 30) as ira, pg_temp.save('a', 'Pam', '+15556539004', 25) as pam,
         pg_temp.save('a', 'Val', '+15556539005', 50) as val, pg_temp.save('b', 'Bea', '+15556539001', 20) as bea,
         pg_temp.save('c', 'Cal', '+15556539006') as cal, pg_temp.save('d', 'Dee', '+15556539007') as dee;

-- Jobs, written straight in their state, as B654 is not there to accept one.
set local session_replication_role = replica;
create function pg_temp.job(b text, tag text, tech uuid, status text default 'done') returns void
language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, status_changed_at, tech_id, closed_at, closed_by, amount_cents,
                         payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents,
                         number, duration_minutes)
  select pg_temp.id(tag), pg_temp.id(b), pg_temp.id(b || 'cust'), pg_temp.id(b || 'type'), '7 Cedar Ct', m.user_id,
         now() - interval '1 minute', now(), status, now(), tech, case when status = 'done' then now() end,
         case when status = 'done' then m.user_id end, d.amount, d.method, d.paid_to, d.percent, d.share, d.share,
         (select count(*) + 1001 from jobs.jobs), 30
    from (select user_id from identity.memberships
           where business_id = pg_temp.id(b) and role_id = pg_temp.id(b || 'owner')) m,
         (select 10000 amount, 'card' method, 'business' paid_to, 50 percent, 5000 share where status = 'done'
          union all select null, null, null, null, null where status <> 'done') d
$$;
create function pg_temp.entry(b text, job text, tech uuid, cents bigint, settled boolean default false)
returns void language plpgsql as $$
begin
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
  values (pg_temp.id('e' || job), pg_temp.id(b), tech, pg_temp.id(job), 'job', cents);
  if settled then
    insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count)
    values (pg_temp.id('s' || job), pg_temp.id(b), tech, cents, 1);
    insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    values (pg_temp.id(b), pg_temp.id('s' || job), pg_temp.id('e' || job));
  end if;
end
$$;
select pg_temp.job('a', 'done', rosa), pg_temp.job('a', 'settled', rosa), pg_temp.job('a', 'held', rosa, 'accepted'),
       pg_temp.job('a', 'open', null, 'new'), pg_temp.job('a', 'anns', pg_temp.id('ann'), 'accepted'),
       pg_temp.job('b', 'beas', bea), pg_temp.job('c', 'cals', cal), pg_temp.job('d', 'dees', dee, 'arrived'),
       pg_temp.job('a', 'pams', pam),
       pg_temp.entry('a', 'done', rosa, 5000), pg_temp.entry('a', 'settled', rosa, 1000, true),
       pg_temp.entry('c', 'cals', cal, 700)
  from saved;
-- One job of each change for Ann and for Rosa.
select pg_temp.job('a', change || who, tech, case change when 'correct' then 'done' else 'accepted' end)
  from saved, lateral (values ('ann', pg_temp.id('ann')), ('rosa', rosa)) t(who, tech),
       unnest(array['take', 'cancel', 'edit', 'correct']) change;
insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  select pg_temp.id('a'), tech, pg_temp.id('correct' || who), 'job', 5000
    from saved, lateral (values ('ann', pg_temp.id('ann')), ('rosa', rosa)) t(who, tech);
insert into ledger.fix_requests (business_id, job_id, tech_id, reason)
  select pg_temp.id('a'), pg_temp.id('correct' || who), tech, 'wrong_price'
    from saved, lateral (values ('ann', pg_temp.id('ann')), ('rosa', rosa)) t(who, tech);
set local session_replication_role = origin;
-- The triggers were off for these jobs.
select analytics.rebuild_monthly_stats(pg_temp.id('a'));
grant usage on schema extensions to jovi_api;

-- One statement as the API for one caller (null: no one). A failure answers {error: SQLSTATE}.
create function pg_temp.call(person uuid, statement text, as_role text default 'jovi_api') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', case when person is null then '' else
                     json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', as_role);
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.as_olive(statement text) returns jsonb language sql as
  $$ select pg_temp.call(pg_temp.id('olive'), statement) $$;
-- How an answer names one person: every name next to their id. "(none)" for a missing name.
create function pg_temp.names_in(answer jsonb, person uuid) returns text language sql as $$
  select coalesce(string_agg(distinct coalesce(o ->> 'tech_name', o ->> 'name', '(none)'), ', '), 'not there ' || (answer ->> 'error'), 'not there')
    from jsonb_path_query(answer, 'strict $.** ? (@.tech_id == $who || @.id == $who || @.user_id == $who)',
                          jsonb_build_object('who', person)) o
   where o ? 'tech_name' or o ? 'name'
$$;
-- What is saved about one outside tech. Text, so a missing table fails only its own line.
create function pg_temp.row_of(person uuid) returns text language plpgsql as $$
declare
  answer text;
begin
  execute 'select concat_ws('' '', coalesce(name, ''-''), coalesce(phone, ''-''), coalesce(tech_percent::text, ''-''),
                            case when deleted_at is null then ''live'' else ''removed'' end)
             from identity.outside_techs where user_id = $1'
    into answer using person;
  return coalesce(answer, 'no row');
exception when undefined_table then
  return 'no table';
end
$$;
create function pg_temp.rows_in(business text) returns integer language plpgsql as $$
declare
  answer integer;
begin
  execute 'select count(*)::int from identity.outside_techs where business_id = $1' into answer using pg_temp.id(business);
  return answer;
exception when undefined_table then
  return -1;
end
$$;

-- A person with no login in the rest of the app

select results_eq(
  $$select r.place, pg_temp.names_in(pg_temp.as_olive(format(r.statement, pg_temp.id('a'), pg_temp.id('held'), pg_temp.id('ssettled'))), rosa)
      from saved, (values
        (1, 'board', 'select jobs.board(%1$L)'),
        (2, 'calendar', 'select jobs.calendar(%1$L, (now() at time zone ''America/New_York'')::date, 1)'),
        (3, 'Jobs', 'select jobs.jobs_table(%1$L, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, false, now(), null, null, null, null, 50)'),
        (4, 'search', 'select jobs.search_jobs(%1$L, null, null, null, null, null, null, null, null, null, null, null, null, 50)'),
        (5, 'job page', 'select jobs.job_detail(%1$L, %2$L)'),
        (6, 'who holds it', 'select jobs.free_techs(%1$L, %2$L)'),
        (7, 'Money', 'select ledger.balances(%1$L)'),
        (8, 'Jobs to settle', 'select ledger.jobs_to_settle(%1$L, 50)'),
        (9, 'settle-ups', 'select analytics.settle_ups(%1$L, null, null, null, 50)'),
        (10, 'one settle-up', 'select analytics.settle_up(%1$L, %3$L)'),
        (11, 'Insights', 'select analytics.owner_insights(%1$L, null, null)'),
        (12, 'tech pay', 'select analytics.tech_pay_of(%1$L, to_char(now() at time zone ''America/New_York'', ''YYYY-MM''))')) r(n, place, statement)
     order by r.n$$,
  $$values ('board', 'Rosa'), ('calendar', 'Rosa'), ('Jobs', 'Rosa'), ('search', 'Rosa'), ('job page', 'Rosa'),
           ('who holds it', 'Rosa'), ('Money', 'Rosa'), ('Jobs to settle', 'Rosa'), ('settle-ups', 'Rosa'),
           ('one settle-up', 'Rosa'), ('Insights', 'Rosa'), ('tech pay', 'Rosa')$$,
  'Given an outside tech with a job, when the board, calendar, Jobs, job page, Money, Jobs to settle, settle-ups and Insights are read, then their name shows as any tech''s'
);

select results_eq(
  $$select pg_temp.as_olive(format('select jobs.job_money(%L, %L)', pg_temp.id('a'), pg_temp.id('done'))) #>> '{money,tech_name}',
           pg_temp.as_olive(format('select jobs.job_percent_peek(%L, %L)', pg_temp.id('a'), pg_temp.id('held'))) ->> 'tech_name',
           pg_temp.as_olive(format('select analytics.settlement_export(%L, %L)', pg_temp.id('a'), pg_temp.id('ssettled'))) ->> 'tech_name'$$,
  $$values ('Rosa', 'Rosa', 'Rosa')$$,
  'Given an outside tech with a job, when the job''s money, its share and the settle-up file are read, then their name shows as any tech''s'
);

select results_eq(
  $$select identity.member_name(pg_temp.id('a'), rosa),
           (select coalesce(string_agg(place, ', '), 'none') from (values
             ('team', pg_temp.as_olive(format('select identity.team_members(%L)', pg_temp.id('a')))),
             ('past members', pg_temp.as_olive(format('select identity.past_members(%L)', pg_temp.id('a')))),
             ('free techs', pg_temp.as_olive(format('select jobs.free_techs(%L, %L)', pg_temp.id('a'), pg_temp.id('open')))),
             ('free at a time', pg_temp.as_olive(format('select dispatch.techs_free_at(%L, now(), 30)', pg_temp.id('a')))),
             ('techs of Today', jsonb_path_query_array(jobs.today_at(pg_temp.id('a'), now()), '$.techs[*].id')),
             ('who can take a job', to_jsonb(identity.accepter_ids(pg_temp.id('a')))),
             ('owners', to_jsonb(identity.owner_ids(pg_temp.id('a')))),
             ('who is notified', (select jsonb_agg(identity.permission_holder_ids(pg_temp.id('a'), key)) from identity.permissions))
           ) reads(place, answer) where answer ? 'error' or answer::text like '%' || rosa || '%')
      from saved$$,
  $$values ('Rosa', 'none')$$,
  'Given an outside tech, when team, past members, free techs, who can take a job and who is notified are read, then they are in none'
);

select results_eq(
  $$select r.act, coalesce(a.answer ->> 'outcome', a.answer ->> 'error'), pg_temp.row_of(rosa)
      from saved, (values
        (1, 'assign', 'select dispatch.assign_job(%1$L, %3$L, %2$L)'),
        (2, 'send offers', 'select dispatch.send_offers(%1$L, %3$L, array[%2$L]::uuid[], null)'),
        (3, 'take back to', 'select dispatch.take_back_job(%1$L, %4$L, %2$L)'),
        (4, 'member percent', 'select identity.set_member_percent(%1$L, %2$L, 60::smallint, false)'),
        (5, 'notes', 'select identity.set_member_notes(%1$L, %2$L, ''Has the van keys'')'),
        (6, 'days off', 'select identity.add_time_off(%1$L, %1$L, %2$L, current_date, current_date)'),
        (7, 'turn off', 'select identity.disable_member(%1$L, %2$L)'),
        (8, 'turn on', 'select identity.enable_member(%1$L, %2$L)'),
        (9, 'erase member', 'select identity.erase_member(%1$L, %2$L)')) r(n, act, statement),
      lateral (select pg_temp.as_olive(format(r.statement, pg_temp.id('a'), rosa, pg_temp.id('open'), pg_temp.id('anns')))) a(answer)
     order by r.n$$,
  $$select act, outcome, 'Rosa +15556539001 45 live'
      from (values (1, 'assign', 'bad_tech'), (2, 'send offers', 'bad_techs'), (3, 'take back to', 'bad_tech'),
                   (4, 'member percent', 'not_found'), (5, 'notes', 'not_found'), (6, 'days off', 'not_found'),
                   (7, 'turn off', 'not_found'), (8, 'turn on', 'not_found'), (9, 'erase member', 'not_found')) x(n, act, outcome)
     order by n$$,
  'Given an outside tech''s id, when it is picked for assign, send offers, take back to, member percent, notes, days off, turn off or erase member, then it is refused as someone not on the team'
);

-- The same four changes on a job of Ann (a member) and of Rosa.
create temp table changes as
  select n, change, who, tech, pg_temp.as_olive(format(statement, pg_temp.id('a'), pg_temp.id(change || who))) as answer
    from saved, (values
           (1, 'take', 'select dispatch.take_back_job(%L, %L)'),
           (2, 'cancel', 'select jobs.cancel_job(%L, %L, ''Customer changed their mind'')'),
           (3, 'edit', 'select jobs.edit_job(%L, %L, ''{"notes": "Gate is open"}'')'),
           (4, 'correct', 'select jobs.correct_amount(%L, %L, ''{"amount_cents": 8000, "tech_share_cents": 4000, "business_share_cents": 4000, "balance_change_cents": 4000, "reason": "Typo"}'')')) c(n, change, statement),
         lateral (values ('ann', pg_temp.id('ann')), ('rosa', rosa)) t(who, tech);

select results_eq(
  $$select c.who, c.change, c.answer ->> 'outcome', c.answer ->> 'tech_notified',
           (select count(*)::int from messaging.notifications n where n.user_id = c.tech and n.job_id = pg_temp.id(c.change || c.who)),
           (select count(*)::int from platform.outbox o
             where o.payload ->> 'userId' = c.tech::text and o.payload ->> 'jobId' = pg_temp.id(c.change || c.who)::text)
      from changes c order by c.who, c.n$$,
  $$values ('ann', 'take', 'taken_back', 'true', 1, 1), ('ann', 'cancel', 'canceled', 'true', 1, 1),
           ('ann', 'edit', 'edited', 'true', 1, 1), ('ann', 'correct', 'corrected', null, 1, 1),
           ('rosa', 'take', 'taken_back', 'false', 0, 0), ('rosa', 'cancel', 'canceled', 'false', 0, 0),
           ('rosa', 'edit', 'edited', 'false', 0, 0), ('rosa', 'correct', 'corrected', null, 0, 0)$$,
  'Given a job change that tells its tech (take back, cancel, edit, correct), when the tech is an outside tech, then no notice, outbox or push row is made for them and `tech_notified` is false'
);

select results_eq(
  $$select a.mine ->> 'outcome', a.mine #>> '{tech,name}', a.mine #>> '{tech,tech_percent}',
           (a.mine #>> '{days,0,jobs_done}')::int, a.mine #>> '{days,0,tech_pay_cents}', a.theirs ->> 'outcome'
      from saved, lateral (select
        pg_temp.as_olive(format('select analytics.owner_insights(%L, null, %L)', pg_temp.id('a'), rosa)),
        pg_temp.as_olive(format('select analytics.owner_insights(%L, null, %L)', pg_temp.id('a'), bea))) a(mine, theirs)$$,
  -- Three done jobs: two of 5000 and the corrected one of 4000.
  $$values ('ok', 'Rosa', '45', 3, '14000', 'not_found')$$,
  'Given one tech in Insights, when it is an outside tech, then their numbers show; the id of another business''s is `not_found`'
);

select results_eq(
  $$select pg_temp.call(pg_temp.id('cody'), 'select identity.delete_my_account(true)') ->> 'outcome',
           pg_temp.names_in(pg_temp.call(pg_temp.id('cody'), 'select identity.my_account_deletion()'), cal),
           pg_temp.call(pg_temp.id('dora'), 'select identity.delete_my_account(true)') ->> 'outcome',
           identity.member_name(pg_temp.id('d'), dee),
           (select count(*)::int from identity.businesses where id in (pg_temp.id('c'), pg_temp.id('d')) and deleted_at is null)
      from saved$$,
  $$values ('open_balance', 'Cal', 'started_job', 'Dee', 2)$$,
  'Given a business of a sole owner closes, when an outside tech has a balance or a started job, then it is refused as with a member'
);

select results_eq(
  $$select identity.member_name(pg_temp.id('a'), val), identity.custom_access_token_hook(
             jsonb_build_object('user_id', val, 'claims', jsonb_build_object('sub', val))) #> '{claims,businesses}',
           (select count(*)::int from identity.permissions p where platform.person_can(val, pg_temp.id('a'), p.key)),
           (select count(*)::int from auth.users where id = val),
           identity.user_id_by_phone('+15556539005'),
           -- An email login or a session needs a login of Supabase.
           pg_temp.call(null, format('insert into identity.user_logins (user_id, email, password_hash) values (%L, ''val-b652@example.com'', ''$argon2id$v=19$m=19456,t=2,p=1$val'')', val), 'postgres') ->> 'error',
           pg_temp.call(null, format('insert into auth.sessions (id, user_id) values (%1$L, %1$L)', val), 'postgres') ->> 'error'
      from saved$$,
  $$values ('Val', '{}'::jsonb, 0, 0, null::uuid, '23503', '23503')$$,
  'Given an outside tech, when anything reads their permissions, then they have none and can''t log in'
);

-- The door for B653

create temp table made as
  select pg_temp.door('a', null, 'Newt', '+15556539010', 35) as first,
         pg_temp.rows_in('a') as rows_before;
create temp table repeated as select pg_temp.door('a', null, 'Newt', '+15556539010') as second, pg_temp.rows_in('a') as rows_after;

select results_eq(
  $$select first - 'tech_id', second = first, rows_after = rows_before, pg_temp.row_of((first ->> 'tech_id')::uuid),
           (select to_jsonb(u) ->> 'has_login' from identity.users u where u.id = (first ->> 'tech_id')::uuid),
           (select num_nonnulls(u.name, u.phone, u.username) from identity.users u where u.id = (first ->> 'tech_id')::uuid),
           (select count(*)::int from auth.users where id = (first ->> 'tech_id')::uuid),
           (select count(*)::int from identity.memberships where user_id = (first ->> 'tech_id')::uuid)
      from made, repeated$$,
  $$values ('{"outcome": "ok", "name": "Newt", "phone": "+15556539010"}'::jsonb, true, true, 'Newt +15556539010 35 live', 'false', 0, 0, 0)$$,
  'Given a new name and phone, when the door is called, then the person is saved once, with no login and no membership'
);

select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'tech_id')::uuid = val, a.answer ->> 'name', pg_temp.row_of(val), pg_temp.rows_in('a') = rows_after
      from saved, repeated, lateral (select pg_temp.door('a', null, 'Valentina', '+15556539005', 55)) a(answer)$$,
  $$values ('ok', true, 'Val', 'Val +15556539005 55 live', true)$$,
  'Given a phone this business saved, when the door is called with another name, then it answers the saved person and keeps the saved name'
);

update identity.users set phone = '+15556539003' where id = pg_temp.id('mia');
select results_eq(
  $$select pg_temp.door('a', null, 'Annie', '+15556530002', 60), pg_temp.door('a', ira, null, null, 60),
           pg_temp.door('a', null, 'Ira', '+15556539003', 60), pg_temp.row_of(ira), pg_temp.rows_in('a') = rows_after
      from saved, repeated$$,
  $$values ('{"outcome": "already_member"}'::jsonb, '{"outcome": "already_member"}'::jsonb,
            '{"outcome": "already_member"}'::jsonb, 'Ira +15556539003 30 live', true)$$,
  'Given the phone of an active member, when the door is called by phone or by id, then `already_member` and nothing is saved'
);

select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'tech_id')::uuid = nell, a.answer ->> 'name', a.answer ->> 'phone',
           pg_temp.door('a', bea, null, null) ->> 'outcome', pg_temp.door('a', pg_temp.id('nobody'), null, null) ->> 'outcome',
           pg_temp.door('a', nell, 'Nell', '+15556539002') ->> 'error', pg_temp.door('a', null, null, null) ->> 'error'
      from saved, lateral (select pg_temp.door('a', nell, null, null)) a(answer)$$,
  $$values ('ok', true, 'Nell', '+15556539002', 'not_found', 'not_found', '22023', '22023')$$,
  'Given a saved person''s id, when the door is called, then it answers them; another business''s id or an unknown one is `not_found`, and both or neither is refused'
);

select results_eq(
  $$select f.name, pg_temp.call(pg_temp.id('olive'), f.statement, 'jovi_api') ->> 'error',
           pg_temp.call(pg_temp.id('olive'), f.statement, 'authenticated') ->> 'error',
           (select count(*)::int from pg_proc p, unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
             where p.pronamespace = 'identity'::regnamespace and p.proname = f.name and has_function_privilege(r, p.oid, 'EXECUTE'))
      from (values
        ('erase_outside_tech_data', format('select identity.erase_outside_tech_data(%L, %L, now())', pg_temp.id('a'), pg_temp.id('x'))),
        ('has_login', format('select identity.has_login(%L)', pg_temp.id('x'))),
        ('outside_tech_answer', 'select identity.outside_tech_answer(null)'),
        ('outside_tech_to_send', format('select identity.outside_tech_to_send(%L, null, ''Eve'', ''+15556539099'', null)', pg_temp.id('a')))) f(name, statement)
     order by f.name$$,
  $$values ('erase_outside_tech_data', '42501', '42501', 0), ('has_login', '42501', '42501', 0),
           ('outside_tech_answer', '42501', '42501', 0), ('outside_tech_to_send', '42501', '42501', 0)$$,
  'Given `jovi_api` or `authenticated`, when they call the door or a core, then 42501'
);

-- List, edit, remove: who may, read live

create function pg_temp.list(person uuid, business text) returns jsonb language sql as
  $$ select pg_temp.call(person, format('select identity.list_outside_techs(%L, null, 50)', pg_temp.id(business))) $$;
create function pg_temp.edit(person uuid, business text, tech uuid, name text, phone text, percent integer) returns jsonb language sql as
  $$ select pg_temp.call(person, format('select identity.edit_outside_tech(%L, %L, %L, %L, %L::smallint)', pg_temp.id(business), tech, name, phone, percent)) $$;
create function pg_temp.remove(person uuid, business text, tech uuid) returns jsonb language sql as
  $$ select pg_temp.call(person, format('select identity.remove_outside_tech(%L, %L)', pg_temp.id(business), tech)) $$;

select results_eq(
  $$select who, pg_temp.list(caller, 'a') ->> 'error', pg_temp.edit(caller, 'a', rosa, 'Eve', null, null) ->> 'error',
           pg_temp.remove(caller, 'a', nell) ->> 'error', pg_temp.row_of(rosa), pg_temp.row_of(nell)
      from saved, (values (1, 'a tech', pg_temp.id('ann')), (2, 'only job.assign', pg_temp.id('gus')),
                          (3, 'owner of b', pg_temp.id('bob')), (4, 'no caller', null)) x(n, who, caller)
     order by n$$,
  $$select who, '42501', '42501', '42501', 'Rosa +15556539001 45 live', 'Nell +15556539002 - live'
      from (values (1, 'a tech'), (2, 'only job.assign'), (3, 'owner of b'), (4, 'no caller')) x(n, who) order by n$$,
  'Given a caller without the right in the business, when they list, edit or remove, then 42501 and nothing is saved'
);

select results_eq(
  $$select pg_temp.list(pg_temp.id('mia'), 'a') ->> 'error', pg_temp.remove(pg_temp.id('mia'), 'a', nell) ->> 'error',
           pg_temp.edit(pg_temp.id('mia'), 'a', nell, null, null, 20) ? 'error', pg_temp.row_of(nell)
      from saved$$,
  $$values ('42501', '42501', false, 'Nell +15556539002 20 live')$$,
  'Given `team.manage` without `job.assign` or `team.erase`, when they list or remove, then 42501; an edit is saved'
);

select results_eq(
  $$select pg_temp.edit(pg_temp.id('olive'), 'a', bea, 'Eve', null, null) ->> 'outcome', pg_temp.remove(pg_temp.id('olive'), 'a', bea) ->> 'outcome',
           pg_temp.remove(pg_temp.id('olive'), 'a', pg_temp.id('ann')) ->> 'outcome', pg_temp.row_of(bea),
           (select array_agg(distinct t #>> '{}') from jsonb_path_query(pg_temp.list(pg_temp.id('bob'), 'b'), 'strict $.**.tech_id') t) = array[bea::text]
      from saved$$,
  $$values ('not_found', 'not_found', 'not_found', 'Bea +15556539001 20 live', true)$$,
  'Given an outside tech of business b or a member, when business a edits or removes them by id, then `not_found`; each business lists only its own, also with the same phone'
);

select results_eq(
  $$select pg_temp.edit(pg_temp.id('olive'), 'a', nell, null, '+15556530002', 90) ->> 'outcome', pg_temp.row_of(nell),
           pg_temp.edit(pg_temp.id('olive'), 'a', nell, 'Nelly', null, null) ? 'error', pg_temp.row_of(nell)
      from saved$$,
  $$values ('already_member', 'Nell +15556539002 20 live', false, 'Nelly +15556539002 20 live')$$,
  'Given a name, phone or share, when it is edited, then only the fields sent change; the phone of an active member saves nothing'
);

select results_eq(
  $$select pg_temp.remove(pg_temp.id('olive'), 'a', rosa) ->> 'outcome', pg_temp.row_of(rosa),
           (select count(*)::int from identity.erased_members where user_id = rosa)
      from saved$$,
  $$values ('has_open_job', 'Rosa +15556539001 45 live', 0)$$,
  'Given an accepted job and a balance that is not zero, when the person is removed, then `has_open_job` comes first and nothing changes'
);

-- Pam has a done job, a waiting offer, and an invite to the app with the same phone.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  select pg_temp.id('a'), pg_temp.id('open'), pam, pg_temp.id('olive') from saved
   where exists (select 1 from identity.users u where u.id = pam);
insert into identity.invites (id, business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  (pg_temp.id('invite'), pg_temp.id('a'), '+15556539004', 'Pam', 40, sha256('b652-pam'), now() + interval '7 days', pg_temp.id('olive'));
create temp table audit_before as select id from audit.log;
create temp table removed as select pg_temp.remove(pg_temp.id('olive'), 'a', pam) as answer from saved;
create temp table removed_audit as select l.* from audit.log l where l.id not in (select id from audit_before);

select results_eq(
  $$select r.answer ? 'error', pg_temp.row_of(pam), (select u.deleted_at is not null from identity.users u where u.id = pam),
           (select j.tech_id = pam and j.status = 'done' from jobs.jobs j where j.id = pg_temp.id('pams')),
           identity.member_name(pg_temp.id('a'), pam), identity.member_phone(pg_temp.id('a'), pam),
           (select o.answer from dispatch.job_offers o where o.tech_id = pam),
           (select i.deleted_at is null and i.phone is not null from identity.invites i where i.id = pg_temp.id('invite'))
      from saved, removed r$$,
  $$values (false, '- - 25 removed', true, true, null::text, null::text, 'taken', true)$$,
  'Given no open job and a zero balance, when the person is removed, then name and phone are gone, their jobs stay with no name, a waiting offer is closed and an invite to the app stays'
);

select results_eq(
  $$select (select array_agg(to_jsonb(m) ->> 'login_wiped') from identity.erased_members m where m.user_id = pam and m.business_id = pg_temp.id('a')),
           (select count(*)::int from removed_audit l where l.action = 'team.erase' and l.actor_user_id = pg_temp.id('olive')),
           (select count(*)::int from audit.log l where l.table_name = 'identity.outside_techs' and l.action like '%insert%') > 0,
           (select count(*)::int from audit.log l where l::text ~ 'Pam|6539004|Rosa')
      from saved$$,
  $$values (array['true'], 1, true, 0)$$,
  'Given a person is removed, when the lists are read, then they are among the erased members for the replay, with one `team.erase` audit row, and no audit row holds a name or phone'
);

create temp table audit_then as select count(*) as n from audit.log;
select results_eq(
  $$select a.again = r.answer, (select count(*) from audit.log) = t.n, (select count(*)::int from identity.erased_members where user_id = pam),
           pg_temp.edit(pg_temp.id('olive'), 'a', pam, 'Pam', null, null) ->> 'outcome', pg_temp.door('a', pam, null, null) ->> 'outcome', pg_temp.row_of(pam)
      from saved, removed r, audit_then t, lateral (select pg_temp.remove(pg_temp.id('olive'), 'a', pam)) a(again)$$,
  $$values (true, true, 1, 'not_found', 'not_found', '- - 25 removed')$$,
  'Given a removed person, when they are removed again, then nothing is written; when they are edited or sent a job by id, then `not_found`'
);

select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'tech_id')::uuid <> pam, a.answer ->> 'name', pg_temp.row_of((a.answer ->> 'tech_id')::uuid), pg_temp.row_of(pam)
      from saved, lateral (select pg_temp.door('a', null, 'Pamela', '+15556539004')) a(answer)$$,
  $$values ('ok', true, 'Pamela', 'Pamela +15556539004 - live', '- - 25 removed')$$,
  'Given a removed person''s old phone, when the door is called, then it is a new person'
);

create function pg_temp.fails(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'worked';
exception when others then
  return sqlstate;
end
$$;
select results_eq(
  $$select w.what, pg_temp.fails(format('update identity.outside_techs set %s where user_id = %L', w.change, val))
      from saved, (values (1, 'share over 100', 'tech_percent = 101'), (2, 'no name', 'name = null'), (3, 'no phone', 'phone = null'),
                          (4, 'phone not E.164', 'phone = ''5556539005'''), (5, 'removed with a name', 'deleted_at = now()'),
                          (6, 'phone of another', 'phone = ''+15556539001''')) w(n, what, change) order by w.n$$,
  $$values ('share over 100', '23514'), ('no name', '23514'), ('no phone', '23514'), ('phone not E.164', '23514'),
           ('removed with a name', '23514'), ('phone of another', '23505')$$,
  'Given the table, when a row would break its rules, then the database refuses: name and phone are there while live and gone after, one live person per phone'
);

select * from finish();
rollback;
