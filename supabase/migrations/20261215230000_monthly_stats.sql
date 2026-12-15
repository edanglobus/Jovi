-- B177: analytics.monthly_stats, the month summary (product spec 8 and F9). One row per business,
-- month (business time zone), tech and job type, kept exact by triggers in the same transaction
-- as the change, read by analytics.month_numbers and analytics.history_months, and checked each
-- night against live sums. Spec: agent-os/specs/2026-12-15-2115-monthly-stats

-- Derived data: counts and cents of closed jobs, no person. No audit trigger and no deleted_at
-- (standards/database/audit-and-delete.md): a key with nothing left is set to 0, never deleted.
-- RLS on, no policy, no grant: only the definer functions below read or write it.
create table analytics.monthly_stats (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- First day of the month in the business time zone.
  month date not null check (extract(day from month) = 1),
  -- Null: closed with no tech (canceled before anyone took it). No FK on tech_id or job_type_id:
  -- copies of the job row's own checked values.
  tech_id uuid,
  job_type_id uuid not null,
  jobs_done integer not null check (jobs_done >= 0),
  jobs_canceled integer not null check (jobs_canceled >= 0),
  -- Done jobs only.
  revenue_cents bigint not null,
  tech_share_cents bigint not null,
  business_share_cents bigint not null,
  parts_business_cents bigint not null,
  parts_tech_cents bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- The key, and the month read (business, month, then tech).
create unique index monthly_stats_key on analytics.monthly_stats
  (business_id, month, tech_id, job_type_id) nulls not distinct;

alter table analytics.monthly_stats enable row level security;
revoke all on analytics.monthly_stats from public, anon, authenticated, service_role, jovi_api;

create trigger set_updated_at before update on analytics.monthly_stats
  for each row execute function platform.set_updated_at();

-- The jobs door for the summary: closed (done or canceled), live rows with closed_at in
-- [from, to), plus their parts. jobs.closed_in below now selects from it, so the tiles and the
-- summary can't disagree. Granted to no one; only definer functions call it.
create function jobs.closed_rows_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, closed_at timestamptz, tech_id uuid, job_type_id uuid,
               amount_cents bigint, tech_share_cents bigint, business_share_cents bigint,
               parts_business_cents bigint, parts_tech_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.status, j.closed_at, j.tech_id, j.job_type_id, j.amount_cents, j.tech_share_cents,
         j.business_share_cents,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'business'), 0)::bigint,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0)::bigint
    from jobs.jobs j
   where j.business_id = closed_rows_in.business and j.deleted_at is null
     and j.status in ('done', 'canceled')
     and j.closed_at >= closed_rows_in.from_at and j.closed_at < closed_rows_in.to_at
$$;

revoke execute on function jobs.closed_rows_in(uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- Same signature and rows as 20261214203500_month_numbers.sql; one filter to keep, in
-- closed_rows_in. create or replace keeps its grants.
create or replace function jobs.closed_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, tech_id uuid, amount_cents bigint, tech_share_cents bigint,
               business_share_cents bigint, parts_business_cents bigint, parts_tech_cents bigint)
language sql stable set search_path = '' as $$
  select c.id, c.status, c.tech_id, c.amount_cents, c.tech_share_cents, c.business_share_cents,
         c.parts_business_cents, c.parts_tech_cents
    from jobs.closed_rows_in(closed_in.business, closed_in.from_at, closed_in.to_at) c
$$;

-- When a job closed, for the parts trigger: closed_at of a done or canceled job, else null. The
-- analytics side reads jobs only through jobs.* functions. Granted to no one.
create function jobs.closed_at_of(business uuid, job uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select j.closed_at from jobs.jobs j
   where j.business_id = closed_at_of.business and j.id = closed_at_of.job
     and j.status in ('done', 'canceled')
$$;

revoke execute on function jobs.closed_at_of(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Recounts one month of one business from live sums: upserts each (tech, type) that has closed
-- jobs and sets every other row of that month to 0. A recount, not a delta, so an old mistake is
-- never carried forward. The advisory lock makes two closes in one month at once wait for each
-- other; each statement below then sees the other's committed rows. Rows that already hold the
-- right numbers are not written. Callers that lock more than one month take them in (business,
-- month) order, so two transactions never wait on each other in a circle (deadlock).
create function analytics.refresh_monthly_stats(business uuid, month date) returns void
language plpgsql security definer set search_path = '' as $$
-- Column names (month) win over the parameter of the same name; the parameter is always qualified.
#variable_conflict use_column
declare
  zone text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('analytics.monthly_stats ' || refresh_monthly_stats.business::text),
    refresh_monthly_stats.month - date '2000-01-01');
  zone := identity.business_time_zone(refresh_monthly_stats.business);

  insert into analytics.monthly_stats as s (business_id, month, tech_id, job_type_id, jobs_done, jobs_canceled,
         revenue_cents, tech_share_cents, business_share_cents, parts_business_cents, parts_tech_cents)
  select refresh_monthly_stats.business, refresh_monthly_stats.month, c.tech_id, c.job_type_id,
         count(*) filter (where c.status = 'done'),
         count(*) filter (where c.status = 'canceled'),
         coalesce(sum(c.amount_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.tech_share_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.business_share_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.parts_business_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.parts_tech_cents) filter (where c.status = 'done'), 0)
    from jobs.closed_rows_in(refresh_monthly_stats.business,
           refresh_monthly_stats.month::timestamp at time zone zone,
           (refresh_monthly_stats.month + interval '1 month')::timestamp at time zone zone) c
   group by c.tech_id, c.job_type_id
  on conflict (business_id, month, tech_id, job_type_id) do update
     set jobs_done = excluded.jobs_done, jobs_canceled = excluded.jobs_canceled,
         revenue_cents = excluded.revenue_cents, tech_share_cents = excluded.tech_share_cents,
         business_share_cents = excluded.business_share_cents,
         parts_business_cents = excluded.parts_business_cents, parts_tech_cents = excluded.parts_tech_cents
   where (s.jobs_done, s.jobs_canceled, s.revenue_cents, s.tech_share_cents, s.business_share_cents,
          s.parts_business_cents, s.parts_tech_cents)
         is distinct from
         (excluded.jobs_done, excluded.jobs_canceled, excluded.revenue_cents, excluded.tech_share_cents,
          excluded.business_share_cents, excluded.parts_business_cents, excluded.parts_tech_cents);

  update analytics.monthly_stats s
     set jobs_done = 0, jobs_canceled = 0, revenue_cents = 0, tech_share_cents = 0,
         business_share_cents = 0, parts_business_cents = 0, parts_tech_cents = 0
   where s.business_id = refresh_monthly_stats.business and s.month = refresh_monthly_stats.month
     and (s.jobs_done, s.jobs_canceled, s.revenue_cents, s.tech_share_cents, s.business_share_cents,
          s.parts_business_cents, s.parts_tech_cents) <> (0, 0, 0, 0, 0, 0, 0)
     and not exists (
       select 1 from jobs.closed_rows_in(refresh_monthly_stats.business,
                       refresh_monthly_stats.month::timestamp at time zone zone,
                       (refresh_monthly_stats.month + interval '1 month')::timestamp at time zone zone) c
        where c.tech_id is not distinct from s.tech_id and c.job_type_id = s.job_type_id);
end
$$;

revoke execute on function analytics.refresh_monthly_stats(uuid, date)
  from public, anon, authenticated, service_role, jovi_api;

-- Refreshes every month of a business that has a closed job or a row. The backfill below and a
-- time zone change run it.
create function analytics.rebuild_monthly_stats(business uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
begin
  zone := identity.business_time_zone(rebuild_monthly_stats.business);
  for first_day in
    select date_trunc('month', c.closed_at at time zone zone)::date
      from jobs.closed_rows_in(rebuild_monthly_stats.business, '-infinity', 'infinity') c
    union
    select s.month from analytics.monthly_stats s where s.business_id = rebuild_monthly_stats.business
    order by 1
  loop
    perform analytics.refresh_monthly_stats(rebuild_monthly_stats.business, first_day);
  end loop;
end
$$;

revoke execute on function analytics.rebuild_monthly_stats(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Trigger on jobs.jobs: refreshes the old and the new month of a closed (done or canceled) row.
-- Why per row: a recount of the whole month per row makes a bulk import O(n^2) in one month; an
-- import should disable these triggers and call rebuild_monthly_stats once (shape.md, Risks).
create function analytics.job_changed_monthly_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  months jsonb := '[]';
  key record;
begin
  if tg_op in ('UPDATE', 'DELETE') and old.status in ('done', 'canceled') and old.closed_at is not null then
    months := months || jsonb_build_object('business', old.business_id,
      'month', date_trunc('month', old.closed_at at time zone identity.business_time_zone(old.business_id))::date);
  end if;
  if tg_op in ('UPDATE', 'INSERT') and new.status in ('done', 'canceled') and new.closed_at is not null then
    months := months || jsonb_build_object('business', new.business_id,
      'month', date_trunc('month', new.closed_at at time zone identity.business_time_zone(new.business_id))::date);
  end if;
  -- Why ordered: locks in a fixed (business, month) order, so no deadlock with another close.
  for key in
    select distinct (m ->> 'business')::uuid as business_id, (m ->> 'month')::date as month
      from jsonb_array_elements(months) m
     order by 1, 2
  loop
    perform analytics.refresh_monthly_stats(key.business_id, key.month);
  end loop;
  return null;
end
$$;

revoke execute on function analytics.job_changed_monthly_stats()
  from public, anon, authenticated, service_role, jovi_api;

create trigger monthly_stats_insert after insert on jobs.jobs
  for each row when (new.status in ('done', 'canceled'))
  execute function analytics.job_changed_monthly_stats();
create trigger monthly_stats_update
  after update of business_id, status, closed_at, deleted_at, tech_id, job_type_id, amount_cents,
                  tech_share_cents, business_share_cents
  on jobs.jobs
  for each row when ((old.status in ('done', 'canceled') or new.status in ('done', 'canceled'))
                     and (old.business_id, old.status, old.closed_at, old.deleted_at, old.tech_id,
                          old.job_type_id, old.amount_cents, old.tech_share_cents, old.business_share_cents)
                         is distinct from
                         (new.business_id, new.status, new.closed_at, new.deleted_at, new.tech_id,
                          new.job_type_id, new.amount_cents, new.tech_share_cents, new.business_share_cents))
  execute function analytics.job_changed_monthly_stats();
create trigger monthly_stats_delete after delete on jobs.jobs
  for each row when (old.status in ('done', 'canceled'))
  execute function analytics.job_changed_monthly_stats();

-- Trigger on jobs.job_parts (insert only: update and delete are refused since B16): refreshes the
-- month of each closed job that got parts, once per statement.
create function analytics.parts_added_monthly_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  key record;
begin
  for key in
    select distinct c.business_id,
           date_trunc('month', c.closed_at at time zone identity.business_time_zone(c.business_id))::date as month
      from (select a.business_id, jobs.closed_at_of(a.business_id, a.job_id) as closed_at from added a) c
     where c.closed_at is not null
     -- Why ordered: fixed (business, month) lock order, see refresh_monthly_stats.
     order by 1, 2
  loop
    perform analytics.refresh_monthly_stats(key.business_id, key.month);
  end loop;
  return null;
end
$$;

revoke execute on function analytics.parts_added_monthly_stats()
  from public, anon, authenticated, service_role, jovi_api;

create trigger monthly_stats_parts after insert on jobs.job_parts
  referencing new table as added
  for each statement execute function analytics.parts_added_monthly_stats();

-- Trigger on identity.businesses: a new time zone moves jobs between months, so rebuild.
create function analytics.time_zone_changed_monthly_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform analytics.rebuild_monthly_stats(new.id);
  return null;
end
$$;

revoke execute on function analytics.time_zone_changed_monthly_stats()
  from public, anon, authenticated, service_role, jovi_api;

create trigger monthly_stats_time_zone after update of time_zone on identity.businesses
  for each row when (old.time_zone is distinct from new.time_zone)
  execute function analytics.time_zone_changed_monthly_stats();

-- The numbers of one month from the summary: same keys and rounding as analytics.numbers_of (the
-- live reference the nightly check uses). tech null: the whole business; else that tech's rows.
-- Granted to no one: analytics.month_numbers and history_months check the caller.
create function analytics.stats_numbers(business uuid, first_day date, tech uuid) returns jsonb
language sql stable set search_path = '' as $$
  with sums as (
    select coalesce(sum(s.jobs_done), 0) as done,
           coalesce(sum(s.jobs_canceled), 0) as canceled,
           coalesce(sum(s.revenue_cents), 0) as revenue,
           coalesce(sum(s.business_share_cents - s.parts_business_cents), 0) as profit,
           coalesce(sum(s.tech_share_cents - s.parts_tech_cents), 0) as earnings
      from analytics.monthly_stats s
     where s.business_id = stats_numbers.business and s.month = stats_numbers.first_day
       and (stats_numbers.tech is null or s.tech_id = stats_numbers.tech)
  )
  select jsonb_build_object(
    'revenue_cents', revenue,
    'jobs_done', done,
    'jobs_canceled', canceled,
    'average_cents', case when done > 0 then round(revenue::numeric / done)::bigint end,
    'cancel_rate_basis_points',
      case when done + canceled > 0 then round(canceled * 10000::numeric / (done + canceled))::bigint end,
    'business_profit_cents', case when stats_numbers.tech is null then profit end,
    'earnings_cents', case when stats_numbers.tech is not null then earnings end)
  from sums
$$;

revoke execute on function analytics.stats_numbers(uuid, date, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Same checks and answer as 20261215030100_monthly_goal.sql; current and previous now come from
-- the summary. my_month stays live (it needs weekday and hour).
create or replace function analytics.month_numbers(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
  tech uuid;
begin
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(month_numbers.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its numbers'
      using errcode = 'insufficient_privilege';
  end if;
  if month_numbers.month is not null and month_numbers.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(month_numbers.business);
  first_day := coalesce(to_date(month_numbers.month, 'YYYY-MM'),
                        date_trunc('month', now() at time zone zone)::date);
  if not platform.can(month_numbers.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'scope', case when tech is null then 'business' else 'own' end,
    'current', analytics.stats_numbers(month_numbers.business, first_day, tech),
    'previous', analytics.stats_numbers(month_numbers.business, (first_day - interval '1 month')::date, tech),
    'my_month', case when tech is not null then
                  analytics.my_month_of(month_numbers.business, tech,
                    first_day::timestamp at time zone zone,
                    (first_day + interval '1 month')::timestamp at time zone zone, zone)
                  || jsonb_build_object('goal_cents',
                       (select g.goal_cents from analytics.monthly_goals g
                         where g.business_id = month_numbers.business and g.user_id = tech)) end);
end
$$;

-- Same checks and answer as 20261215163000_archive_average.sql; each month's numbers now come
-- from the summary. Settlement stays live (ledger).
create or replace function analytics.history_months(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  this_month date;
  first_month date;
  tech uuid;
begin
  if not coalesce(history_months.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its months'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(history_months.business);
  this_month := date_trunc('month', now() at time zone zone)::date;
  select greatest(date_trunc('month', b.created_at at time zone zone)::date,
                  (this_month - interval '119 months')::date)
    into first_month
    from identity.businesses b where b.id = history_months.business;
  if not platform.can(history_months.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'scope', case when tech is null then 'business' else 'own' end,
    'months', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'month', to_char(m.first_day, 'YYYY-MM'),
                 'revenue_cents', n.numbers -> 'revenue_cents',
                 'jobs_done', n.numbers -> 'jobs_done',
                 'average_cents', n.numbers -> 'average_cents',
                 'business_profit_cents', n.numbers -> 'business_profit_cents',
                 'earnings_cents', n.numbers -> 'earnings_cents',
                 'settlement',
                   case when m.first_day = this_month
                          or ledger.unsettled_in(history_months.business, m.from_at, m.to_at, tech)
                        then 'open' else 'closed' end)
               order by m.first_day desc)
        from (select d::date as first_day,
                     d::timestamp at time zone zone as from_at,
                     (d + interval '1 month')::timestamp at time zone zone as to_at
                from generate_series(this_month, first_month, interval '-1 month') d) m
        cross join lateral (
          select analytics.stats_numbers(history_months.business, m.first_day, tech) as numbers) n),
      '[]'));
end
$$;

-- Why one transaction: the cron job runs it as one statement, so it holds the lock of every
-- drifted month until it ends; drift should be rare and months few. If it grows, split it per
-- business (shape.md, Risks).
-- Nightly check: compares each business's rows with the live sums (a row of zeros equals no live
-- row), rewrites the drifted months from live sums and reports the counts. Not security definer:
-- the cron job runs it as the owner. Safe to repeat: a second run finds 0. The warning holds
-- counts only (standards/global/logging.md); pg_cron keeps only the command tag, so the Postgres
-- log is where it shows.
create function analytics.check_monthly_stats() returns jsonb
language plpgsql set search_path = '' as $$
declare
  business record;
  first_day date;
  zone text;
  checked integer := 0;
  drifted integer := 0;
  drifted_businesses integer := 0;
  business_drifted boolean;
begin
  for business in select b.id from identity.businesses b order by b.id loop
    checked := checked + 1;
    business_drifted := false;
    zone := identity.business_time_zone(business.id);
    -- Summary minus live per key: any key whose sums are not all 0 differs.
    for first_day in
      select distinct d.month
        from (select s.month, s.tech_id, s.job_type_id, s.jobs_done::bigint as jobs_done,
                     s.jobs_canceled::bigint as jobs_canceled, s.revenue_cents, s.tech_share_cents,
                     s.business_share_cents, s.parts_business_cents, s.parts_tech_cents
                from analytics.monthly_stats s where s.business_id = business.id
              union all
              select date_trunc('month', c.closed_at at time zone zone)::date, c.tech_id, c.job_type_id,
                     -(c.status = 'done')::int, -(c.status = 'canceled')::int,
                     case when c.status = 'done' then -c.amount_cents else 0 end,
                     case when c.status = 'done' then -c.tech_share_cents else 0 end,
                     case when c.status = 'done' then -c.business_share_cents else 0 end,
                     case when c.status = 'done' then -c.parts_business_cents else 0 end,
                     case when c.status = 'done' then -c.parts_tech_cents else 0 end
                from jobs.closed_rows_in(business.id, '-infinity', 'infinity') c) d
       group by d.month, d.tech_id, d.job_type_id
      having (sum(d.jobs_done), sum(d.jobs_canceled), coalesce(sum(d.revenue_cents), 0),
              coalesce(sum(d.tech_share_cents), 0), coalesce(sum(d.business_share_cents), 0),
              sum(d.parts_business_cents), sum(d.parts_tech_cents))
             <> (0, 0, 0, 0, 0, 0, 0)
       order by d.month
    loop
      perform analytics.refresh_monthly_stats(business.id, first_day);
      drifted := drifted + 1;
      business_drifted := true;
    end loop;
    if business_drifted then
      drifted_businesses := drifted_businesses + 1;
    end if;
  end loop;

  if drifted > 0 then
    raise warning 'monthly stats check: % drifted months in % businesses', drifted, drifted_businesses;
  end if;

  return jsonb_build_object('businesses_checked', checked, 'drifted_months', drifted);
end
$$;

-- Only the owner (the cron job) runs it.
revoke execute on function analytics.check_monthly_stats()
  from public, anon, authenticated, service_role, jovi_api;

-- Backfill: every closed job that exists today.
select analytics.rebuild_monthly_stats(b.id) from identity.businesses b;

-- pg_cron is loaded by 20261215020300 (or stubbed on plain Postgres). Daily at 04:53 UTC (US
-- night, away from minute 17, */10 and 03:41). cron.schedule replaces a job of the same name.
select cron.schedule(
  'check-monthly-stats',
  '53 4 * * *',
  'select analytics.check_monthly_stats()'
);
