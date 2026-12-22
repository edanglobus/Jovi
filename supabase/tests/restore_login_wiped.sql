-- B412 acceptance: the list of erased members says if the erase took the login, and a restore
-- replay reads it instead of working it out from the copy.
-- Spec: agent-os/specs/2026-12-22-2105-restore-login-wiped
-- Live erases run through identity.erase_member and identity.delete_my_account as jovi_api. The
-- copy is simulated: people still hold everything, and the newer list rows are added as erased.sh
-- apply does. "Login" is name, phone, username, email login and auth phone.
-- Live: Dani (only Bright Home), Erin (also Lock Co), Una (both, deletes her account).
-- Copy (erased in Bright Home 5 days ago): Ned true, still in Lock Co in the copy; Fay false, only
-- Bright Home in the copy; Gil false, then true in Lock Co 3 days ago, only Bright Home in the copy;
-- Kim true, joined Lock Co yesterday; Lea true, joined Shut Co yesterday, closed since; Meg true,
-- joined Lock Co 2 days ago and left; Quin true, joined Bright Home again and left; Ora null, only Bright Home; Pam null, also Lock Co.
-- Listed for a business that is not in the copy: Hal true, Ian false, Jon null, Pia true (alone in
-- the last run). All four are in Lock Co.
-- Only an auth login in the copy, no user row (so no membership either): Abe true, Bea false, Cal
-- null, Eli true for the business not in the copy, Dot deleted her account.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000412' || s)::uuid
$$;
create function pg_temp.bright() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.gone_business() returns uuid language sql immutable as $$ select pg_temp.id('0000ff') $$;

-- Fixtures, written as the database owner. Businesses 00000x, people 0001xx, roles 0003xx.
create temp table people (name text primary key, id uuid, phone text);
insert into people
  select name, pg_temp.id('0001' || lpad(n::text, 2, '0')), '+155541200' || lpad(n::text, 2, '0')
    from unnest(array['Olive', 'Leo', 'Sid', 'Dani', 'Erin', 'Una', 'Ned', 'Fay', 'Gil', 'Kim',
                      'Lea', 'Meg', 'Ora', 'Pam', 'Hal', 'Ian', 'Jon', 'Pia', 'Quin'])
         with ordinality p (name, n);
create function pg_temp.person(who text) returns uuid language sql stable as $$
  select p.id from people p where p.name = who
$$;
insert into auth.users (id, phone, phone_confirmed_at) select id, phone, now() from people;
create temp table auth_only as
  select name, pg_temp.id('0001' || lpad((n + 50)::text, 2, '0')) as person_id, '+155541200' || (n + 50) as phone
    from unnest(array['Abe', 'Bea', 'Cal', 'Dot', 'Eli']) with ordinality p (name, n);
insert into auth.users (id, phone, phone_confirmed_at) select person_id, phone, now() from auth_only;
insert into auth.identities (provider_id, user_id, identity_data, provider)
  select person_id::text, person_id, '{}'::jsonb, 'phone' from auth_only
  union all select id::text, id, '{}'::jsonb, 'phone' from people where name = 'Kim';
insert into identity.users (id, phone, name, username)
  select id, phone, name, lower(name) || '.b412' from people;
insert into identity.user_logins (user_id, email, password_hash)
  select id, lower(name) || '-b412@example.com', '$argon2id$v=19$m=19456,t=2,p=1$' || lower(name) from people;
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.bright(), 'Bright Home', 'America/New_York', 40),
  (pg_temp.lock_co(), 'Lock Co', 'America/Denver', 30),
  (pg_temp.id('00000c'), 'Shut Co', 'America/Denver', 30);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id('0003' || b || r), pg_temp.id('00000' || b), key, key
    from unnest(array['a', 'b', 'c']) b, (values ('1', 'owner'), ('2', 'technician')) v (r, key);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r, identity.permissions p
   where r.key = 'owner' and r.id::text like '%0004120003%';
insert into identity.memberships (business_id, user_id, role_id, active, created_at, deleted_at)
  select pg_temp.id('00000' || b), pg_temp.person(who), pg_temp.id('0003' || b || r),
         ended is null, now() - began, now() - ended
    from (values ('a', 'Olive', '1', interval '30 days', null::interval), ('b', 'Leo', '1', '30 days', null),
                 ('c', 'Sid', '1', '30 days', null), ('a', 'Dani', '2', '30 days', null),
                 ('a', 'Erin', '2', '30 days', null), ('b', 'Erin', '2', '30 days', null),
                 ('a', 'Una', '2', '30 days', null), ('b', 'Una', '2', '30 days', null),
                 ('a', 'Ned', '2', '30 days', null), ('b', 'Ned', '2', '30 days', null),
                 ('a', 'Fay', '2', '30 days', null), ('a', 'Gil', '2', '30 days', null),
                 ('a', 'Kim', '2', '30 days', null), ('b', 'Kim', '2', '1 day', null),
                 ('a', 'Lea', '2', '30 days', null), ('c', 'Lea', '2', '1 day', null),
                 ('a', 'Meg', '2', '30 days', null), ('b', 'Meg', '2', '2 days', '1 day'),
                 ('a', 'Ora', '2', '30 days', null), ('a', 'Pam', '2', '30 days', null),
                 ('b', 'Pam', '2', '30 days', null), ('b', 'Hal', '2', '30 days', null),
                 ('b', 'Ian', '2', '30 days', null), ('b', 'Jon', '2', '30 days', null),
                 ('b', 'Pia', '2', '30 days', null), ('a', 'Quin', '2', '30 days', '5 days'),
                 ('a', 'Quin', '2', '2 days', '1 day')) v (b, who, r, began, ended);
update identity.businesses set deleted_at = now() - interval '1 hour' where id = pg_temp.id('00000c');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id('0004e' || b), pg_temp.id('00000' || b), 'car_lockout', 'Car lockout', 'car', 30
    from unnest(array['a', 'b']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id('0004f' || b), pg_temp.id('00000' || b), '+1555412330' || n, 'Carla', '1 Main St', 1
    from (values ('a', 1), ('b', 2)) v (b, n);

-- Per membership of the replayed people: a done job with GPS points, a fix request note, feedback.
create temp table person_jobs as
  select gen_random_uuid() as id, m.business_id, m.user_id, right(m.business_id::text, 1) as b
    from identity.memberships m join people p on p.id = m.user_id
   where p.name in ('Ned', 'Fay', 'Hal', 'Ian', 'Jon') and m.deleted_at is null;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by)
  select j.id, j.business_id, pg_temp.id('0004f' || j.b), pg_temp.id('0004e' || j.b), 'done', j.user_id,
         '1 Main St', false, now(), now(), o.owner, o.owner
    from person_jobs j
    join (values ('a', pg_temp.person('Olive')), ('b', pg_temp.person('Leo'))) o (b, owner) on o.b = j.b;
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at)
  select j.business_id, j.id, 'accepted', 'on_the_way', j.user_id, 41.412412, -73.412412, 6,
         now() - interval '10 days'
    from person_jobs j;
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note)
  select j.business_id, j.id, j.user_id, 'wrong_price', 'B412 note' from person_jobs j;
insert into support.feedback (business_id, user_id, text, screen, app_version, device)
  select j.business_id, j.user_id, 'B412 feedback', 'board', '1.0.0', 'B412 phone' from person_jobs j;

-- Runs one statement as a role for one caller: its single value, or "error <sqlstate>".
create function pg_temp.call_as(who text, person uuid, statement text) returns text
language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', person, 'role', 'authenticated', 'business_id', pg_temp.bright())::text, true);
  execute format('set local role %I', who);
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;
-- The same as the database owner.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;
-- Adds a list row, as erased.sh apply does. Without the login_wiped column the row goes in without
-- it, so the tests fail on what the replay does.
create function pg_temp.list_member(business uuid, person uuid, at timestamptz, wiped boolean)
returns void language plpgsql as $$
begin
  if exists (select 1 from information_schema.columns c
              where c.table_schema = 'identity' and c.table_name = 'erased_members'
                and c.column_name = 'login_wiped') then
    execute 'insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
             values ($1, $2, $3, $4)' using business, person, at, wiped;
  else
    insert into identity.erased_members (business_id, user_id, erased_at) values (business, person, at);
  end if;
end
$$;
-- A person's login_wiped values in business order; "missing" without the column.
create function pg_temp.wiped(who text) returns text language sql as $$
  select string_agg(case when to_jsonb(l) ? 'login_wiped'
                         then coalesce(to_jsonb(l) ->> 'login_wiped', 'null') else 'missing' end,
                    ' ' order by l.business_id, l.erased_at)
    from identity.erased_members l where l.user_id = pg_temp.person(who)
$$;
-- The login a person still holds: name, phone, username, email logins, auth phones.
create function pg_temp.login(who text) returns text language sql as $$
  select concat_ws(' ', coalesce(u.name, '-'), coalesce(right(u.phone, 2), '-'), coalesce(u.username, '-'),
                   (select count(*) from identity.user_logins l where l.user_id = u.id),
                   (select count(*) from auth.users a where a.id = u.id and a.phone is not null))
    from identity.users u where u.id = pg_temp.person(who)
$$;
-- The login everyone starts with, in the same form.
create function pg_temp.full_login(who text) returns text language sql as $$
  select concat_ws(' ', p.name, right(p.phone, 2), lower(p.name) || '.b412', 1, 1)
    from people p where p.name = who
$$;
create function pg_temp.deleted_at(who text) returns timestamptz language sql as $$
  select u.deleted_at from identity.users u where u.id = pg_temp.person(who)
$$;
-- The auth login a person still holds: phone, its confirmed time, phone identities.
create function pg_temp.auth_login(person uuid) returns text language sql as $$
  select concat_ws(' ', count(a.phone), count(a.phone_confirmed_at),
                   (select count(*) from auth.identities i where i.user_id = person and i.provider = 'phone'))
    from auth.users a where a.id = person
$$;
-- What a person still holds in one business.
create function pg_temp.in_business(business uuid, who text) returns text language sql as $$
  select concat_ws(' ',
    'live ' || (select count(*) from identity.memberships m
                 where m.business_id = business and m.user_id = pg_temp.person(who) and m.deleted_at is null),
    'points ' || (select count(*) from jobs.job_events e
                   where e.business_id = business and e.user_id = pg_temp.person(who) and e.lat is not null),
    'notes ' || (select count(*) from ledger.fix_requests f
                  where f.business_id = business and f.tech_id = pg_temp.person(who) and f.note is not null),
    'feedback ' || (select count(*) from support.feedback f
                     where f.business_id = business and f.user_id = pg_temp.person(who)
                       and (f.text <> 'Removed' or f.device <> 'Removed')))
$$;
-- Everything of a person in one business, as rows, to compare before and after.
create function pg_temp.rows_in(business uuid, who text) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(row(m.*)::text, ',' order by m.id) from identity.memberships m
      where m.business_id = business and m.user_id = pg_temp.person(who)),
    (select string_agg(row(e.*)::text, ',' order by e.id) from jobs.job_events e
      where e.business_id = business and e.user_id = pg_temp.person(who)),
    (select string_agg(row(f.*)::text, ',' order by f.id) from ledger.fix_requests f
      where f.business_id = business and f.tech_id = pg_temp.person(who)),
    (select string_agg(row(f.*)::text, ',' order by f.id) from support.feedback f
      where f.business_id = business and f.user_id = pg_temp.person(who)))
$$;

-- Saved at the live erase

create temp table live as
  select pg_temp.call_as('jovi_api', pg_temp.person('Olive'), format(
           'select identity.erase_member(%L, %L) ->> ''outcome''', pg_temp.bright(), pg_temp.person('Dani'))) as dani,
         pg_temp.call_as('jovi_api', pg_temp.person('Olive'), format(
           'select identity.erase_member(%L, %L) ->> ''outcome''', pg_temp.bright(), pg_temp.person('Erin'))) as erin,
         pg_temp.call_as('jovi_api', pg_temp.person('Una'),
           'select identity.delete_my_account(true) ->> ''outcome''') as una;

select results_eq(
  $$select dani, pg_temp.wiped('Dani'), pg_temp.login('Dani') from live$$,
  $$values ('erased', 'true', '- - - 0 0')$$,
  'Given Dani is only in Bright Home, when the owner erases her there, then her row in `identity.erased_members` has login_wiped true'
);

select results_eq(
  $$select erin, pg_temp.wiped('Erin'), pg_temp.login('Erin') from live$$,
  $$select 'erased', 'false', pg_temp.full_login('Erin')$$,
  'Given Erin is also live in Lock Co, when Bright Home erases her, then her row has login_wiped false and her login stays'
);

-- Bright Home goes first (Lock Co still knows her), then Lock Co, her last business.
select results_eq(
  $$select una, pg_temp.wiped('Una') from live$$,
  $$values ('deleted', 'false true')$$,
  'Given a person deletes their account, when the list is read, then each of their rows has login_wiped true or false, never null'
);

-- The newer list rows of the copy.
select pg_temp.list_member(business, pg_temp.person(who), now() - ago, wiped)
  from (values (pg_temp.bright(), 'Ned', interval '5 days', true), (pg_temp.bright(), 'Fay', '5 days', false),
               (pg_temp.bright(), 'Gil', '5 days', false), (pg_temp.lock_co(), 'Gil', '3 days', true),
               (pg_temp.bright(), 'Kim', '5 days', true), (pg_temp.bright(), 'Lea', '5 days', true),
               (pg_temp.bright(), 'Meg', '5 days', true), (pg_temp.bright(), 'Quin', '5 days', true), (pg_temp.bright(), 'Ora', '5 days', null),
               (pg_temp.bright(), 'Pam', '5 days', null), (pg_temp.gone_business(), 'Hal', '5 days', true),
               (pg_temp.gone_business(), 'Ian', '5 days', false), (pg_temp.gone_business(), 'Jon', '5 days', null)
       ) v (business, who, ago, wiped);
select pg_temp.list_member(business, a.person_id, now() - interval '5 days', wiped)
  from (values (pg_temp.bright(), 'Abe', true), (pg_temp.bright(), 'Bea', false),
               (pg_temp.bright(), 'Cal', null), (pg_temp.gone_business(), 'Eli', true)
       ) v (business, who, wiped) join auth_only a on a.name = v.who;
insert into identity.deleted_accounts (user_id, deleted_at)
  select person_id, now() - interval '5 days' from auth_only where name = 'Dot';

select results_eq(
  $$select who,
           pg_temp.try(format('update identity.erased_members set login_wiped = %s where user_id = %L',
                              case who when 'Ned' then 'false' else 'true' end, pg_temp.person(who))),
           pg_temp.try(format('delete from identity.erased_members where user_id = %L', pg_temp.person(who))),
           pg_temp.try('truncate identity.erased_members')
      from unnest(array['Fay', 'Ned', 'Ora']) who order by who$$,
  $$select who, 'error P0001', 'error P0001', 'error P0001' from unnest(array['Fay', 'Ned', 'Ora']) who order by who$$,
  'Given a row with login_wiped null, true or false, when the database owner updates, deletes or truncates, then the database refuses (append-only, no exception)'
);

select is(
  (select string_agg(concat_ws(' ', column_name, data_type, is_nullable), ', ' order by column_name::text)
     from information_schema.columns where table_schema = 'identity' and table_name = 'erased_members'),
  'business_id uuid NO, erased_at timestamp with time zone NO, login_wiped boolean YES, user_id uuid NO',
  'Given `identity.erased_members`, when its columns are read, then it has business_id, user_id, erased_at and login_wiped, and nothing else'
);

-- Replay

create temp table before_run as
  select p.name, pg_temp.rows_in(pg_temp.lock_co(), p.name) as lock_co_rows
    from people p where p.name in ('Ned', 'Hal', 'Ian', 'Jon');
create temp table run as
  select pg_temp.try('select c::text from platform.re_erase_counts() c') as first,
         null::text as again, null::int as again_audit;
create temp table audit_after as select id from audit.log;
create temp table list_after as select * from identity.erased_members;
update run set again = pg_temp.try('select platform.re_erase()');
update run set again_audit = (select count(*) from audit.log where id not in (select id from audit_after));

select results_eq(
  $$select first !~ '^error', pg_temp.login('Ned'), pg_temp.deleted_at('Ned') from run$$,
  $$values (true, '- - - 0 0', now() - interval '5 days')$$,
  'Given a row with login_wiped true and a copy from before the person left Lock Co, when re-erase runs, then their login is gone and their user row is deleted at the listed time'
);

select results_eq(
  $$select first !~ '^error', pg_temp.login('Fay'), pg_temp.deleted_at('Fay'),
           pg_temp.in_business(pg_temp.bright(), 'Fay') from run$$,
  $$select true, pg_temp.full_login('Fay'), null::timestamptz, 'live 0 points 0 notes 0 feedback 0'$$,
  'Given a row with login_wiped false and a copy from before the person joined Lock Co, when re-erase runs, then their login stays and their data in Bright Home is gone'
);

-- Gone with the Lock Co erase, not with the earlier one that kept it.
select results_eq(
  $$select first !~ '^error', pg_temp.login('Gil'), pg_temp.deleted_at('Gil') from run$$,
  $$values (true, '- - - 0 0', now() - interval '3 days')$$,
  'Given a person erased in Bright Home (false) and later in Lock Co (true), and a copy from before they joined Lock Co, when re-erase runs, then their login is gone'
);

select results_eq(
  $$select first !~ '^error', pg_temp.login('Hal'), pg_temp.deleted_at('Hal'),
           pg_temp.rows_in(pg_temp.lock_co(), 'Hal') = b.lock_co_rows,
           (select count(*) from identity.businesses where id = pg_temp.gone_business()),
           (select count(*) from identity.memberships where business_id = pg_temp.gone_business())
      from run, before_run b where b.name = 'Hal'$$,
  $$values (true, '- - - 0 0', now() - interval '5 days', true, 0::bigint, 0::bigint)$$,
  'Given a row with login_wiped true whose business is not in the copy, when re-erase runs, then the person''s login is gone and nothing else changes'
);

select results_eq(
  $$select b.name, first !~ '^error', pg_temp.login(b.name) = pg_temp.full_login(b.name),
           pg_temp.deleted_at(b.name), pg_temp.rows_in(pg_temp.lock_co(), b.name) = b.lock_co_rows
      from run, before_run b where b.name in ('Ian', 'Jon') order by 1$$,
  $$values ('Ian', true, true, null::timestamptz, true), ('Jon', true, true, null::timestamptz, true)$$,
  'Given a row with login_wiped false or null whose business is not in the copy, when re-erase runs, then nothing fails and nothing changes'
);

-- Only a live membership in an open business keeps it: Lea's new business closed, Meg left hers.
select results_eq(
  $$select first !~ '^error', pg_temp.login('Kim'), pg_temp.deleted_at('Kim'), pg_temp.login('Lea'),
           pg_temp.login('Meg') from run$$,
  $$select true, pg_temp.full_login('Kim'), null::timestamptz, '- - - 0 0', '- - - 0 0'$$,
  'Given a row with login_wiped true and a live membership in an open business that started after the erase, when re-erase runs, then the login stays'
);

select results_eq(
  $$select first !~ '^error', pg_temp.login('Quin'), pg_temp.deleted_at('Quin') from run$$,
  $$values (true, '- - - 0 0', now() - interval '5 days')$$,
  'Given a row with login_wiped true and a person who joined that business again and left, when re-erase runs, then their login is gone'
);

select results_eq(
  $$select first !~ '^error', pg_temp.login('Ora'), pg_temp.login('Pam') from run$$,
  $$select true, '- - - 0 0', pg_temp.full_login('Pam')$$,
  'Given a row with login_wiped null, when re-erase runs, then the login goes only when the copy shows no other business at the time of the erase (as before)'
);

-- Kim has a user row and a newer live membership: her auth login stays too.
select results_eq(
  $$select a.name, first !~ '^error', pg_temp.auth_login(a.person_id),
           (select count(*) from identity.users u where u.id = a.person_id)
      from run, (select name, person_id from auth_only where name <> 'Dot'
                 union all select 'Kim', pg_temp.person('Kim')) a order by 1$$,
  $$values ('Abe', true, '0 0 0', 0::bigint), ('Bea', true, '1 1 1', 0::bigint),
           ('Cal', true, '1 1 1', 0::bigint), ('Eli', true, '0 0 0', 0::bigint),
           ('Kim', true, '1 1 1', 1::bigint)$$,
  'Given a row with login_wiped true and a copy that has only the person''s auth login (no user row), when re-erase runs, then their auth phone and phone identity are gone, and with false or null they stay'
);

select results_eq(
  $$select first !~ '^error', pg_temp.auth_login(a.person_id),
           (select count(*) from identity.users u where u.id = a.person_id)
      from run, auth_only a where a.name = 'Dot'$$,
  $$values (true, '0 0 0', 0::bigint)$$,
  'Given a listed account and a copy that has only its auth login (no user row), when re-erase runs, then its auth phone and phone identity are gone'
);

select results_eq(
  $$select again, again_audit,
           (select count(*) from (select * from list_after except select * from identity.erased_members) d),
           (select count(*) from (select * from identity.erased_members except select * from list_after) d),
           (select string_agg(who || ' ' || pg_temp.wiped(who), ', ' order by who)
              from unnest(array['Fay', 'Gil', 'Ned', 'Ora']) who)
      from run$$,
  $$values ('0', 0, 0::bigint, 0::bigint, 'Fay false, Gil false true, Ned true, Ora null')$$,
  'Given a replayed copy, when re-erase runs again, then it answers 0, writes no audit row and leaves every login_wiped value as it was'
);

-- Pia is the only one left to replay, and only her login.
select pg_temp.list_member(pg_temp.gone_business(), pg_temp.person('Pia'), now() - interval '5 days', true);
create temp table login_run as
  select pg_temp.try('select c::text from platform.re_erase_counts() c') as counts;
select results_eq(
  $$select counts, pg_temp.login('Pia') from login_run$$,
  $$values ('(0,1,0,0)', '- - - 0 0')$$,
  'Given a replay that wiped only a login, when the counts are read, then it counts as one member'
);

-- Permissions

select results_eq(
  $$select who || ' ' || step, pg_temp.call_as(who, pg_temp.person(name), statement)
      from (values ('jovi_api', 'Olive'), ('authenticated', 'Olive'), ('authenticated', 'Pam')) r (who, name),
           (values ('read', 'select count(login_wiped) from identity.erased_members'),
                   ('write', 'insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
                              values (gen_random_uuid(), gen_random_uuid(), now(), true)')) s (step, statement)
     order by 1$$,
  $$values ('authenticated read', 'error 42501'), ('authenticated read', 'error 42501'),
           ('authenticated write', 'error 42501'), ('authenticated write', 'error 42501'),
           ('jovi_api read', 'error 42501'), ('jovi_api write', 'error 42501')$$,
  'Given the API role, an owner or a tech, when they read or write `identity.erased_members`, then they are refused'
);

select results_eq(
  $$select s, coalesce(string_agg(r, ',') filter (where has_function_privilege(r, to_regprocedure(s), 'execute')),
                       case when to_regprocedure(s) is null then 'missing' else 'no one' end)
      from unnest(array['identity.erase_login(uuid,timestamptz)',
                        'identity.wipes_login(uuid,uuid,timestamptz,timestamptz)']) s,
           unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
     group by s order by s$$,
  $$values ('identity.erase_login(uuid,timestamptz)', 'no one'),
           ('identity.wipes_login(uuid,uuid,timestamptz,timestamptz)', 'no one')$$,
  'Given anon, authenticated, service_role or the API role, when they call `identity.wipes_login` or `identity.erase_login`, then they are refused (granted to no one)'
);

select results_eq(
  $$select pg_temp.login('Ned'), pg_temp.in_business(pg_temp.bright(), 'Ned'),
           pg_temp.in_business(pg_temp.lock_co(), 'Ned'),
           pg_temp.rows_in(pg_temp.lock_co(), 'Ned') = b.lock_co_rows
      from before_run b where b.name = 'Ned'$$,
  $$values ('- - - 0 0', 'live 0 points 0 notes 0 feedback 0', 'live 1 points 1 notes 1 feedback 1', true)$$,
  'Given a row of business A with login_wiped true, when re-erase runs, then the person''s membership, points and notes in business B are unchanged'
);

select * from finish();
rollback;
