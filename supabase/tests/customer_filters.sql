-- B1002 acceptance: filters, orders, choices and kept mixes of the Customers list.
-- Spec: agent-os/specs/2027-01-02-0010-customer-filters
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b1002 ' || name)::uuid $$;

-- Key Pro: Olive owns it, Dana and Mike are techs, Sam sees customers only, Tia nothing. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(who), '+1555996000' || n, now()
    from unnest(array['olive','dana','mike','sam','tia','bob']) with ordinality x(who, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(who), '+1555996000' || n, initcap(who)
    from unnest(array['olive','dana','mike','sam','tia','bob']) with ordinality x(who, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('pro'), 'Key Pro', 'America/Los_Angeles', 40), (pg_temp.id('locks'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('pro owner'), pg_temp.id('pro'), 'owner', 'Owner'), (pg_temp.id('pro tech'), pg_temp.id('pro'), 'technician', 'Technician'),
  (pg_temp.id('pro desk'), pg_temp.id('pro'), 'desk', 'Desk'), (pg_temp.id('locks owner'), pg_temp.id('locks'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || ' owner'), key from unnest(array['pro', 'locks']) b, identity.permissions
  union all select pg_temp.id('pro'), pg_temp.id('pro tech'), 'job.accept'
  union all select pg_temp.id('pro'), pg_temp.id('pro desk'), 'customer.view';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id(who), pg_temp.id(role)
    from (values ('pro','olive','pro owner'), ('pro','dana','pro tech'), ('pro','mike','pro tech'), ('pro','sam','pro desk'),
                 ('pro','tia','pro tech'), ('locks','bob','locks owner'), ('locks','olive','locks owner')) m(b, who, role);

set local session_replication_role = replica;
-- "Old rekey" was renamed: its jobs stay on the old row.
insert into jobs.job_types (id, business_id, key, name, icon, fields, duration_minutes, replaced_by, deleted_at) values
  (pg_temp.id('rekey'), pg_temp.id('pro'), 'rekey', 'Rekey', 'key', '[]', 45, null, null),
  (pg_temp.id('old rekey'), pg_temp.id('pro'), 'rekey', 'Old rekey', 'key', '[]', 45, pg_temp.id('rekey'), now()),
  (pg_temp.id('safe'), pg_temp.id('pro'), 'safe', 'Safe', 'lock', '[]', 45, null, null),
  (pg_temp.id('gate'), pg_temp.id('pro'), 'gate', 'Gate', 'lock', '[]', 45, null, null),
  (pg_temp.id('car'), pg_temp.id('locks'), 'car', 'Car', 'car', '[]', 45, null, null);
insert into customers.customers (id, business_id, name, phone, job_count, created_at)
  select pg_temp.id(who), pg_temp.id(b), name, '+1555997000' || n, jobs, now() - interval '3 years'
    from (values ('pro','ada','Ada',3,1), ('pro','ben','ben',1,2), ('pro','cal','Cal',5,3), ('pro','dot','Dot',0,4),
                 ('pro','eve','Eve',1,5), ('locks','zed','Zed',1,6)) c(b, who, name, jobs, n);
-- Days are counted from today in Los Angeles, at noon there.
create function pg_temp.noon(day date) returns timestamptz language sql stable as
  $$ select (day + time '12:00') at time zone 'America/Los_Angeles' $$;
create function pg_temp.today() returns date language sql stable as
  $$ select (now() at time zone 'America/Los_Angeles')::date $$;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, scheduled_at, closed_at,
                       status, number, duration_minutes, tech_id, amount_cents, tax_cents, tax_basis_points,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents)
  select pg_temp.id('job ' || n), pg_temp.id(b), pg_temp.id(who), pg_temp.id(type), '1 A St', pg_temp.id('olive'),
         pg_temp.noon(day), pg_temp.noon(day), case when status in ('done', 'canceled') then pg_temp.noon(day) end,
         status, 1000 + n, 30, case when tech is not null then pg_temp.id(tech) end, paid, tax, case when paid is null or tax is not null then 1000 end,
         case when paid is not null then 'cash' end, case when paid is not null then 'tech' end,
         case when paid is not null then 0 end, case when paid is not null then 0 end, paid
    from (values
      -- Ada: a rekey by Dana in Summit today, 300.00 and 30.00 tax; a safe by Mike a year and a half ago.
      (1, 'pro', 'ada', 'rekey', 'done', pg_temp.today(), 'dana', 30000, 3000),
      (2, 'pro', 'ada', 'safe', 'done', pg_temp.today() - 550, 'mike', 10000, null),
      -- Ben: an old rekey by Mike 300 days ago, closed and not paid.
      (3, 'pro', 'ben', 'old rekey', 'done', pg_temp.today() - 300, 'mike', null, null),
      -- Cal: a safe two years ago, and one still open in ten days; a canceled gate.
      (4, 'pro', 'cal', 'safe', 'done', pg_temp.today() - 730, 'dana', 90000, null),
      (5, 'pro', 'cal', 'safe', 'new', pg_temp.today() + 10, null, null, null),
      (6, 'pro', 'cal', 'gate', 'canceled', pg_temp.today(), 'mike', null, null),
      -- Eve: closed with no price yet, 400 days ago.
      (7, 'pro', 'eve', 'safe', 'done', pg_temp.today() - 400, 'mike', null, null),
      (8, 'locks', 'zed', 'car', 'done', pg_temp.today(), 'bob', 5000, null)) j(n, b, who, type, status, day, tech, paid, tax);
insert into jobs.unpaid_closes (business_id, job_id, price_cents, tech_percent, tech_shares_tax, tech_owns) values
  (pg_temp.id('pro'), pg_temp.id('job 3'), 20000, 40, false, false),
  (pg_temp.id('pro'), pg_temp.id('job 7'), null, 40, false, false);
insert into jobs.job_places (job_id, business_id, city, lat, lng)
  select pg_temp.id('job ' || n), pg_temp.id(b), city, 1, 1
    from (values (1, 'pro', 'Summit'), (2, 'pro', 'Millburn'), (3, 'pro', 'summit'), (6, 'pro', 'Ghost'), (8, 'locks', 'Austin')) p(n, b, city);
set local session_replication_role = origin;

grant usage on schema extensions to jovi_api;
create function pg_temp.as(who text, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return answer;
end
$$;
-- The names of a list in its order.
create function pg_temp.names(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'error', (select string_agg(i ->> 'name', ',' order by n)
                                         from jsonb_array_elements(answer -> 'items') with ordinality x(i, n)), '')
$$;
create function pg_temp.fit(filters jsonb, who text default 'olive', term text default null) returns text language sql as $$
  select pg_temp.names(pg_temp.as(who, format('select customers.list(%L, %L, null, null, null, 50, ''name'', %L)',
                                              pg_temp.id('pro'), term, filters)))
$$;
-- Every page of an order, two rows at a time.
create function pg_temp.pages(sort text) returns text language plpgsql as $$
declare
  answer jsonb; at text; last uuid; names text[] := '{}';
begin
  for turn in 1..5 loop
    answer := pg_temp.as('olive', format('select customers.list(%L, null, null, %L, %L, 2, %L, null)', pg_temp.id('pro'), at, last, sort));
    if answer ? 'error' then return answer ->> 'error'; end if;
    exit when answer -> 'items' = '[]';
    names := names || pg_temp.names(answer);
    at := answer #>> '{items,-1,at}';
    last := (answer #>> '{items,-1,id}')::uuid;
  end loop;
  return array_to_string(names, ',');
end
$$;

select is(pg_temp.fit('{"standing": ["coming_up"]}') || '|' || pg_temp.fit('{"standing": ["not_paid"]}') || '|'
          || pg_temp.fit('{"standing": ["coming_up", "not_paid"]}'), 'Cal|ben,Eve|ben,Cal,Eve',
  'Given `standing`, then only who has an open job, a job not paid, or either');
select is(pg_temp.fit('{"last_job": "over_6_months"}') || '|' || pg_temp.fit('{"last_job": "over_year"}'), 'ben,Eve|Eve',
  'Given a last job over 6 months or a year ago, then a job still ahead, or none, is not one');
select is(pg_temp.fit('{"last_job": "this_month"}') like 'Ada%', true, 'Given this month, then a job of today is in it');
select results_eq(
  $$ select choice, d.from_day, d.to_day from unnest(array['this_month','last_month','over_6_months','over_year']) choice,
            customers.last_job_days(choice, '2027-01-02') d $$,
  $$ values ('this_month', date '2027-01-01', date '2027-01-31'), ('last_month', '2026-12-01', '2026-12-31'),
            ('over_6_months', null, '2026-07-01'), ('over_year', null, '2026-01-01') $$,
  'Given a ready choice, then its days');
select is(pg_temp.fit(jsonb_build_object('last_job', jsonb_build_object('from', pg_temp.today() - 300, 'to', pg_temp.today())))
          || '|' || pg_temp.fit(jsonb_build_object('last_job', jsonb_build_object('from', pg_temp.today() + 1)))
          || '|' || pg_temp.fit(jsonb_build_object('last_job', jsonb_build_object('to', pg_temp.today() - 301))), 'Ada,ben|Cal|Eve',
  'Given days from and to, or one of them, then the last job is in them, both ends too');
-- Ada's last job moves to 11:30 PM of its day in Los Angeles: the next day already in UTC.
create function pg_temp.ada_at(hour time) returns text language plpgsql as $$
begin
  set local session_replication_role = replica;
  update jobs.jobs set scheduled_at = (pg_temp.today() + hour) at time zone 'America/Los_Angeles' where id = pg_temp.id('job 1');
  set local session_replication_role = origin;
  return pg_temp.fit(jsonb_build_object('last_job', jsonb_build_object('from', pg_temp.today(), 'to', pg_temp.today())))
         || '|' || pg_temp.fit(jsonb_build_object('last_job', jsonb_build_object('from', pg_temp.today() + 1, 'to', pg_temp.today() + 1)));
end $$;
select is(pg_temp.ada_at('23:30') || '|' || pg_temp.ada_at('00:00') || '|' || pg_temp.ada_at('12:00'), 'Ada||Ada||Ada|',
  'Given a job at the start or the end of a day, then its day is the one of the business, not of UTC');
select is(pg_temp.fit('{"job_count": {"from": 1, "to": 3}}') || '|' || pg_temp.fit('{"job_count": {"to": 0}}')
          || '|' || pg_temp.fit('{"job_count": {"from": 5}}'), 'Ada,ben,Eve|Dot|Cal',
  'Given how many jobs, then both ends are in');
select is(pg_temp.fit('{"paid_cents": {"from": 43000, "to": 43000}}') || '|' || pg_temp.fit('{"paid_cents": {"to": 0}}'),
  'Ada|ben,Dot,Eve', 'Given what they paid, then with tax, and up to 0 is who paid nothing yet');
select is(pg_temp.fit('{"owes_cents": {"from": 1}}') || '|' || pg_temp.fit('{"owes_cents": {"to": 0}}') || '|'
          || pg_temp.fit('{"owes_cents": {"from": 22001}}'), 'ben|Ada,Cal,Dot,Eve|',
  'Given what they owe, then with the tax of the job');
select is(pg_temp.fit(jsonb_build_object('job_type_ids', jsonb_build_array(pg_temp.id('rekey')))) || '|'
          || pg_temp.fit(jsonb_build_object('job_type_ids', jsonb_build_array(pg_temp.id('old rekey')))), 'Ada,ben|Ada,ben',
  'Given a job type that was renamed, then the jobs under both names');
select is(pg_temp.fit('{"cities": ["SUMMIT"]}') || '|' || pg_temp.fit('{"cities": ["Ghost"]}'), 'Ada,ben|',
  'Given a city, then any case, and never by a canceled job');
select is(pg_temp.fit(jsonb_build_object('tech_ids', jsonb_build_array(pg_temp.id('dana')))) || '|'
          || pg_temp.fit(jsonb_build_object('tech_ids', jsonb_build_array(pg_temp.id('dana')),
                                            'job_type_ids', jsonb_build_array(pg_temp.id('safe')))), 'Ada,Cal|Cal',
  'Given a tech and a job type, then one job has both');
select is(pg_temp.fit(jsonb_build_object('cities', '["Summit"]'::jsonb, 'tech_ids', jsonb_build_array(pg_temp.id('mike')))) || '|'
          || pg_temp.fit(jsonb_build_object('cities', '["Millburn"]'::jsonb, 'job_type_ids', jsonb_build_array(pg_temp.id('rekey')))), 'ben|',
  'Given a city with a tech or a job type, then one job has both');
select is(pg_temp.fit('{"standing": ["not_paid"], "job_count": {"from": 1}}', 'olive', 'be'), 'ben',
  'Given filters and a search, then both hold');
select is((pg_temp.as('olive', format('select customers.list(%L, null, null, null, null, 1, ''name'', %L)', pg_temp.id('pro'),
           '{"paid_cents": {"to": 0}}')) ->> 'total'), '3', 'Given filters, then the total counts what is left');
select is(pg_temp.pages('name'), 'Ada,ben,Cal,Dot,Eve', 'Given the order by name, then any case, page after page');
select is(pg_temp.pages('last_job') || '|' || pg_temp.pages('last_job_oldest'), 'Cal,Ada,ben,Eve,Dot|Dot,Eve,ben,Ada,Cal',
  'Given the order by last job, then the latest or the oldest first; no job stands at when they were saved');
select is(pg_temp.pages('jobs') ~ '^Cal,Ada,(ben,Eve|Eve,ben),Dot$' and pg_temp.pages('jobs_fewest') ~ '^Dot,(ben,Eve|Eve,ben),Ada,Cal$',
  true, 'Given the order by jobs, then the most or the fewest first, and a tie keeps its order over pages');
select is(pg_temp.pages('paid') ~ '^Cal,Ada,' and pg_temp.pages('paid_least') ~ ',Ada,Cal$', true,
  'Given the order by what they paid, then the most or the least first');
select is(pg_temp.pages('owes') ~ '^ben,Eve,', true,
  'Given the order by what they owe, then a job with no price yet comes before nothing owed');
select is((select string_agg(coalesce(i ->> 'owes_cents', 'none'), ',' order by i ->> 'id' = pg_temp.id('ben')::text desc, i ->> 'name')
             from jsonb_array_elements(pg_temp.as('olive', format('select customers.list(%L, null, null, null, null, 50, ''name'', null)',
                                                                  pg_temp.id('pro'))) -> 'items') i),
  '22000,none,none,none,0', 'Given what they owe, then the row says it with tax, 0 with no price yet, null when nothing');
select is(pg_temp.as('olive', format('select customers.filter_choices(%L)', pg_temp.id('pro'))),
  jsonb_build_object('cities', '["Millburn", "Summit"]'::jsonb,
    'job_types', jsonb_build_array(jsonb_build_object('id', pg_temp.id('rekey'), 'name', 'Rekey'), jsonb_build_object('id', pg_temp.id('safe'), 'name', 'Safe')),
    'techs', jsonb_build_array(jsonb_build_object('id', pg_temp.id('dana'), 'name', 'Dana'), jsonb_build_object('id', pg_temp.id('mike'), 'name', 'Mike'))),
  'Given jobs, then the choices are what they have, a renamed type once, nothing of a canceled job or another business');
select is(pg_temp.as('sam', format('select customers.filter_choices(%L) -> ''techs''', pg_temp.id('pro')))::text || '|'
          || pg_temp.fit(jsonb_build_object('tech_ids', jsonb_build_array(pg_temp.id('dana'))), 'sam'), '[]|',
  'Given customer.view without job.view_all, then no techs, and a filter by tech finds nobody');
select is(pg_temp.fit('{"standing": ["not_paid"]}', 'sam') || '|' || pg_temp.fit('{"owes_cents": {"from": 1}}', 'sam') || '|'
          || coalesce((select string_agg(i ->> 'owes_cents', ',') from jsonb_array_elements(pg_temp.as('sam',
               format('select customers.list(%L, null, null, null, null, 50, ''owes'', null)', pg_temp.id('pro'))) -> 'items') i), 'none'), '||none',
  'Given customer.view without job.view_all, then nothing says who owes, or how much');
select is(pg_temp.fit('{}', 'tia') || '|' || pg_temp.fit('{}', 'bob') || '|'
          || (pg_temp.as('bob', format('select customers.filter_choices(%L)', pg_temp.id('pro'))) ->> 'error'), '42501|42501|42501',
  'Given no customer.view, or another business, then the same refusal');

create function pg_temp.keep(who text, name text, door text default 'customers') returns text language sql as $$
  select pg_temp.as(who, format('select %I.save_filters(%L, %L, ''{"filters": {}}'')', door, pg_temp.id('pro'), name)) ->> 'outcome' $$;
create function pg_temp.kept(who text, door text default 'customers') returns text language sql as $$
  select coalesce(string_agg(f ->> 'name', ','), '') from jsonb_array_elements(
    pg_temp.as(who, format('select %I.list_saved_filters(%L)', door, pg_temp.id('pro'))) -> 'saved_filters') f $$;
select is(pg_temp.keep('olive', 'Good') || pg_temp.keep('olive', 'GOOD') || pg_temp.keep('olive', 'Good', 'jobs')
          || '|' || pg_temp.kept('olive') || '|' || pg_temp.kept('olive', 'jobs') || '|' || pg_temp.kept('sam'), 'okokok|GOOD|Good|',
  'Given a kept mix, then the same name replaces it, and neither Jobs nor another person shows it');
select is(pg_temp.as('olive', format('select customers.list_saved_filters(%L)', pg_temp.id('locks'))) -> 'saved_filters', '[]',
  'Given a kept mix, then the same person does not see it in another business of theirs');
select is((select string_agg(distinct pg_temp.keep('olive', 'n' || n), ',') from generate_series(1, 19) n) || '|'
          || pg_temp.keep('olive', 'one more') || '|' || pg_temp.keep('olive', 'good') || '|' || pg_temp.keep('olive', 'x', 'jobs'),
  'ok|too_many|ok|ok', 'Given 20 kept mixes, then a new name is refused, a known one is not, and Jobs has its own 20');
select is(pg_temp.keep('tia', 'x') || '|' || pg_temp.keep('bob', 'x'), 'not_found|not_found',
  'Given no customer.view, or another business, then nothing is kept');
select is(pg_temp.names(pg_temp.as('olive', format('select customers.search(%L, null, null, null, null, 50, true)', pg_temp.id('pro')))),
  'Cal,Ada,ben,Eve,Dot', 'Given the API of before, then its list is the same');
select is((select string_agg(distinct r || ' ' || p.oid::regproc::text, ',') from pg_proc p, unnest(array['anon','authenticated','service_role','jovi_api']) r
            where p.pronamespace in ('jobs'::regnamespace, 'customers'::regnamespace)
              and p.proname in ('customer_owes','customers_coming_up','customers_with_job','customer_filter_choices','filter_sets','save_filter_set',
                                'last_job_days','filtered_ids','list','filter_choices') and has_function_privilege(r, p.oid, 'execute')),
  'jovi_api customers.filter_choices,jovi_api customers.list', 'Given the new functions, then only the API may call the two doors');
select * from finish();
rollback;
