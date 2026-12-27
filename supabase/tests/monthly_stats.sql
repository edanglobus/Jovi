-- B177 acceptance: the `monthly_stats` summary, kept by triggers, read by the month numbers and
-- the months archive, checked each night. Spec: agent-os/specs/2026-12-15-2115-monthly-stats
-- "Live sums" are analytics.numbers_of and jobs.closed_rows_in over the same month bounds.
-- The warning lines and the two-transactions line are in
-- apps/api/src/modules/analytics/adapters/db/month.repo.db.test.ts (pgTAP can see neither).
-- The summary and its functions are read through dynamic SQL in the helpers, so a missing one
-- fails its own line instead of stopping the file.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Olive owns Key Pro (New York, since 2025-11); Ann and Dan are its techs; job types Lockout and
-- Rekey. Bob owns Bob Locks (Chicago).
create function pg_temp.id(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000177' || n)::uuid
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550017700', now()),
  (pg_temp.id('a01'), '+15550017701', now()),
  (pg_temp.id('a03'), '+15550017703', now()),
  (pg_temp.id('b00'), '+15550017710', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550017700', 'Olive'),
  (pg_temp.id('a01'), '+15550017701', 'Ann'),
  (pg_temp.id('a03'), '+15550017703', 'Dan'),
  (pg_temp.id('b00'), '+15550017710', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent, created_at) values
  (pg_temp.id('0a0'), 'Key Pro', 'America/New_York', 40, '2025-11-15 15:00Z'),
  (pg_temp.id('0b0'), 'Bob Locks', 'America/Chicago', 35, '2026-01-10 15:00Z');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('0a0'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('0a0'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('0b0'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a0'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('0b0'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('0a0'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('0a0'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('0a0'), pg_temp.id('a01'), pg_temp.id('ae0'), true),
  (pg_temp.id('0a0'), pg_temp.id('a03'), pg_temp.id('ae0'), true),
  (pg_temp.id('0b0'), pg_temp.id('b00'), pg_temp.id('bd0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('0a0'), 'car_lockout', 'Lockout', 'car', 30),
  (pg_temp.id('e02'), pg_temp.id('0a0'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e03'), pg_temp.id('0b0'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('0a0'), '+15551117701', 'Carla', '1 Main St', 9),
  (pg_temp.id('f03'), pg_temp.id('0b0'), '+15553337701', null, null, 1);

-- Fixture helpers, as the database owner. A closed job walks the legal order first.
create function pg_temp.new_job(n text, job_type text, business text default '0a0') returns void
language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  values (pg_temp.id(new_job.n), pg_temp.id(new_job.business),
          pg_temp.id(case new_job.business when '0a0' then 'f01' else 'f03' end),
          pg_temp.id(new_job.job_type), '1 Main St',
          pg_temp.id(case new_job.business when '0a0' then 'a00' else 'b00' end), '2025-11-15 16:00Z')
$$;

create function pg_temp.done(n text, tech text, amount bigint, tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = done.tech_share, business_share_cents = done.amount - done.tech_share,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where id = pg_temp.id(done.n);
end
$$;

-- tech null: canceled before any tech took it.
create function pg_temp.canceled(n text, tech text, closed timestamptz) returns void language plpgsql as $$
begin
  if canceled.tech is not null then
    update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(canceled.tech) where id = pg_temp.id(canceled.n);
  end if;
  update jobs.jobs set status = 'canceled', closed_at = canceled.closed, closed_by = pg_temp.id('a00'),
         cancel_reason = 'Customer called off'
   where id = pg_temp.id(canceled.n);
end
$$;

create function pg_temp.part(n text, line int, cents bigint, paid_by text) returns void language sql as $$
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  select j.business_id, j.id, part.line, 'Part ' || part.line, 1, part.cents, part.paid_by
    from jobs.jobs j where j.id = pg_temp.id(part.n)
$$;

-- One summary row as jsonb (counts and cents only), null when there is none or no table.
create function pg_temp.row_of(month date, tech text, job_type text, business text default '0a0')
returns jsonb language plpgsql as $$
declare
  found_row jsonb;
begin
  execute $q$select jsonb_build_object('jobs_done', s.jobs_done, 'jobs_canceled', s.jobs_canceled,
                'revenue_cents', s.revenue_cents, 'tech_share_cents', s.tech_share_cents,
                'business_share_cents', s.business_share_cents,
                'parts_business_cents', s.parts_business_cents, 'parts_tech_cents', s.parts_tech_cents)
               from analytics.monthly_stats s
              where s.business_id = $1 and s.month = $2 and s.tech_id is not distinct from $3
                and s.job_type_id = $4$q$
    into found_row
    using pg_temp.id(row_of.business), row_of.month,
          case when row_of.tech is null then null else pg_temp.id(row_of.tech) end, pg_temp.id(row_of.job_type);
  return found_row;
exception when undefined_table or undefined_column then
  return null;
end
$$;

create function pg_temp.zero_row() returns jsonb language sql as $$
  select '{"jobs_done": 0, "jobs_canceled": 0, "revenue_cents": 0, "tech_share_cents": 0,
           "business_share_cents": 0, "parts_business_cents": 0, "parts_tech_cents": 0}'::jsonb
$$;

-- Summary rows of a business (null: no table).
create function pg_temp.row_count(business text) returns int language plpgsql as $$
declare
  n int;
begin
  execute 'select count(*)::int from analytics.monthly_stats where business_id = $1'
    into n using pg_temp.id(row_count.business);
  return n;
exception when undefined_table then
  return null;
end
$$;

-- Where every summary row physically is, with its values: any write moves a row (new ctid).
create function pg_temp.snapshot() returns text language plpgsql as $$
declare
  s text;
begin
  execute $q$select coalesce(string_agg(format('%s %s', s.ctid, to_jsonb(s)), ',' order by s.id), 'empty')
               from analytics.monthly_stats s$q$ into s;
  return s;
exception when undefined_table then
  return null;
end
$$;

-- Runs a statement; null when it worked, else its SQLSTATE.
create function pg_temp.try(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

-- Runs a statement that answers jsonb; null when it failed.
create function pg_temp.answer_of(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return answer;
exception when others then
  return null;
end
$$;

-- The live sums of a business by (month in its time zone, tech, job type), from the jobs door.
create function pg_temp.live_rows(business text)
returns table (month date, tech_id uuid, job_type_id uuid, jobs_done bigint, jobs_canceled bigint,
               revenue_cents bigint, tech_share_cents bigint, business_share_cents bigint,
               parts_business_cents bigint, parts_tech_cents bigint)
language plpgsql as $$
begin
  return query execute $q$
    select date_trunc('month', c.closed_at at time zone identity.business_time_zone($1))::date,
           c.tech_id, c.job_type_id,
           count(*) filter (where c.status = 'done'), count(*) filter (where c.status = 'canceled'),
           coalesce(sum(c.amount_cents) filter (where c.status = 'done'), 0)::bigint,
           coalesce(sum(c.tech_share_cents) filter (where c.status = 'done'), 0)::bigint,
           coalesce(sum(c.business_share_cents) filter (where c.status = 'done'), 0)::bigint,
           coalesce(sum(c.parts_business_cents) filter (where c.status = 'done'), 0)::bigint,
           coalesce(sum(c.parts_tech_cents) filter (where c.status = 'done'), 0)::bigint
      from jobs.closed_rows_in($1, '2000-01-01Z', '2100-01-01Z') c
     group by 1, 2, 3$q$ using pg_temp.id(live_rows.business);
end
$$;

-- Keys where the summary differs from the live sums (a row of zeros equals no live row). Null
-- when the table or the door is missing, or the business has no closed job (nothing compared).
create function pg_temp.drift(business text) returns int language plpgsql as $$
declare
  n int;
begin
  if not exists (select 1 from pg_temp.live_rows(drift.business)) then
    return null;
  end if;
  execute $q$
    with stats as (
      select s.month, s.tech_id, s.job_type_id, s.jobs_done::bigint as jobs_done,
             s.jobs_canceled::bigint as jobs_canceled, s.revenue_cents, s.tech_share_cents,
             s.business_share_cents, s.parts_business_cents, s.parts_tech_cents
        from analytics.monthly_stats s where s.business_id = $1
    ), live as (select * from pg_temp.live_rows($2))
    select count(*)::int
      from stats full join live
        on live.month = stats.month and live.tech_id is not distinct from stats.tech_id
       and live.job_type_id = stats.job_type_id
     where (coalesce(stats.jobs_done, 0), coalesce(stats.jobs_canceled, 0), coalesce(stats.revenue_cents, 0),
            coalesce(stats.tech_share_cents, 0), coalesce(stats.business_share_cents, 0),
            coalesce(stats.parts_business_cents, 0), coalesce(stats.parts_tech_cents, 0))
           is distinct from
           (coalesce(live.jobs_done, 0), coalesce(live.jobs_canceled, 0), coalesce(live.revenue_cents, 0),
            coalesce(live.tech_share_cents, 0), coalesce(live.business_share_cents, 0),
            coalesce(live.parts_business_cents, 0), coalesce(live.parts_tech_cents, 0))$q$
    into n using pg_temp.id(drift.business), drift.business;
  return n;
exception when undefined_table or undefined_function or undefined_column then
  return null;
end
$$;

-- The live numbers of one Key Pro month (yyyy-mm) by its time zone, for the whole business or a tech.
create function pg_temp.live(month text, tech text default null) returns jsonb language sql as $$
  select analytics.numbers_of(pg_temp.id('0a0'),
           to_date(live.month, 'YYYY-MM')::timestamp at time zone identity.business_time_zone(pg_temp.id('0a0')),
           (to_date(live.month, 'YYYY-MM') + interval '1 month')::timestamp
             at time zone identity.business_time_zone(pg_temp.id('0a0')),
           case when live.tech is null then null else pg_temp.id(live.tech) end)
$$;

grant usage on schema extensions to jovi_api;

-- Answers read as the API, kept for checks as the owner.
create temp table answers (name text primary key, answer jsonb);
grant select, insert on answers to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Kept up to date ----------------------------------------------------------------------------------

-- July (New York): c01 Ann Lockout done at 23:30 on Jul 31 in New York.
select pg_temp.new_job('c01', 'e01');
select pg_temp.done('c01', 'a01', 20000, 8000, '2026-08-01 03:30Z');
select ok(pg_temp.row_count('0a0') = 1
          and pg_temp.row_of('2026-07-01', 'a01', 'e01')
              = pg_temp.zero_row() || '{"jobs_done": 1, "revenue_cents": 20000, "tech_share_cents": 8000, "business_share_cents": 12000}',
  'Given Key Pro with no closed job, when Ann''s Lockout job of 20000 cents (tech share 8000, business share 12000) closes done at 2026-08-01 03:30Z, then `analytics.monthly_stats` has one Key Pro row for month 2026-07-01 (New York), Ann, Lockout with `jobs_done` 1, `revenue_cents` 20000, `tech_share_cents` 8000, `business_share_cents` 12000');

select pg_temp.part('c01', 1, 1000, 'business');
select pg_temp.part('c01', 2, 500, 'tech');
select is(jsonb_build_array(pg_temp.row_of('2026-07-01', 'a01', 'e01') -> 'parts_business_cents',
                            pg_temp.row_of('2026-07-01', 'a01', 'e01') -> 'parts_tech_cents'),
  '[1000, 500]'::jsonb,
  'Given that job, when its part lines are written (1000 cents paid by the business, 500 by the tech), then the row has `parts_business_cents` 1000 and `parts_tech_cents` 500');

-- June: c02, c03 Ann Lockout done; c04 Ann Rekey canceled; c05, c06 Lockout canceled untaken.
select pg_temp.new_job(n, 'e01') from unnest(array['c02', 'c03', 'c05', 'c06']) n;
select pg_temp.new_job('c04', 'e02');
select pg_temp.done('c02', 'a01', 5000, 2000, '2026-06-10 15:00Z');
select pg_temp.done('c03', 'a01', 7000, 2800, '2026-06-20 15:00Z');
select is(pg_temp.row_of('2026-06-01', 'a01', 'e01'),
  pg_temp.zero_row() || '{"jobs_done": 2, "revenue_cents": 12000, "tech_share_cents": 4800, "business_share_cents": 7200}',
  'Given two done Lockout jobs of Ann closed in the same month, then one row holds both (`jobs_done` 2, cents added)');

select pg_temp.canceled('c04', 'a01', '2026-06-12 15:00Z');
select is(pg_temp.row_of('2026-06-01', 'a01', 'e02'), pg_temp.zero_row() || '{"jobs_canceled": 1}',
  'Given a Rekey job of Ann canceled in the month, then the Ann, Rekey row has `jobs_canceled` 1 and 0 in every cents column');

select pg_temp.canceled('c05', null, '2026-06-14 15:00Z');
select pg_temp.canceled('c06', null, '2026-06-15 15:00Z');
select is(pg_temp.row_of('2026-06-01', null, 'e01'), pg_temp.zero_row() || '{"jobs_canceled": 2}',
  'Given two Lockout jobs canceled before any tech took them, then one row with `tech_id` null holds both (`jobs_canceled` 2)');

-- September: c07 Dan Lockout done, then the owner corrects it through the API.
select pg_temp.new_job('c07', 'e01');
select pg_temp.done('c07', 'a03', 10000, 4000, '2026-09-10 15:00Z');
select pg_temp.as_caller('a00');
insert into answers
  select 'correction', jobs.correct_amount(pg_temp.id('0a0'), pg_temp.id('c07'),
    '{"amount_cents": 15000, "tech_share_cents": 6000, "business_share_cents": 9000, "balance_change_cents": -9000, "reason": "Price fixed"}');
reset role;
select is(pg_temp.row_of('2026-09-01', 'a03', 'e01'),
  pg_temp.zero_row() || '{"jobs_done": 1, "revenue_cents": 15000, "tech_share_cents": 6000, "business_share_cents": 9000}',
  'Given a done job, when the owner corrects its amount through `jobs.correct_amount`, then its row''s `revenue_cents`, `tech_share_cents` and `business_share_cents` hold the corrected values and `jobs_done` stays 1');

-- October: c08 Ann Rekey done, deleted, restored.
select pg_temp.new_job('c08', 'e02');
select pg_temp.done('c08', 'a01', 3000, 1200, '2026-10-10 15:00Z');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c08');
insert into answers select 'deleted', pg_temp.row_of('2026-10-01', 'a01', 'e02');
update jobs.jobs set deleted_at = null where id = pg_temp.id('c08');
select ok((select answer from answers where name = 'deleted') = pg_temp.zero_row()
          and pg_temp.row_of('2026-10-01', 'a01', 'e02')
              = pg_temp.zero_row() || '{"jobs_done": 1, "revenue_cents": 3000, "tech_share_cents": 1200, "business_share_cents": 1800}',
  'Given a closed job, when it is soft deleted, then its row is back to 0 (kept, not deleted); when it is restored, then the row counts it again');

-- Open jobs: c09 walks new, offered, accepted, on the way, arrived; c0a is only created.
insert into answers select 'before open moves', to_jsonb(pg_temp.snapshot());
select pg_temp.new_job('c09', 'e01');
select pg_temp.new_job('c0a', 'e02');
update jobs.jobs set status = 'offered' where id = pg_temp.id('c09');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01') where id = pg_temp.id('c09');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.id('c09');
update jobs.jobs set status = 'arrived' where id = pg_temp.id('c09');
select ok((select answer #>> '{}' from answers where name = 'before open moves') is not null
          and (select answer #>> '{}' from answers where name = 'before open moves') = pg_temp.snapshot(),
  'Given open jobs (new, offered, accepted, on the way, arrived), when they are created, offered, accepted or moved, then no `monthly_stats` row is written or changed');

-- c0b Dan Rekey done at 00:30 on Aug 1 in New York (23:30 on Jul 31 in Chicago).
select pg_temp.new_job('c0b', 'e02');
select pg_temp.done('c0b', 'a03', 4000, 1600, '2026-08-01 04:30Z');
update identity.businesses set time_zone = 'America/Chicago' where id = pg_temp.id('0a0');
select ok(pg_temp.row_of('2026-07-01', 'a01', 'e01') ->> 'jobs_done' = '1'
          and pg_temp.row_of('2026-07-01', 'a03', 'e02') ->> 'jobs_done' = '1'
          and pg_temp.row_of('2026-08-01', 'a03', 'e02') = pg_temp.zero_row(),
  'Given Key Pro jobs closed done at 2026-08-01 03:30Z and 04:30Z (July and August in New York), when the owner changes the time zone to America/Chicago, then both count in month 2026-07-01 and the August row is 0');
update identity.businesses set time_zone = 'America/New_York' where id = pg_temp.id('0a0');

-- March: c10 Ann Lockout done with a part, c11 Dan Rekey canceled, written with every trigger off.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, number,
                       status, tech_id, amount_cents, payment_method, paid_to, tech_percent,
                       tech_share_cents, business_share_cents, closed_at, closed_by, cancel_reason,
                       duration_minutes)
values (pg_temp.id('c10'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00'),
        '2026-03-01 12:00Z', 9101, 'done', pg_temp.id('a01'), 9000, 'cash', 'tech', 40, 3600, 5400,
        '2026-03-10 15:00Z', pg_temp.id('a01'), null, 30),
       (pg_temp.id('c11'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e02'), '1 Main St', pg_temp.id('a00'),
        '2026-03-01 12:00Z', 9102, 'canceled', pg_temp.id('a03'), null, null, null, null,
        null, null, '2026-03-12 15:00Z', pg_temp.id('a00'), 'Customer called off', 60);
select pg_temp.part('c10', 1, 250, 'business');
set local session_replication_role = origin;
select pg_temp.try($$select analytics.rebuild_monthly_stats(pg_temp.id('0a0'))$$);
select ok(pg_temp.drift('0a0') = 0
          and pg_temp.row_of('2026-03-01', 'a01', 'e01') ->> 'jobs_done' = '1'
          and pg_temp.row_of('2026-03-01', 'a03', 'e02') ->> 'jobs_canceled' = '1',
  'Given closed jobs written with the summary triggers off, when `analytics.rebuild_monthly_stats(business)` runs (as the migration''s backfill does), then every row equals the live sums of its month, tech and type');

-- Bob Locks: cb1 Bob Rekey done in June (Chicago).
select pg_temp.new_job('cb1', 'e03', '0b0');
select pg_temp.done('cb1', 'b00', 2500, 0, '2026-06-15 15:00Z');
select ok(pg_temp.drift('0a0') = 0 and pg_temp.drift('0b0') = 0
          and pg_temp.row_count('0b0') > 0
          and pg_temp.answer_of($$select to_jsonb(count(*)) from analytics.monthly_stats s
                                    join jobs.job_types t on t.id = s.job_type_id
                                   where t.business_id <> s.business_id$$) = '0'::jsonb,
  'Given closed jobs of Key Pro and Bob Locks, then each business''s rows hold only its own jobs');

-- Insights read it ---------------------------------------------------------------------------------

-- July: c01 Ann done with parts, c12 Dan Lockout canceled. August: c0b Dan Rekey done (parts
-- added below), c13 Ann Lockout canceled. So August has one row with revenue.
select pg_temp.new_job('c12', 'e01');
select pg_temp.new_job('c13', 'e01');
select pg_temp.canceled('c12', 'a03', '2026-07-10 15:00Z');
select pg_temp.canceled('c13', 'a01', '2026-08-20 15:00Z');
select pg_temp.part('c0b', 1, 400, 'tech');
select pg_temp.part('c0b', 2, 300, 'business');

select pg_temp.as_caller('a00');
insert into answers select 'owner 2026-08', analytics.month_numbers(pg_temp.id('0a0'), '2026-08');
reset role;
select is((select answer -> 'current' || jsonb_build_object('previous', answer -> 'previous')
             from answers where name = 'owner 2026-08'),
  pg_temp.live('2026-08') || jsonb_build_object('previous', pg_temp.live('2026-07')),
  'Given Key Pro jobs done and canceled in July and August with parts, when the owner reads `analytics.month_numbers` for 2026-08, then `current` and `previous` equal the live sums of August and July');

select pg_temp.as_caller('a01');
insert into answers select 'Ann 2026-08', analytics.month_numbers(pg_temp.id('0a0'), '2026-08');
reset role;
select ok((select answer -> 'current' = pg_temp.live('2026-08', 'a01')
                  and answer -> 'previous' = pg_temp.live('2026-07', 'a01')
                  and answer #> '{previous,earnings_cents}' <> 'null'::jsonb
                  and answer #> '{current,business_profit_cents}' = 'null'::jsonb
             from answers where name = 'Ann 2026-08'),
  'Given the same jobs, when Ann (a tech) reads `analytics.month_numbers` for 2026-08, then `current` and `previous` equal the live sums of her own jobs only (`earnings_cents` hers, `business_profit_cents` null)');

insert into answers select 'August row before', pg_temp.row_of('2026-08-01', 'a03', 'e02');
select pg_temp.try($$update analytics.monthly_stats set revenue_cents = 99900
                      where business_id = pg_temp.id('0a0') and month = '2026-08-01'
                        and tech_id = pg_temp.id('a03') and job_type_id = pg_temp.id('e02')$$);
select pg_temp.as_caller('a00');
insert into answers select 'owner 2026-08 by hand', analytics.month_numbers(pg_temp.id('0a0'), '2026-08');
reset role;
select is((select answer #> '{current,revenue_cents}' from answers where name = 'owner 2026-08 by hand'),
  '99900'::jsonb,
  'Given a Key Pro August row changed by hand to 99900 `revenue_cents`, when the owner reads `analytics.month_numbers` for 2026-08, then `current.revenue_cents` is 99900 (the read comes from the summary)');
-- Put the row back as it was, so the summary equals the live sums again.
select pg_temp.try(format($$update analytics.monthly_stats set revenue_cents = %s
                             where business_id = pg_temp.id('0a0') and month = '2026-08-01'
                               and tech_id = pg_temp.id('a03') and job_type_id = pg_temp.id('e02')$$,
                          (select answer ->> 'revenue_cents' from answers where name = 'August row before')));

-- April: Dan Rekey done 10000, 10000, 10001 and one canceled. May: Ann Lockout done for 0 cents
-- with 700 cents of parts paid by the business.
select pg_temp.new_job(n, 'e02') from unnest(array['c14', 'c15', 'c16', 'c17']) n;
select pg_temp.done('c14', 'a03', 10000, 4000, '2026-04-10 15:00Z');
select pg_temp.done('c15', 'a03', 10000, 4000, '2026-04-11 15:00Z');
select pg_temp.done('c16', 'a03', 10001, 4000, '2026-04-12 15:00Z');
select pg_temp.canceled('c17', 'a03', '2026-04-13 15:00Z');
select pg_temp.new_job('c18', 'e01');
select pg_temp.done('c18', 'a01', 0, 0, '2026-05-10 15:00Z');
select pg_temp.part('c18', 1, 700, 'business');

select pg_temp.as_caller('a00');
insert into answers select 'history', analytics.history_months(pg_temp.id('0a0'));
insert into answers select 'owner 2026-04', analytics.month_numbers(pg_temp.id('0a0'), '2026-04');
insert into answers select 'owner 2026-05', analytics.month_numbers(pg_temp.id('0a0'), '2026-05');
reset role;
select ok((select count(*) from answers a, jsonb_array_elements(a.answer -> 'months') m
            where a.name = 'history'
              and m - 'month' - 'settlement' - 'imported_jobs'
                  is distinct from pg_temp.live(m ->> 'month') - 'jobs_canceled' - 'cancel_rate_basis_points') = 0
          and (select count(*) from answers a, jsonb_array_elements(a.answer -> 'months') m
                where a.name = 'history' and (m ->> 'jobs_done')::int > 0) >= 3
          and (select m - 'month' - 'settlement' - 'imported_jobs' from answers a, jsonb_array_elements(a.answer -> 'months') m
                where a.name = 'history' and m ->> 'month' = '2026-01')
              = '{"revenue_cents": 0, "jobs_done": 0, "average_cents": null, "business_profit_cents": 0, "earnings_cents": null}'::jsonb,
  'Given Key Pro jobs in three months, when the owner reads `analytics.history_months`, then each month''s `revenue_cents`, `jobs_done`, `average_cents`, `business_profit_cents` and `earnings_cents` equal the live sums of that month, and a month with no job answers 0 and null average');

select is((select jsonb_build_object('average_cents', answer #> '{current,average_cents}',
                                     'cancel_rate_basis_points', answer #> '{current,cancel_rate_basis_points}')
             from answers where name = 'owner 2026-04'),
  '{"average_cents": 10000, "cancel_rate_basis_points": 2500}'::jsonb,
  'Given done jobs of 10000, 10000 and 10001 cents and 1 canceled, when the owner reads the month, then `average_cents` is 10000 and `cancel_rate_basis_points` 2500, rounded as `analytics.numbers_of` does');

select ok((select answer #> '{current,jobs_done}' = '1'::jsonb
                  and answer #> '{current,revenue_cents}' = '0'::jsonb
                  and (answer #>> '{current,business_profit_cents}')::bigint < 0
                  and answer -> 'current' = pg_temp.live('2026-05')
             from answers where name = 'owner 2026-05'),
  'Given a done job of 0 cents with business-paid parts above the business share, when the owner reads the month, then `jobs_done` counts it, `revenue_cents` is 0 and `business_profit_cents` is negative, as the live sum');

-- Nightly check ------------------------------------------------------------------------------------

insert into answers select 'before check', to_jsonb(pg_temp.snapshot());
insert into answers select 'check in step', pg_temp.answer_of('select analytics.check_monthly_stats()');
select ok(pg_temp.drift('0a0') = 0 and pg_temp.drift('0b0') = 0
          and (select answer from answers where name = 'check in step')
              = jsonb_build_object('businesses_checked', (select count(*) from identity.businesses), 'drifted_months', 0)
          and (select answer #>> '{}' from answers where name = 'before check') = pg_temp.snapshot(),
  'Given every row equals the live sums, when `analytics.check_monthly_stats()` runs, then it answers `drifted_months` 0 and the number of businesses in `businesses_checked`, and changes no row');

select pg_temp.try($$update analytics.monthly_stats set revenue_cents = revenue_cents + 1
                      where business_id = pg_temp.id('0a0') and month = '2026-07-01'
                        and tech_id = pg_temp.id('a01') and job_type_id = pg_temp.id('e01')$$);
select pg_temp.try($$update analytics.monthly_stats
                        set jobs_done = 0, jobs_canceled = 0, revenue_cents = 0, tech_share_cents = 0,
                            business_share_cents = 0, parts_business_cents = 0, parts_tech_cents = 0
                      where business_id = pg_temp.id('0b0') and month = '2026-06-01'$$);
insert into answers select 'check drift', pg_temp.answer_of('select analytics.check_monthly_stats()');
select ok((select answer -> 'drifted_months' from answers where name = 'check drift') = '2'::jsonb
          and pg_temp.drift('0a0') = 0 and pg_temp.drift('0b0') = 0,
  'Given a Key Pro July row changed by hand and a Bob Locks June row set to 0 while a job is done there, when the check runs, then it answers `drifted_months` 2 and both months equal the live sums after it');

select is(pg_temp.answer_of('select analytics.check_monthly_stats()') -> 'drifted_months', '0'::jsonb,
  'Given the check just fixed drift, when it runs again, then it answers `drifted_months` 0');

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'check-monthly-stats'$$,
  $$values ('check-monthly-stats', '53 4 * * *', 'select analytics.check_monthly_stats()')$$,
  'Given the migrations ran, when `cron.job` is read, then exactly one job `check-monthly-stats` runs `select analytics.check_monthly_stats()` on schedule `53 4 * * *`');

-- Permissions --------------------------------------------------------------------------------------

-- Each function must exist: a role without schema usage gets 42501 even for a missing one.
create function pg_temp.refused_everywhere() returns text[] language plpgsql as $$
declare
  calls text[] := array[
    'analytics.check_monthly_stats()|select analytics.check_monthly_stats()',
    format('analytics.rebuild_monthly_stats(uuid)|select analytics.rebuild_monthly_stats(%L)', pg_temp.id('0a0')),
    format('analytics.refresh_monthly_stats(uuid,date)|select analytics.refresh_monthly_stats(%L, %L)',
           pg_temp.id('0a0'), '2026-07-01'),
    format('analytics.stats_numbers(uuid,date,uuid)|select analytics.stats_numbers(%L, %L, null)',
           pg_temp.id('0a0'), '2026-07-01'),
    format('jobs.closed_rows_in(uuid,timestamptz,timestamptz)|select * from jobs.closed_rows_in(%L, %L, %L)',
           pg_temp.id('0a0'), '2026-07-01Z', '2026-08-01Z'),
    format('jobs.closed_at_of(uuid,uuid)|select jobs.closed_at_of(%L, %L)', pg_temp.id('0a0'), pg_temp.id('0a0'))];
  call text;
  who text;
  state text;
  wrong text[] := '{}';
begin
  foreach call in array calls loop
    if to_regprocedure(split_part(call, '|', 1)) is null then
      wrong := wrong || (split_part(call, '|', 1) || ' missing');
      continue;
    end if;
    foreach who in array array['authenticated', 'anon', 'service_role', 'jovi_api'] loop
      perform set_config('request.jwt.claims',
        case who when 'anon' then '' else json_build_object('sub', pg_temp.id('a00'), 'role', who)::text end, true);
      execute format('set local role %I', who);
      begin
        execute split_part(call, '|', 2);
        state := 'ran';
      exception when others then
        state := sqlstate;
      end;
      reset role;
      if state <> '42501' then
        wrong := wrong || format('%s as %s: %s', split_part(call, '|', 1), who, state);
      end if;
    end loop;
  end loop;
  return wrong;
end
$$;
select is(pg_temp.refused_everywhere(), '{}'::text[],
  'Given a signed-in user, anon, `service_role` or the API role `jovi_api`, when they run `analytics.check_monthly_stats`, `analytics.rebuild_monthly_stats`, `analytics.refresh_monthly_stats`, `analytics.stats_numbers` or `jobs.closed_rows_in`, then it is refused (42501)');

-- Schema -------------------------------------------------------------------------------------------

select ok(coalesce(
  (select c.relrowsecurity
          and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
          and not exists (select 1 from unnest(array['authenticated', 'anon', 'service_role', 'jovi_api']) r
                           where has_any_column_privilege(r, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
                              or has_table_privilege(r, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'))
     from pg_class c where c.oid = to_regclass('analytics.monthly_stats')), false),
  'Given the migration ran, then `analytics.monthly_stats` has RLS on, no policy and no table grant to `authenticated`, `anon`, `service_role` or `jovi_api`');

select * from finish();
rollback;
