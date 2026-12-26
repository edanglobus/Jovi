-- B714: outside techs of a business closed for 30 days are erased by a timer.
-- Spec: agent-os/specs/2026-12-26-1130-outside-techs-erased. The key of memberships is in
-- people_without_a_login.sql, the replay after a restore in outside_techs_re_erase.sql.
-- The timer reads every business, so each line is a story that rolls itself back. Until the timer
-- exists its answer is 42883, so each line fails by itself.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b714 closed ' || name)::uuid $$;

-- Key Pro (a): Olive (owner), Ann (tech). Best Locks (b), open: Bob (owner). Old Town (c): no member.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555714' || n, now()
    from (values ('olive', '0001'), ('ann', '0002'), ('bob', '0003'), ('own otis', '9001')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555714' || n, name
    from (values ('olive', '0001', 'Olive'), ('ann', '0002', 'Ann'), ('bob', '0003', 'Bob'),
                 ('own otis', '9001', 'Otis Own')) x(p, n, name);
insert into identity.user_logins (user_id, email, password_hash)
  select pg_temp.id(p), p || '-b714@example.com', '$argon2id$v=19$m=19456,t=2,p=1$' || p from unnest(array['olive', 'ann']) p;
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', 'America/New_York', 40), (pg_temp.id('b'), 'Best Locks', 'America/New_York', 40),
  (pg_temp.id('c'), 'Old Town', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || r), pg_temp.id(b), r, r from unnest(array['a', 'b']) b, unnest(array['owner', 'technician']) r;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, unnest(array['a', 'b']) b;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('a'), pg_temp.id('olive'), pg_temp.id('aowner')), (pg_temp.id('a'), pg_temp.id('ann'), pg_temp.id('atechnician')),
  (pg_temp.id('b'), pg_temp.id('bob'), pg_temp.id('bowner'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'b']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551714001', 'Grace', '7 Cedar Ct', 1 from unnest(array['a', 'b']) b;
grant usage on schema extensions to jovi_api;

create function pg_temp.save(business text, name text, phone text) returns uuid language sql as $$
  select (identity.outside_tech_to_send(pg_temp.id(business), null, name, phone, 45::smallint) ->> 'tech_id')::uuid
$$;
create temp table saved as
  select pg_temp.save('a', 'Otis', '+15557149001') as otis, pg_temp.save('b', 'Nell', '+15557149002') as nell;
create function pg_temp.otis() returns uuid language sql stable as $$ select otis from saved $$;

-- One statement for one caller. A failure answers {error: SQLSTATE}.
create function pg_temp.call(person uuid, statement text, as_role text default 'jovi_api') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', as_role);
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- What a story can do

create function pg_temp.close(business text, ago interval) returns void language sql as
  $$ select identity.close_business(pg_temp.id(business), null, now() - ago) $$;
create function pg_temp.open_again(business text) returns void language sql as
  $$ update identity.businesses set deleted_at = null where id = pg_temp.id(business) $$;

create temp table runs (n integer generated always as identity, answer text);
create function pg_temp.timer(room integer default 500) returns void language plpgsql as $$
declare
  answer text;
begin
  begin
    execute 'select identity.erase_closed_outside_techs($1)' into answer using room;
  exception when others then
    answer := sqlstate;
  end;
  insert into runs (answer) values (answer);
end
$$;
-- What each run answered: how many, or the SQLSTATE.
create function pg_temp.answers() returns text language sql as
  $$ select string_agg(answer, ', ' order by n) from runs $$;

-- Every row of every table, to see what a run wrote. xmin also shows a write of the same values.
create function pg_temp.all_rows() returns table (tab text, line text) language plpgsql as $$
declare
  one regclass;
begin
  for one in
    select c.oid::regclass from pg_class c
     where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('auth', 'identity', 'jobs', 'dispatch', 'ledger',
       'customers', 'messaging', 'platform', 'audit', 'analytics', 'files', 'documents', 'billing', 'support', 'connections')
  loop
    return query execute format('select %L, t.xmin || '' '' || to_jsonb(t)::text from %s t', one::text, one);
  end loop;
end
$$;
create temp table kept (tab text, line text);
create function pg_temp.keep() returns void language sql as $$
  delete from kept;
  insert into kept select * from pg_temp.all_rows();
$$;
create temp table changes (side text, tab text, line text);
-- Since keep(): 'before' rows that are gone or were written, 'after' rows that are new.
create function pg_temp.compare() returns void language sql as $$
  delete from changes;
  with now_rows as materialized (select * from pg_temp.all_rows())
  insert into changes
    select 'before', x.* from (select * from kept except select * from now_rows) x
    union all select 'after', y.* from (select * from now_rows except select * from kept) y;
$$;
create function pg_temp.written() returns integer language sql as $$ select count(*)::int from changes $$;
create function pg_temp.written_about(who uuid) returns integer language sql as
  $$ select count(*)::int from changes where line like '%' || who || '%' $$;

create function pg_temp.person(who uuid) returns text language sql as $$
  select concat_ws(' ', coalesce(name, '-'), coalesce(phone, '-'), case when deleted_at is null then 'live' else 'erased' end)
    from identity.outside_techs where user_id = who
$$;

create function pg_temp.job(business text, tag text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent)
  select pg_temp.id(tag), pg_temp.id(business), pg_temp.id(business || 'cust'), pg_temp.id(business || 'type'), '7 Cedar Ct',
         pg_temp.id(case business when 'a' then 'olive' else 'bob' end), true
$$;
create function pg_temp.send(business text, tag text, name text, phone text) returns void language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.job(business, tag);
  answer := pg_temp.call(pg_temp.id(case business when 'a' then 'olive' else 'bob' end), format(
    'select dispatch.send_link(%L, %L, null, %L, %L, 45::smallint, sha256(%L))',
    pg_temp.id(business), pg_temp.id(tag), name, phone, tag));
  if answer ->> 'outcome' is distinct from 'made' then
    raise exception 'the link was not made: %', answer;
  end if;
end
$$;
-- A waiting link (asked) and a job accepted by link and not started (held).
create function pg_temp.waiting_and_held() returns void language plpgsql as $$
begin
  perform pg_temp.send('a', 'asked', 'Otis', '+15557149001');
  perform pg_temp.send('a', 'held', 'Otis', '+15557149001');
  update dispatch.job_offers set answer = 'accepted', answered_at = now() where job_id = pg_temp.id('held');
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.otis() where id = pg_temp.id('held');
end
$$;
-- Two closed jobs of one person: an open ledger line, and one in a settle-up.
create function pg_temp.closed_jobs(business text, person uuid) returns void language plpgsql as $$
declare
  tag text;
  boss uuid := pg_temp.id(case business when 'a' then 'olive' else 'bob' end);
begin
  perform pg_temp.job(business, business || ' done'), pg_temp.job(business, business || ' settled');
  -- Straight to done: the triggers allow only one step at a time.
  set local session_replication_role = replica;
  foreach tag in array array[business || ' done', business || ' settled'] loop
    update jobs.jobs set status = 'done', tech_id = person, closed_at = now(), closed_by = boss, amount_cents = 10000,
           payment_method = 'card', paid_to = 'business', tech_percent = 50, tech_share_cents = 5000, business_share_cents = 5000
     where id = pg_temp.id(tag);
    insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
      values (pg_temp.id('entry ' || tag), pg_temp.id(business), person, pg_temp.id(tag), 'job', 5000);
  end loop;
  insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count)
    values (pg_temp.id('settle-up ' || business), pg_temp.id(business), person, 5000, 1);
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    values (pg_temp.id(business), pg_temp.id('settle-up ' || business), pg_temp.id('entry ' || business || ' settled'));
  set local session_replication_role = origin;
end
$$;

-- Runs the steps, asks the question (one row) and rolls everything back.
create function pg_temp.story(steps text[], question text) returns jsonb language plpgsql as $$
declare
  step text;
  answer jsonb;
begin
  foreach step in array steps loop
    execute 'select ' || step;
  end loop;
  execute format('select to_jsonb(q) from (%s) q', question) into answer;
  raise exception using errcode = 'P0714', message = coalesce(answer::text, 'null');
exception
  when sqlstate 'P0714' then return sqlerrm::jsonb;
  when others then return jsonb_build_object('failed', sqlstate || ' ' || sqlerrm);
end
$$;

-- The timer

select is(
  pg_temp.story(array[$$pg_temp.close('a', '0 days')$$, 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    'select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.written() as written'),
  '{"runs": "0", "otis": "Otis +15557149001 live", "written": 0}',
  'Given Key Pro closed today, when the timer runs, then Otis keeps his name and phone and nothing is written'
);

select results_eq(
  $$select ago, pg_temp.story(array[format('pg_temp.close(''a'', %L)', ago), 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
             'select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.written() = 0 as same')
      from unnest(array['29 days', '30 days -1 seconds', '30 days']) with ordinality x(ago, n) order by n$$,
  $$values ('29 days', '{"runs": "0", "otis": "Otis +15557149001 live", "same": true}'::jsonb),
           ('30 days -1 seconds', '{"runs": "0", "otis": "Otis +15557149001 live", "same": true}'::jsonb),
           ('30 days', '{"runs": "1", "otis": "- - erased", "same": false}'::jsonb)$$,
  'Given Key Pro closed 29 days ago, when the timer runs, then nothing changes; given exactly 30 days, then his name and phone are gone'
);

select is(
  pg_temp.story(array[$$pg_temp.close('a', '31 days')$$, 'pg_temp.timer()'],
    $$select pg_temp.answers() as runs,
             (select o.deleted_at = now() from identity.outside_techs o where o.user_id = pg_temp.otis()) as outside_tech,
             (select u.deleted_at = now() from identity.users u where u.id = pg_temp.otis()) as person,
             (select jsonb_agg(jsonb_build_array(m.business_id = pg_temp.id('a'), m.erased_at = now(), m.login_wiped))
                from identity.erased_members m where m.user_id = pg_temp.otis()) as listed$$),
  '{"runs": "1", "outside_tech": true, "person": true, "listed": [[true, true, true]]}',
  'Given Otis was erased by the timer, when the rows are read, then his `deleted_at` is set in `outside_techs` and `users`, and he is in `erased_members` once with `login_wiped` true'
);

select is(
  pg_temp.story(array['pg_temp.waiting_and_held()', $$pg_temp.close('a', '31 days')$$, 'pg_temp.timer()'],
    $$select pg_temp.answers() as runs,
             (select count(*) from dispatch.job_links l where l.tech_id = pg_temp.otis() and l.ended_at is null) as working_links,
             (select end_reason from dispatch.job_links l where l.job_id = pg_temp.id('asked')) as link,
             (select answer from dispatch.job_offers o where o.job_id = pg_temp.id('asked')) as offer,
             (select jsonb_object_agg(case j.id when pg_temp.id('asked') then 'asked' else 'held' end, jsonb_build_array(j.status, j.tech_id))
                from jobs.jobs j where j.id in (pg_temp.id('asked'), pg_temp.id('held'))) as jobs$$),
  '{"runs": "1", "working_links": 0, "link": "stopped", "offer": "taken", "jobs": {"asked": ["new", null], "held": ["new", null]}}',
  'Given Otis had a waiting link and an accepted job not started, when the timer erases him, then the link and the offer are closed and the job has no tech'
);

select is(
  pg_temp.story(array[$$pg_temp.closed_jobs('a', pg_temp.otis())$$, $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()',
                      'pg_temp.timer()', 'pg_temp.compare()'],
    $$select pg_temp.answers() as runs,
             (select count(*) from jobs.jobs j where j.tech_id = pg_temp.otis() and j.status = 'done') as jobs,
             (select count(*) from ledger.entries e where e.tech_id = pg_temp.otis()) as lines,
             (select count(*) from ledger.settlements s where s.tech_id = pg_temp.otis()) as settle_ups,
             (select count(*) from changes where tab ~ '^(jobs|ledger)\.') as changed,
             identity.member_name(pg_temp.id('a'), pg_temp.otis()) as name$$),
  '{"runs": "1", "jobs": 2, "lines": 2, "settle_ups": 1, "changed": 0, "name": null}',
  'Given Otis has closed jobs, ledger lines and a settle-up, when the timer erases him, then all of them are the same as before and his name reads as null'
);

select is(
  pg_temp.story(array['pg_temp.waiting_and_held()', $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer()',
                      'pg_temp.compare()'],
    $$select pg_temp.answers() as runs,
             (select jsonb_agg(jsonb_build_array(l.business_id = pg_temp.id('a'), l.table_name, l.row_id = pg_temp.otis(),
                                                 l.actor_user_id, l.before, l.after))
                from audit.log l where l.action = 'team.erase') as erase_rows,
             (select count(*) from audit.log l where l::text ~ 'Otis|15557149001') as with_name_or_phone,
             (select count(*) from changes where tab = 'audit.log' and side = 'before') as older_changed$$),
  '{"runs": "1", "erase_rows": [[true, "identity.erased_members", true, null, null, null]], "with_name_or_phone": 0, "older_changed": 0}',
  'Given the timer erased Otis, when `audit.log` is read, then it has one `team.erase` row with his id and no actor, no row holds his name or phone, and no older row changed'
);

select is(
  pg_temp.story(array[$$pg_temp.close('a', '31 days')$$, 'pg_temp.timer()', 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    'select pg_temp.answers() as runs, pg_temp.written() as written'),
  '{"runs": "1, 0", "written": 0}',
  'Given the timer ran, when it runs again, then it answers 0 and writes nothing'
);

select is(
  pg_temp.story(array[$$pg_temp.call(pg_temp.id('olive'), format('select identity.remove_outside_tech(%L, %L)', pg_temp.id('a'), pg_temp.otis()))$$,
                      $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    'select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.written() as written'),
  '{"runs": "0", "otis": "- - erased", "written": 0}',
  'Given Otis was removed by hand before the close, when the timer runs, then nothing is written for him'
);

-- identity.closed_businesses keeps the first close, 60 days ago.
select is(
  pg_temp.story(array[$$pg_temp.close('a', '60 days')$$, $$pg_temp.open_again('a')$$, $$pg_temp.close('a', '5 days')$$,
                      'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    $$select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.written() as written,
             (select closed_at = now() - interval '60 days' from identity.closed_businesses where business_id = pg_temp.id('a')) as first_close_listed$$),
  '{"runs": "0", "otis": "Otis +15557149001 live", "written": 0, "first_close_listed": true}',
  'Given Key Pro closed, was opened again and closed again 5 days ago, when the timer runs, then Otis keeps his name and phone'
);

select is(
  pg_temp.story(array[$$pg_temp.close('a', '40 days')$$, $$pg_temp.open_again('a')$$, 'pg_temp.keep()', 'pg_temp.timer()',
                      'pg_temp.compare()'],
    'select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.written() as written'),
  '{"runs": "0", "otis": "Otis +15557149001 live", "written": 0}',
  'Given Key Pro was opened again before the 30 days, when the timer runs after them, then Otis keeps his name and phone'
);

-- Two people of Old Town, closed first, then Otis: the oldest close goes first.
select is(
  pg_temp.story(array[$$pg_temp.save('c', 'Cal', '+15557149003')$$, $$pg_temp.save('c', 'Cy', '+15557149004')$$,
                      $$pg_temp.close('a', '31 days')$$, $$pg_temp.close('c', '40 days')$$, 'pg_temp.timer(2)',
                      $$set_config('b714.after_first', pg_temp.person(pg_temp.otis()), true)$$, 'pg_temp.timer(2)'],
    $$select pg_temp.answers() as runs, current_setting('b714.after_first') as otis_after_first,
             (select count(*) from identity.outside_techs where business_id in (pg_temp.id('a'), pg_temp.id('c')) and name is not null) as names_left$$),
  '{"runs": "2, 1", "otis_after_first": "Otis +15557149001 live", "names_left": 0}',
  'Given three people to erase, when the timer runs with room for two, then it answers 2, and the next run answers 1'
);

-- Old Town closed first, so Cal is the first one each night, and the only one there is room for.
create function pg_temp.refuse_cal() returns trigger language plpgsql as $$
begin
  if old.name = 'Cal' and new.name is null then
    raise exception 'Cal stays';
  end if;
  return new;
end
$$;
create function pg_temp.break_cal() returns void language plpgsql as $$
begin
  create trigger refuse_cal before update on identity.outside_techs for each row execute function pg_temp.refuse_cal();
end
$$;
select is(
  pg_temp.story(array['pg_temp.break_cal()', $$pg_temp.save('c', 'Cal', '+15557149003')$$, $$pg_temp.close('c', '40 days')$$,
                      $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer(1)', 'pg_temp.timer(1)', 'pg_temp.compare()'],
    $$select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis, pg_temp.person(c.user_id) as cal,
             pg_temp.written_about(c.user_id) as written_about_cal
        from identity.outside_techs c where c.business_id = pg_temp.id('c')$$),
  '{"runs": "1, 0", "otis": "- - erased", "cal": "Cal +15557149003 live", "written_about_cal": 0}',
  'Given the erase of one person always fails, when the timer runs with room for one, then the next person is erased, the failed one is not counted and nothing is written for them'
);

-- The command of the job is run too, as pg_cron would.
create function pg_temp.run_the_job() returns void language plpgsql as $$
declare
  job_command text := (select command from cron.job where jobname = 'erase-closed-outside-techs');
begin
  if job_command is not null then
    execute job_command;
  end if;
end
$$;
select is(
  pg_temp.story(array[$$pg_temp.close('a', '31 days')$$, 'pg_temp.run_the_job()'],
    $$select (select jsonb_agg(schedule) from cron.job where jobname = 'erase-closed-outside-techs') as schedules,
             pg_temp.person(pg_temp.otis()) as otis$$),
  '{"schedules": ["11 4 * * *"], "otis": "- - erased"}',
  'Given the migrations ran, when `cron.job` is read, then `erase-closed-outside-techs` is there once and runs each night'
);

-- Two businesses

select is(
  pg_temp.story(array[$$pg_temp.send('b', 'b asked', 'Otis B', '+15557149001')$$,
                      $$pg_temp.closed_jobs('b', (select user_id from identity.outside_techs where name = 'Otis B'))$$,
                      'pg_temp.waiting_and_held()', $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer()',
                      'pg_temp.compare()'],
    $$select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as key_pro, pg_temp.person(o.user_id) as best_locks,
             identity.member_name(pg_temp.id('b'), o.user_id) as name,
             (select count(*) from jobs.jobs j where j.tech_id = o.user_id) as jobs,
             (select count(*) from dispatch.job_links l where l.tech_id = o.user_id and l.ended_at is null) as working_links,
             pg_temp.written_about(pg_temp.id('b')) + pg_temp.written_about(o.user_id) as written_there
        from identity.outside_techs o where o.business_id = pg_temp.id('b') and o.phone = '+15557149001'$$),
  '{"runs": "1", "key_pro": "- - erased", "best_locks": "Otis B +15557149001 live", "name": "Otis B", "jobs": 2, "working_links": 1, "written_there": 0}',
  'Given Key Pro and Best Locks saved the same phone, when the timer erases it in Key Pro, then Best Locks still has the name, the phone, its jobs and its working link'
);

create function pg_temp.own_account() returns void language sql as $$
  insert into identity.memberships (business_id, user_id, role_id) values (pg_temp.id('b'), pg_temp.id('own otis'), pg_temp.id('btechnician'));
  insert into identity.user_logins (user_id, email) values (pg_temp.id('own otis'), 'otis-b714@example.com');
  insert into auth.sessions (user_id) values (pg_temp.id('own otis'));
$$;
select is(
  pg_temp.story(array['pg_temp.own_account()', $$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    $$select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as key_pro,
             identity.member_name(pg_temp.id('b'), u.id) as name, u.phone, u.deleted_at,
             (select count(*) from auth.users a where a.id = u.id and a.phone is not null) as accounts,
             (select count(*) from identity.user_logins l where l.user_id = u.id) as logins,
             (select count(*) from auth.sessions s where s.user_id = u.id) as sessions,
             (select count(*) from identity.memberships m where m.user_id = u.id and m.active and m.deleted_at is null) as memberships,
             pg_temp.written_about(u.id) as written
        from identity.users u where u.id = pg_temp.id('own otis')$$),
  '{"runs": "1", "key_pro": "- - erased", "name": "Otis Own", "phone": "+15557149001", "deleted_at": null, "accounts": 1, "logins": 1, "sessions": 1, "memberships": 1, "written": 0}',
  'Given Otis also has his own account and is a member of Best Locks, when the timer erases him in Key Pro, then his account, login, name and membership stay'
);

select is(
  pg_temp.story(array[$$pg_temp.close('a', '31 days')$$, 'pg_temp.keep()', 'pg_temp.timer()', 'pg_temp.compare()'],
    $$select pg_temp.answers() as runs,
             (select jsonb_agg(concat_ws(' ', u.name, u.phone, l.email, m.active, m.deleted_at) order by u.name)
                from identity.memberships m join identity.users u on u.id = m.user_id join auth.users a on a.id = u.id
                join identity.user_logins l on l.user_id = u.id where m.business_id = pg_temp.id('a')) as members,
             pg_temp.written_about(pg_temp.id('olive')) + pg_temp.written_about(pg_temp.id('ann')) as written$$),
  '{"runs": "1", "members": ["Ann +15557140002 ann-b714@example.com t", "Olive +15557140001 olive-b714@example.com t"], "written": 0}',
  'Given Key Pro has members, when the timer runs, then no member''s name, phone, login or membership changes'
);

-- Permissions

select results_eq(
  $$select r, pg_temp.call(pg_temp.id('olive'), 'select to_jsonb(identity.erase_closed_outside_techs(500))', r) ->> 'error',
           (select array_agg(has_function_privilege(r, p.oid, 'EXECUTE')) from pg_proc p
             where p.pronamespace = 'identity'::regnamespace and p.proname = 'erase_closed_outside_techs')
      from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) with ordinality x(r, n) order by n$$,
  $$values ('anon', '42501', array[false]), ('authenticated', '42501', array[false]), ('service_role', '42501', array[false]),
           ('jovi_api', '42501', array[false])$$,
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they call the timer''s function, then 42501'
);

select is(
  pg_temp.story(array['pg_temp.waiting_and_held()', $$pg_temp.closed_jobs('a', pg_temp.otis())$$, $$pg_temp.close('a', '29 days')$$,
                      'pg_temp.timer()'],
    $$select pg_temp.answers() as runs, pg_temp.person(pg_temp.otis()) as otis,
             pg_temp.call(pg_temp.id('bob'), format('select identity.list_outside_techs(%L, null, 50)', pg_temp.id('a'))) ->> 'error' as list_of_key_pro,
             pg_temp.call(pg_temp.id('bob'), format('select identity.list_outside_techs(%L, null, 50)', pg_temp.id('b'))) #>> '{0,name}' as own_list,
             (select coalesce(jsonb_agg(place), '[]') from (values
               ('outside techs', pg_temp.call(pg_temp.id('bob'), format('select identity.list_outside_techs(%L, null, 50)', pg_temp.id('b')))),
               ('team', pg_temp.call(pg_temp.id('bob'), format('select identity.team_members(%L)', pg_temp.id('b')))),
               ('past members', pg_temp.call(pg_temp.id('bob'), format('select identity.past_members(%L)', pg_temp.id('b')))),
               ('board', pg_temp.call(pg_temp.id('bob'), format('select jobs.board(%L)', pg_temp.id('b')))),
               ('money', pg_temp.call(pg_temp.id('bob'), format('select ledger.balances(%L)', pg_temp.id('b')))),
               ('people', pg_temp.call(pg_temp.id('bob'), 'select jsonb_agg(jsonb_build_object(''id'', u.id, ''name'', u.name)) from identity.users u', 'authenticated'))) x(place, answer)
               where answer ? 'error' or answer::text ~ 'Otis|15557149001' or answer::text like '%' || pg_temp.otis() || '%') as with_otis,
             pg_temp.call(pg_temp.id('bob'), 'select to_jsonb(count(*)) from identity.outside_techs', 'authenticated') ->> 'error' as the_table,
             identity.member_name(pg_temp.id('b'), pg_temp.otis()) as name, identity.member_phone(pg_temp.id('b'), pg_temp.otis()) as phone$$),
  '{"runs": "0", "otis": "Otis +15557149001 live", "list_of_key_pro": "42501", "own_list": "Nell", "with_otis": [], "the_table": "42501", "name": null, "phone": null}',
  'Given the owner of Best Locks, when Key Pro is closed and not erased yet, then no list or name lookup gives them Otis'
);

create function pg_temp.list_as(who text) returns text language sql as $$
  select coalesce(a ->> 'error', a #>> '{0,name}', 'empty')
    from (select pg_temp.call(pg_temp.id(who), format('select identity.list_outside_techs(%L, null, 50)', pg_temp.id('a')))) x(a)
$$;
select results_eq(
  $$select who, pg_temp.list_as(who),
           pg_temp.story(array['pg_temp.close(''a'', ''29 days'')', 'pg_temp.timer()'],
                         format('select pg_temp.answers() as runs, pg_temp.list_as(%L) as list', who)),
           pg_temp.story(array['pg_temp.close(''a'', ''30 days'')', 'pg_temp.timer()'],
                         format('select pg_temp.answers() as runs, pg_temp.list_as(%L) as list', who))
      from unnest(array['olive', 'ann']) with ordinality x(who, n) order by n$$,
  $$values ('olive', 'Otis', '{"runs": "0", "list": "42501"}'::jsonb, '{"runs": "1", "list": "42501"}'::jsonb),
           ('ann', '42501', '{"runs": "0", "list": "42501"}'::jsonb, '{"runs": "1", "list": "42501"}'::jsonb)$$,
  'Given a member of closed Key Pro, when they list its outside techs, then 42501, before and after the 30 days'
);

select * from finish();
rollback;
