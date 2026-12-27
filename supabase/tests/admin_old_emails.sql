-- B853: the old login email of an admin: when it is kept, for how long, and who is told with it.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b853.md
-- What these tests expect beyond the spec: `by_old_email` and `by_old_until` are null when none is kept.
-- now() stands still in this transaction, so older rows get their `changed_at` by hand.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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
-- Runs a command as the owner: 'ok', or its error.
create function pg_temp.run(command text) returns text language plpgsql as $$
begin
  execute command;
  return 'ok';
exception when others then
  return 'error ' || sqlstate || ' ' || sqlerrm;
end
$$;

-- People, sessions and businesses by a short name.
create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select overlay(overlay(md5('b853 ' || name) placing '4' from 13) placing '8' from 17)::uuid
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

-- A new login email, as a change by hand: '<name>@b853.test'.
create function pg_temp.set_email(person text, name text) returns text language sql as $$
  select pg_temp.run(format('update identity.user_logins set email = %L where user_id = %L',
                            name || '@b853.test', pg_temp.id(person)))
$$;
-- The kept address and how old it is: 'now', or an interval. 'none' without a row.
create function pg_temp.kept(person text) returns text language sql as $$
  select coalesce(pg_temp.q(format(
    $q$select concat(split_part(email, '@', 1), ' ',
                     case when changed_at between now() and clock_timestamp() then 'now'
                          else (now() - changed_at)::text end)
         from platform.admin_old_emails where user_id = %L$q$, pg_temp.id(person))), 'none')
$$;
create function pg_temp.make_older(person text, age interval) returns text language sql as $$
  select pg_temp.run(format('update platform.admin_old_emails set changed_at = now() - %L::interval where user_id = %L',
                            age, pg_temp.id(person)))
$$;

create function pg_temp.set_plan(person text, plan text, reason text, seen text) returns text language sql as $$
  select pg_temp.as_person(person, format(
    'select billing.admin_set_business_plan(%L::uuid, %L::uuid, %L, %L, %L) ->> ''outcome''',
    pg_temp.id(person), pg_temp.id('key pro'), plan, reason, seen))
$$;
create function pg_temp.pause_search(person text, reason text) returns text language sql as $$
  select pg_temp.as_person(person, format(
    'select billing.admin_set_switch(%L::uuid, ''address_search'', true, 2000, %L, %L::jsonb) ->> ''outcome''',
    pg_temp.id(person), reason, '{"paused": false, "day_limit": 2000}'))
$$;
-- Who the events of a change are for, of ada and bea, and every one for an old address. Without the
-- change's id: anything more than ids shows.
create function pg_temp.events(reason text) returns text language sql as $$
  select coalesce(string_agg(
           replace(replace((o.payload - 'changeId')::text, pg_temp.id('ada')::text, 'ada'),
                   pg_temp.id('bea')::text, 'bea'), ', ' order by (o.payload - 'changeId')::text like '%toOld%',
           o.payload ->> 'adminId' = pg_temp.id('bea')::text), 'none')
    from platform.outbox o
    join billing.admin_changes c on c.id::text = o.payload ->> 'changeId'
   where o.name = 'AdminChangeSaved' and c.reason = events.reason
     and (o.payload ? 'toOld' or o.payload ->> 'adminId' in (pg_temp.id('ada')::text, pg_temp.id('bea')::text))
$$;
-- One field of what the system reads for the email of a change to an admin.
create function pg_temp.fact(reason text, admin text, field text) returns text language plpgsql as $$
declare
  answer text := pg_temp.as_person(null, format('select billing.admin_change_email(%L::uuid, %L::uuid)::text',
    (select c.id from billing.admin_changes c where c.reason = fact.reason), pg_temp.id(admin)));
begin
  if answer is null or answer like 'error %' then return answer; end if;
  if not answer::jsonb ? field then return 'no field ' || field; end if;
  return answer::jsonb ->> field;
end
$$;
-- The first emails, no old address, no event, and the plan and switch as seeded.
create function pg_temp.fresh() returns void language plpgsql as $$
begin
  update identity.user_logins l set email = p || '@b853.test'
    from unnest(array['ada', 'bea', 'dee', 'olive']) p where l.user_id = pg_temp.id(p);
  perform pg_temp.run('delete from platform.admin_old_emails');
  delete from platform.outbox where name = 'AdminChangeSaved';
  update billing.business_plans set plan = 'early_access' where business_id = pg_temp.id('key pro');
  update billing.features set paused_since = null, day_limit = 2000 where key = 'address_search';
end
$$;

-- ada, bea: admins with a code. dee: an admin whose device is gone. rem: the admin row gets deleted.
-- lou: the login gets deleted. olive: an owner, no admin.
insert into auth.users (id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'dee', 'rem', 'lou', 'olive']) p;
insert into identity.users (id, name) values (pg_temp.id('olive'), 'Olive'), (pg_temp.id('dee'), 'Dee');
insert into identity.user_logins (user_id, email)
  select pg_temp.id(p), p || '@b853.test' from unnest(array['ada', 'bea', 'dee', 'rem', 'lou', 'olive']) p;
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  select pg_temp.id(p || ' device'), pg_temp.id(p), 'totp', 'verified', now(), now()
    from unnest(array['ada', 'bea', 'dee', 'rem', 'lou']) p;
insert into platform.admins (user_id)
  select pg_temp.id(p) from unnest(array['ada', 'bea', 'dee', 'rem', 'lou']) p;
delete from auth.mfa_factors where user_id = pg_temp.id('dee');
insert into auth.sessions (id, user_id, aal, factor_id)
  select pg_temp.id(p), pg_temp.id(p), 'aal2', pg_temp.id(p || ' device') from unnest(array['ada', 'bea']) p;
insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
  select gen_random_uuid(), pg_temp.id(p), 'totp', now(), now() from unnest(array['ada', 'bea']) p;
insert into identity.businesses (id, name, time_zone, default_tech_percent)
values (pg_temp.id('key pro'), 'Key Pro', 'America/Chicago', 35);

-- When it is kept

select pg_temp.fresh() \g /dev/null
select is(
  array[pg_temp.set_email('ada', 'ada2'), pg_temp.set_email('olive', 'olive2'),
        pg_temp.kept('ada'), pg_temp.kept('olive'),
        pg_temp.q('select count(*)::text from platform.admin_old_emails')],
  array['ok', 'ok', 'ada now', 'none', '1'],
  'Given an admin, when their login email changes, then the old address and the time are kept; of a person who is no admin nothing is kept');

select pg_temp.fresh() \g /dev/null
select is(
  array[pg_temp.set_email('ada', 'ada2'), pg_temp.make_older('ada', '3 days'),
        pg_temp.set_email('ada', 'ada3'), pg_temp.kept('ada'),
        pg_temp.set_email('ada', 'ada'), pg_temp.kept('ada')],
  array['ok', 'ok', 'ok', 'ada 3 days', 'ok', 'none'],
  'Given an old address is kept, when the email changes again, then the first one stays; changed back to it, then none is kept');

-- The daily job: its command, or the function it calls, names the table.
create function pg_temp.run_daily_job() returns text language plpgsql as $$
declare
  jobs text[] := array(
    select j.command from cron.job j
     where j.schedule ~ '^\d+ \d+ \* \* \*$'
       and (j.command like '%admin_old_emails%'
            or exists (select 1 from pg_proc p
                        where p.prosrc like '%admin_old_emails%' and position(p.proname || '(' in j.command) > 0)));
begin
  if cardinality(jobs) <> 1 then return cardinality(jobs) || ' daily jobs'; end if;
  return pg_temp.run(jobs[1]);
end
$$;
select pg_temp.fresh() \g /dev/null
select pg_temp.set_email('ada', 'ada2'), pg_temp.set_plan('ada', 'solo', 'AB: 30 days', 'early_access') \g /dev/null
create temp table ages (n serial, answer text);
insert into ages (answer) select pg_temp.make_older('ada', '30 days -1 minutes');
insert into ages (answer) select pg_temp.fact('AB: 30 days', 'bea', 'by_old_email');
insert into ages (answer) select pg_temp.make_older('ada', '30 days 1 minute');
insert into ages (answer) select coalesce(pg_temp.fact('AB: 30 days', 'bea', 'by_old_email'), 'nothing read');
insert into ages (answer) select coalesce(pg_temp.fact('AB: 30 days', 'bea', 'by_old_until'), 'nothing read');
insert into ages (answer) select pg_temp.set_plan('ada', 'team', 'AB: too old', 'solo');
insert into ages (answer) select pg_temp.events('AB: too old');
-- Before the job ran: the address of now is the newer old one.
insert into ages (answer) select pg_temp.set_email('ada', 'ada3');
insert into ages (answer) select pg_temp.kept('ada');
insert into ages (answer) select pg_temp.make_older('ada', '30 days 1 minute');
insert into ages (answer) select pg_temp.set_email('bea', 'bea2');
insert into ages (answer) select pg_temp.make_older('bea', '29 days');
insert into ages (answer) select pg_temp.run_daily_job();
insert into ages (answer) select concat_ws(', ', pg_temp.kept('ada'), pg_temp.kept('bea'));
select is(
  (select array_agg(answer order by n) from ages),
  array['ok', 'ada@b853.test', 'ok', 'nothing read', 'nothing read', 'saved', '{"adminId": "ada"}, {"adminId": "bea"}',
        'ok', 'ada2 now', 'ok', 'ok', 'ok', 'ok', 'none, bea 29 days'],
  'Given an old address older than 30 days, when it is read, then there is none; when the daily job runs, then the row is gone; when the email changes before the job ran, then the newer old address is kept');

-- Two sessions don't fit in this file, so it reads the function: only a column of the row itself is
-- checked again after a wait.
select ok(
  (select p.prosrc ~ 'where o\.changed_at <= now\(\) - interval ''30 days'';' from pg_proc p
    where p.oid = to_regprocedure('platform.delete_admin_old_emails()')),
  'Given the daily job waited for an email change, when it goes on, then it looks at the time of the row again and keeps a new one');

select pg_temp.fresh() \g /dev/null
create temp table deleted (n serial, answer text);
insert into deleted (answer) select pg_temp.set_email(p, p || '2') from unnest(array['rem', 'lou']) p;
insert into deleted (answer) select concat_ws(', ', pg_temp.kept('rem'), pg_temp.kept('lou'));
delete from platform.admins where user_id = pg_temp.id('rem');
delete from auth.users where id = pg_temp.id('lou');
insert into deleted (answer) select concat_ws(', ', pg_temp.kept('rem'), pg_temp.kept('lou'));
select is(
  (select array_agg(answer order by n) from deleted),
  array['ok', 'ok', 'rem now, lou now', 'none, none'],
  'Given an old address is kept, when the admin row or the login is deleted, then it is gone');

-- An erase deletes only the login's row in user_logins: the admin row and auth.users stay.
select pg_temp.fresh() \g /dev/null
create temp table erased (n serial, answer text);
insert into erased (answer) select pg_temp.set_email(p, p || '2') from unnest(array['dee', 'ada']) p;
insert into erased (answer) select concat_ws(', ', pg_temp.kept('dee'), pg_temp.kept('ada'));
delete from identity.user_logins where user_id = pg_temp.id('dee');
insert into erased (answer) select concat_ws(', ', pg_temp.kept('dee'), pg_temp.kept('ada'));
insert into erased (answer) select count(*)::text from platform.admins where user_id = pg_temp.id('dee');
insert into identity.user_logins (user_id, email) values (pg_temp.id('dee'), 'dee@b853.test');
select is(
  (select array_agg(answer order by n) from erased),
  array['ok', 'ok', 'dee now, ada now', 'none, ada now', '1'],
  'Given an old address is kept, when the person is erased and only their login email row goes, then it is gone at once');

-- Through the door the API uses: an error in the trigger would stop the change.
select pg_temp.fresh() \g /dev/null
select is(
  array[pg_temp.as_person('dee', format('select outcome from identity.change_login_email(%L, ''dee2@b853.test'', null)',
                                        pg_temp.id('dee'))),
        pg_temp.q(format('select email from identity.user_logins where user_id = %L', pg_temp.id('dee'))),
        pg_temp.kept('dee')],
  array['saved', 'dee2@b853.test', 'dee now'],
  'Given an admin with no confirmed device, when their login email changes, then it is saved and the old address is kept');

-- Who may

select pg_temp.fresh() \g /dev/null
create temp table tries (command text, query text);
insert into tries values
  ('select', 'select count(*)::text from platform.admin_old_emails'),
  ('insert', format('insert into platform.admin_old_emails (user_id, email, changed_at) values (%L, ''x@b853.test'', now()) returning ''done''',
                    pg_temp.id('ada'))),
  ('update', 'update platform.admin_old_emails set changed_at = now() returning ''done'''),
  ('delete', 'delete from platform.admin_old_emails returning ''done''');
select is(
  array(select format('%s %s', r, t.command)
          from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r, tries t
         where to_regclass('platform.admin_old_emails') is null
            or has_table_privilege(r, to_regclass('platform.admin_old_emails')::oid, t.command)
            or pg_temp.q_as(r, t.query) not like 'error 42501 permission denied%'
         order by 1)
  || (select format('rls %s, policies %s', c.relrowsecurity,
                    (select count(*) from pg_policy p where p.polrelid = c.oid))
        from pg_class c where c.oid = to_regclass('platform.admin_old_emails')),
  array['rls t, policies 0'],
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when it reads or writes `platform.admin_old_emails`, then the database refuses');

-- Who is told

select pg_temp.fresh() \g /dev/null
create temp table told (n serial, answer text);
insert into told (answer) select pg_temp.set_plan('bea', 'solo', 'AB: no old address', 'early_access');
insert into told (answer) select pg_temp.set_email('ada', 'ada2');
insert into told (answer) select pg_temp.set_plan('ada', 'team', 'AB: one business', 'solo');
insert into told (answer) select pg_temp.pause_search('ada', 'AB: everyone');
insert into told (answer) select pg_temp.set_plan('bea', 'solo', 'AB: another admin', 'team');
insert into told (answer)
  select pg_temp.events(r) from unnest(array['AB: no old address', 'AB: one business', 'AB: everyone', 'AB: another admin'])
    with ordinality u (r, n) order by n;
select is(
  (select array_agg(answer order by n) from told),
  array['saved', 'ok', 'saved', 'saved', 'saved',
        '{"adminId": "ada"}, {"adminId": "bea"}',
        '{"adminId": "ada"}, {"adminId": "bea"}, {"toOld": true, "adminId": "ada"}',
        '{"adminId": "ada"}, {"adminId": "bea"}, {"toOld": true, "adminId": "ada"}',
        '{"adminId": "ada"}, {"adminId": "bea"}'],
  'Given a maker with an old address, when they save a change, for one business or for everyone, then one more event waits, with ids only; a maker without one, or another admin''s old address, adds none');

select pg_temp.fresh() \g /dev/null
create temp table facts (n serial, answer text);
insert into facts (answer) select pg_temp.set_email('ada', 'ada2');
insert into facts (answer) select pg_temp.make_older('ada', '3 days');
insert into facts (answer) select pg_temp.set_plan('ada', 'solo', 'AB: facts', 'early_access');
insert into facts (answer)
  select pg_temp.fact('AB: facts', a, f)
    from unnest(array['bea', 'ada']) with ordinality x (a, an),
         unnest(array['by_id', 'by', 'by_old_email']) with ordinality y (f, fn) order by an, fn;
insert into facts (answer)
  select pg_temp.q(format('select (now() - %L::timestamptz)::text', pg_temp.fact('AB: facts', 'bea', 'by_old_until')));
select is(
  (select array_agg(answer order by n) from facts),
  array['ok', 'ok', 'saved',
        pg_temp.id('ada')::text, 'ada2@b853.test', 'ada@b853.test',
        pg_temp.id('ada')::text, 'ada2@b853.test', 'ada@b853.test', '3 days'],
  'Given a maker with an old address, when the system reads the email of the change, then it has the maker''s id, their address now, the old one and until when');

select * from finish();
rollback;
