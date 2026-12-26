-- B652: a removed outside tech stays gone after a restore.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md ("Erase, and replay after a restore").
-- An older copy is made by putting the values back with triggers off, like a dump restore.
-- B714: the same after the timer of a closed business (agent-os/specs/2026-12-26-1130-outside-techs-erased).
-- platform.re_erase runs as the database owner. With real dumps: scripts/restore/restore.db.test.mjs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b652 re-erase ' || name)::uuid $$;

-- Business a: Olive. Otis is removed, Nell stays.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('olive'), '+15556540001', now());
insert into identity.users (id, phone, name) values (pg_temp.id('olive'), '+15556540001', 'Olive');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('owner'), pg_temp.id('a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('a'), pg_temp.id('owner'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('a'), pg_temp.id('olive'), pg_temp.id('owner'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('type'), pg_temp.id('a'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551654001', 'Grace', '7 Cedar Ct', 2);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(j), pg_temp.id('a'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct', pg_temp.id('olive')
    from unnest(array['held', 'offered']) j;

-- A statement's one value as text, or the SQLSTATE it fails with.
create function pg_temp.value_of(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return sqlstate;
end
$$;
create function pg_temp.save(name text, phone text) returns uuid language sql as $$
  select coalesce((nullif(pg_temp.value_of(format('select identity.outside_tech_to_send(%L, null, %L, %L, 45::smallint)',
                                                  pg_temp.id('a'), name, phone)), '42883')::jsonb ->> 'tech_id')::uuid, pg_temp.id(name))
$$;
create temp table saved as select pg_temp.save('Otis', '+15556549001') as otis, pg_temp.save('Nell', '+15556549002') as nell;

-- Everything a replay may change of one person, in one line.
create function pg_temp.state_of(person uuid) returns text language sql as $$
  select pg_temp.value_of(format(
    'select concat_ws('' '', coalesce(o.name, ''-''), coalesce(o.phone, ''-''), o.tech_percent, ''deleted'', o.deleted_at is not null,
              u.deleted_at is not null, ''accepted'', (select count(*) from jobs.jobs j where j.tech_id = u.id and j.status = ''accepted''),
              ''waiting'', (select count(*) from dispatch.job_offers f where f.tech_id = u.id and f.answer is null))
       from identity.outside_techs o join identity.users u on u.id = o.user_id where u.id = %L', person))
$$;
-- The copy from before the remove: name and phone, an accepted job and a waiting offer.
create function pg_temp.put_back(person uuid) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update identity.users set deleted_at = null where id = person;
  update jobs.jobs set status = 'accepted', tech_id = person where id = pg_temp.id('held');
  update jobs.jobs set status = 'offered' where id = pg_temp.id('offered');
  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    values (pg_temp.id('a'), pg_temp.id('offered'), person, pg_temp.id('olive'))
    on conflict (job_id, tech_id) do update set answer = null, answered_at = null;
  if to_regclass('identity.outside_techs') is not null then
    execute 'update identity.outside_techs set name = ''Otis'', phone = ''+15556549001'', deleted_at = null where user_id = $1' using person;
  end if;
  set local session_replication_role = origin;
end
$$;

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('olive'), 'role', 'authenticated')::text, true);
create temp table removed as
  select pg_temp.value_of(format('select identity.remove_outside_tech(%L, %L)', pg_temp.id('a'), otis)) as answer from saved;
select set_config('request.jwt.claims', '', true);
-- Listed as removed, but the copy is from before they were saved.
insert into identity.erased_members (business_id, user_id, erased_at, login_wiped) values
  (pg_temp.id('a'), pg_temp.id('never saved'), now(), true);

create temp table steps (step text primary key, erased integer, otis text);
insert into steps select 'removed', platform.re_erase(), pg_temp.state_of(otis) from saved;
select pg_temp.put_back(otis) from saved;
insert into steps select 'older copy', null, pg_temp.state_of(otis) from saved;
insert into steps select 'replayed', platform.re_erase(), null;
update steps set otis = pg_temp.state_of(s.otis) from saved s where step = 'replayed';
insert into steps select 'replayed twice', platform.re_erase(), pg_temp.state_of(otis) from saved;

select results_eq(
  $$select step, erased, otis from steps where step in ('older copy', 'replayed') order by step$$,
  $$values ('older copy', null::integer, 'Otis +15556549001 45 deleted f f accepted 1 waiting 1'),
           ('replayed', 1, '- - 45 deleted t t accepted 0 waiting 0')$$,
  'Given a removed outside tech and a copy from before, when the lists are replayed, then name and phone are gone again, accepted jobs go back and waiting offers close'
);

select results_eq(
  $$select step, erased, otis from steps where step in ('removed', 'replayed twice') order by step$$,
  $$values ('removed', 0, '- - 45 deleted t t accepted 0 waiting 0'),
           ('replayed twice', 0, '- - 45 deleted t t accepted 0 waiting 0')$$,
  'Given a copy where they are already gone, or one from before they were saved, when the lists are replayed, then nothing is counted'
);

select results_eq(
  $$select j.status, j.tech_id, (select count(*)::int from identity.erased_members m where m.user_id = otis), pg_temp.state_of(nell)
      from saved, jobs.jobs j where j.id = pg_temp.id('held')$$,
  $$values ('new', null::uuid, 1, 'Nell +15556549002 45 deleted f f accepted 0 waiting 0')$$,
  'Given the replay, when the rest is read, then their job needs a tech, they are listed once and another outside tech is as before'
);

select results_eq(
  $$select pg_temp.value_of(format('select identity.re_erase_member(%L, %L, now())', pg_temp.id('a'), otis)),
           pg_temp.value_of(format('select identity.re_erase_member(%L, %L, now())', pg_temp.id('a'), pg_temp.id('never saved'))),
           (select answer !~ '^[0-9A-Z]{5}$' from removed)
      from saved$$,
  $$values ('false', 'false', true)$$,
  'Given a person already clean, or never saved in this copy, when they are erased again, then the answer is false'
);

-- B653: the copy also has their working link, and the job waits only for them.
select pg_temp.put_back(otis) from saved;
do $$
begin
  if to_regclass('dispatch.job_links') is not null then
    execute $q$insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent, token_hash, made_by, ends_at)
      select o.business_id, o.job_id, o.id, o.tech_id, 45, sha256('otis'), o.sent_by, now() + interval '1 day'
        from dispatch.job_offers o join saved s on s.otis = o.tech_id where o.job_id = pg_temp.id('offered')$q$;
  end if;
end
$$;
select results_eq(
  $$select platform.re_erase(),
           pg_temp.value_of(format('select string_agg(coalesce(end_reason, ''works''), '','') from dispatch.job_links where job_id = %L', pg_temp.id('offered'))),
           pg_temp.value_of(format('select status from jobs.jobs where id = %L', pg_temp.id('offered')))$$,
  $$values (1, 'stopped', 'new')$$,
  'Given a copy where a removed person still has a working link, when the lists are replayed, then the link is over and the job is new again'
);

create temp table wiped as
  select pg_temp.value_of(format('select identity.erase_account_data(%L, now())', nell)) as answer from saved;
select results_eq(
  $$select answer, pg_temp.state_of(nell) from wiped, saved$$,
  $$values ('true', '- - 45 deleted t t accepted 0 waiting 0')$$,
  'Given the monthly backup lists everyone as a deleted account, when an outside tech''s account data is erased, then their name and phone are gone'
);

-- B714: Key Pro here is business k. It closed 31 days ago, and the timer erased its Otis.
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('k'), 'Key Pro', 'America/New_York', 40);
create temp table closed as
  select (identity.outside_tech_to_send(pg_temp.id('k'), null, 'Otis', '+15556549001', 45::smallint) ->> 'tech_id')::uuid as otis;
select identity.close_business(pg_temp.id('k'), null, now() - interval '31 days');
create temp table timer as select pg_temp.value_of('select identity.erase_closed_outside_techs(500)') as answer;

-- The copy: he is there again, and the business is open or closed. The lists stay.
create function pg_temp.copy_of(closed_at timestamptz) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update identity.businesses set deleted_at = closed_at where id = pg_temp.id('k');
  update identity.users set deleted_at = null where id = (select otis from closed);
  update identity.outside_techs set name = 'Otis', phone = '+15556549001', deleted_at = null
   where user_id = (select otis from closed);
  set local session_replication_role = origin;
end
$$;
create function pg_temp.key_pro() returns text language sql as $$
  select concat_ws(' ', case when b.deleted_at is null then 'open' when b.deleted_at = now() - interval '31 days' then 'closed'
                             else 'closed at another time' end, coalesce(o.name, '-'), coalesce(o.phone, '-'))
    from identity.businesses b join identity.outside_techs o on o.business_id = b.id where b.id = pg_temp.id('k')
$$;
create temp table replays (n integer primary key, step text, erased integer, key_pro text);
select pg_temp.copy_of(null);
insert into replays values (1, 'copy', null, pg_temp.key_pro());
insert into replays values (2, 'replayed', platform.re_erase(), null);
update replays set key_pro = pg_temp.key_pro() where n = 2;
select pg_temp.copy_of(now() - interval '31 days');
insert into replays values (3, 'copy', null, pg_temp.key_pro());
insert into replays values (4, 'replayed', platform.re_erase(), null);
update replays set key_pro = pg_temp.key_pro() where n = 4;
insert into replays values (5, 'replayed twice', platform.re_erase(), null);
update replays set key_pro = pg_temp.key_pro() where n = 5;

select results_eq(
  $$select t.answer, r.step, r.erased, r.key_pro from timer t, replays r where r.n <= 2 order by r.n$$,
  $$values ('1', 'copy', null::integer, 'open Otis +15556549001'), ('1', 'replayed', 2, 'closed - -')$$,
  'Given a copy from before the close, when the replay runs, then Key Pro is closed and Otis has no name and no phone'
);

select results_eq(
  $$select t.answer, r.step, r.erased, r.key_pro from timer t, replays r where r.n > 2 order by r.n$$,
  $$values ('1', 'copy', null::integer, 'closed Otis +15556549001'), ('1', 'replayed', 1, 'closed - -'),
           ('1', 'replayed twice', 0, 'closed - -')$$,
  'Given a copy from after the close and before the erase, when the replay runs, then Otis has no name and no phone, and a second replay answers 0'
);

select * from finish();
rollback;
