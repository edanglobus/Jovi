-- B459: the raw sums behind a tech's own month and week in one business. Functions only, no table
-- change. The API fills the empty days, orders the rows, picks the titles and splits booked jobs.
-- Spec: agent-os/specs/2026-12-23-0031-tech-pay-days

-- Doors (granted to no one) -----------------------------------------------------------------------

-- One tech's closed jobs with closed_at in [from, to): the same filter and money as
-- jobs.closed_rows_in (tech_pay_days.sql keeps them equal), without reading the other techs' jobs.
-- No customer, no address, no cancel text.
create function jobs.closed_by_tech_in(business uuid, tech uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, closed_at timestamptz, job_type_id uuid, amount_cents bigint,
               parts_cents bigint, tech_percent smallint, earnings_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.status, j.closed_at, j.job_type_id, j.amount_cents, p.all_cents, j.tech_percent,
         j.tech_share_cents - p.tech_cents
    from jobs.jobs j
   cross join lateral (
     select coalesce(sum(l.cost_cents), 0)::bigint as all_cents,
            coalesce(sum(l.cost_cents) filter (where l.paid_by = 'tech'), 0)::bigint as tech_cents
       from jobs.job_parts l
      where l.business_id = j.business_id and l.job_id = j.id) p
   where j.business_id = closed_by_tech_in.business and j.tech_id = closed_by_tech_in.tech
     and j.deleted_at is null and j.status in ('done', 'canceled')
     and j.closed_at >= closed_by_tech_in.from_at and j.closed_at < closed_by_tech_in.to_at
$$;

-- Same as 20261215234000_renamed_type_one_row.sql, one column more at the end: latest_key, the same
-- word for the same trade pack type in every business. Its callers name the columns they read.
drop function jobs.latest_job_types(uuid);
create function jobs.latest_job_types(business uuid)
returns table (id uuid, latest_id uuid, latest_name text, latest_key text)
language sql stable set search_path = '' as $$
  with recursive walk as (
    select t.id, t.id as at_id, t.name, t.key, t.replaced_by
      from jobs.job_types t
     where t.business_id = latest_job_types.business
    union
    -- union, not union all: stops even if replaced_by ever made a loop. The key
    -- (business_id, replaced_by) keeps the walk inside the business.
    select w.id, n.id, n.name, n.key, n.replaced_by
      from walk w
      join jobs.job_types n on n.business_id = latest_job_types.business and n.id = w.replaced_by
  )
  select w.id, w.at_id, w.name, w.key from walk w where w.replaced_by is null
$$;

-- The sums ----------------------------------------------------------------------------------------

-- A tech's done jobs closed in [from, to), each as the line that shows how its pay adds up.
create function analytics.own_job_lines(business uuid, tech uuid, from_at timestamptz, to_at timestamptz)
returns table (closed_at timestamptz, earnings_cents bigint, line jsonb)
language sql stable set search_path = '' as $$
  select c.closed_at, c.earnings_cents, jsonb_build_object(
           'job_id', c.id, 'job_type_name', l.latest_name, 'closed_at', c.closed_at,
           'amount_cents', c.amount_cents, 'parts_cents', c.parts_cents,
           'tech_percent', c.tech_percent, 'earnings_cents', c.earnings_cents)
    from jobs.closed_by_tech_in(own_job_lines.business, own_job_lines.tech, own_job_lines.from_at,
                                own_job_lines.to_at) c
    join jobs.latest_job_types(own_job_lines.business) l on l.id = c.job_type_id
   where c.status = 'done'
$$;

-- One month (yyyy-mm) of one tech read on `today`. Checks nothing itself. Everything comes from the
-- tech's jobs closed in the month and the 5 before; only jobs ever is from analytics.monthly_stats.
create function analytics.own_month_on(business uuid, tech uuid, month text, today date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(own_month_on.business);
  first_day date := to_date(own_month_on.month, 'YYYY-MM');
  next_month date := (first_day + interval '1 month')::date;
  is_running boolean := date_trunc('month', own_month_on.today)::date = first_day;
  jobs_ever bigint;
  first_jobs jsonb := '[]';
  booked jsonb := '[]';
  sums jsonb;
begin
  select coalesce(sum(s.jobs_done), 0) into jobs_ever
    from analytics.monthly_stats s
   where s.business_id = own_month_on.business and s.tech_id = own_month_on.tech;

  -- Under 10 (the contract's MIN_JOBS_FOR_CHARTS) the page shows these jobs, whatever the month.
  if jobs_ever < 10 then
    select coalesce(jsonb_agg(j.line), '[]') into first_jobs
      from analytics.own_job_lines(own_month_on.business, own_month_on.tech, '-infinity', 'infinity') j;
  end if;

  if is_running then
    select coalesce(jsonb_agg(jsonb_build_object(
             'day', extract(day from b.start_at at time zone zone)::int,
             'quoted_price_cents', b.quoted_price_cents, 'job_percent', b.job_percent,
             'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent)), '[]')
      into booked
      from jobs.booked_in(own_month_on.business, first_day::timestamp at time zone zone,
                          next_month::timestamp at time zone zone) b
     where b.tech_id = own_month_on.tech;
  end if;

  with closed as materialized (
    select c.job_type_id, c.earnings_cents, c.status = 'done' as is_done,
           (c.closed_at at time zone zone)::date as closed_day
      from jobs.closed_by_tech_in(own_month_on.business, own_month_on.tech,
             (first_day - interval '5 months')::timestamp at time zone zone,
             next_month::timestamp at time zone zone) c
  ), day_sums as (
    select closed_day, coalesce(sum(earnings_cents) filter (where is_done), 0) as earnings_cents,
           count(*) filter (where is_done) as jobs_done,
           count(*) filter (where not is_done) as jobs_canceled
      from closed
     group by closed_day
  ), day_items as (
    select closed_day, jsonb_build_object(
             'day', extract(day from closed_day)::int, 'earnings_cents', earnings_cents,
             'jobs_done', jobs_done, 'jobs_canceled', jobs_canceled) as item
      from day_sums
     where closed_day >= first_day - interval '1 month'
  ), month_sums as (
    select m.first, jsonb_build_object(
             'month', to_char(m.first, 'YYYY-MM'),
             'earnings_cents', coalesce(sum(d.earnings_cents), 0),
             'jobs_done', coalesce(sum(d.jobs_done), 0),
             'jobs_canceled', coalesce(sum(d.jobs_canceled), 0),
             'days_worked', count(*) filter (where d.jobs_done > 0)) as item
      from (select (first_day - make_interval(months => n))::date as first from generate_series(0, 5) n) m
      left join day_sums d on d.closed_day >= m.first and d.closed_day < m.first + interval '1 month'
     group by m.first
  ), type_sums as (
    -- B238: every version of a renamed type is one row, under its newest id, name and key.
    select jsonb_build_object(
             'job_type_id', l.latest_id, 'key', l.latest_key, 'name', l.latest_name,
             'jobs_done', count(*), 'earnings_cents', sum(c.earnings_cents)) as item
      from closed c
      join jobs.latest_job_types(own_month_on.business) l on l.id = c.job_type_id
     where c.is_done and c.closed_day >= first_day
     group by l.latest_id, l.latest_key, l.latest_name
  )
  select jsonb_build_object(
      'days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_items where closed_day >= first_day),
      'before_days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_items where closed_day < first_day),
      'months', (select jsonb_agg(item order by first) from month_sums),
      'job_types', (select coalesce(jsonb_agg(item), '[]') from type_sums))
    into sums;

  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'is_running', is_running,
    'through_day', extract(day from case when is_running then own_month_on.today else next_month - 1 end)::int,
    'booked', booked,
    'jobs_ever', jobs_ever,
    'first_jobs', first_jobs)
    || identity.split_percents(own_month_on.business, own_month_on.tech) || sums;
end
$$;

-- The week, Monday to Sunday, that holds `day`, of one tech read on `today`. Checks nothing itself.
create function analytics.own_week_on(business uuid, tech uuid, day date, today date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(own_week_on.business);
  monday date := date_trunc('week', own_week_on.day::timestamp)::date;
  is_running boolean := own_week_on.today between monday and monday + 6;
  jobs jsonb;
  before_days jsonb;
begin
  with done as materialized (
    select (l.closed_at at time zone zone)::date as closed_day, l.earnings_cents, l.line
      from analytics.own_job_lines(own_week_on.business, own_week_on.tech,
             (monday - 7)::timestamp at time zone zone, (monday + 7)::timestamp at time zone zone) l
  ), before as (
    select jsonb_build_object('day', closed_day, 'earnings_cents', sum(earnings_cents),
                              'jobs_done', count(*)) as item
      from done where closed_day < monday group by closed_day
  )
  select (select coalesce(jsonb_agg(line || jsonb_build_object('day', closed_day)), '[]')
            from done where closed_day >= monday),
         (select coalesce(jsonb_agg(item), '[]') from before)
    into jobs, before_days;

  return jsonb_build_object(
    'time_zone', zone, 'from', monday, 'to', monday + 6, 'is_running', is_running,
    'through', case when is_running then own_week_on.today else monday + 6 end,
    'jobs', jobs, 'before_days', before_days);
end
$$;

-- True: the caller may read their own pay here. False: not a member (or removed). No caller, or no
-- balance.view_own, raises 42501. All live.
create function analytics.may_read_own_pay(business uuid) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads their own pay'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must be false.
  if not coalesce(may_read_own_pay.business = any (platform.my_business_ids()), false) then
    return false;
  end if;
  if not platform.can(may_read_own_pay.business, 'balance.view_own') then
    raise exception 'only someone who sees their own balance reads their own pay'
      using errcode = 'insufficient_privilege';
  end if;
  return true;
end
$$;

revoke execute on function
  jobs.closed_by_tech_in(uuid, uuid, timestamptz, timestamptz),
  jobs.latest_job_types(uuid),
  analytics.own_job_lines(uuid, uuid, timestamptz, timestamptz),
  analytics.own_month_on(uuid, uuid, text, date),
  analytics.own_week_on(uuid, uuid, date, date),
  analytics.may_read_own_pay(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- The doors for the API. The tech is always the caller, never an input.

-- {outcome}: ok || the sums | not_found (not a member) | future_month.
create function analytics.own_month(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date;
  asked text;
begin
  if not analytics.may_read_own_pay(own_month.business) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Year 0001 is refused as in the contract: the page reads months before the asked one.
  if own_month.month is not null and own_month.month !~ '^(?!000[01])\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  today := (now() at time zone identity.business_time_zone(own_month.business))::date;
  asked := coalesce(own_month.month, to_char(today, 'YYYY-MM'));
  if to_date(asked, 'YYYY-MM') > today then
    return jsonb_build_object('outcome', 'future_month');
  end if;
  return jsonb_build_object('outcome', 'ok')
    || analytics.own_month_on(own_month.business, auth.uid(), asked, today);
end
$$;

-- {outcome}: ok || the week that holds `day` | not_found (not a member) | future_week (its Monday is
-- after today).
create function analytics.own_week(business uuid, day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date;
  asked date;
begin
  if not analytics.may_read_own_pay(own_week.business) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  today := (now() at time zone identity.business_time_zone(own_week.business))::date;
  asked := coalesce(own_week.day, today);
  if date_trunc('week', asked::timestamp) > today then
    return jsonb_build_object('outcome', 'future_week');
  end if;
  return jsonb_build_object('outcome', 'ok')
    || analytics.own_week_on(own_week.business, auth.uid(), asked, today);
end
$$;

revoke execute on function
  analytics.own_month(uuid, text),
  analytics.own_week(uuid, date)
  from public, anon, authenticated, service_role;
grant execute on function
  analytics.own_month(uuid, text),
  analytics.own_week(uuid, date)
  to jovi_api;
