-- B464: the raw sums behind "Customers who come back", and the customers to call again. Read-only
-- functions, no table change. The API orders the rows, picks the titles and splits booked jobs.
-- Spec: agent-os/specs/2026-12-23-0007-returning-customers-api

-- Doors (granted to no one) -----------------------------------------------------------------------

-- Every finished job of a business closed before a moment, with its customer. No address, no notes.
create function jobs.done_by_customer(business uuid, before timestamptz)
returns table (id uuid, customer_id uuid, tech_id uuid, job_type_id uuid, closed_at timestamptz,
               charged_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.customer_id, j.tech_id, j.job_type_id, j.closed_at, j.amount_cents
    from jobs.jobs j
   where j.business_id = done_by_customer.business and j.deleted_at is null and j.status = 'done'
     and j.closed_at < done_by_customer.before
$$;

-- The customers of a business with an open job, at any date.
create function jobs.customers_with_open_job(business uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select distinct j.customer_id
    from jobs.jobs j
   where j.business_id = customers_with_open_job.business and j.deleted_at is null
     and j.status not in ('done', 'canceled')
$$;

-- Same as 20261223090000_owner_insights.sql, one column more at the end: customer_id. Its one
-- caller, analytics.owner_insights_on, names the columns it reads.
drop function jobs.booked_in(uuid, timestamptz, timestamptz);
create function jobs.booked_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (start_at timestamptz, tech_id uuid, quoted_price_cents bigint, job_percent smallint,
               job_type_percent smallint, tech_percent smallint, customer_id uuid)
language sql stable set search_path = '' as $$
  select jobs.job_start(j.scheduled_at, j.created_at), j.tech_id, j.quoted_price_cents, j.job_percent,
         jobs.job_type_percent(j.business_id, j.job_type_id),
         (identity.split_percents(j.business_id, j.tech_id) ->> 'tech_percent')::smallint,
         j.customer_id
    from jobs.jobs j
   where j.business_id = booked_in.business and j.deleted_at is null
     and j.status not in ('done', 'canceled')
     and jobs.job_start(j.scheduled_at, j.created_at) >= booked_in.from_at
     and jobs.job_start(j.scheduled_at, j.created_at) < booked_in.to_at
$$;

-- Name and phone of these customers. An erased one has no row.
create function customers.contacts_of(business uuid, ids uuid[])
returns table (id uuid, name text, phone text)
language sql stable set search_path = '' as $$
  select c.id, c.name, c.phone
    from customers.customers c
   where c.business_id = contacts_of.business and c.id = any (contacts_of.ids) and c.deleted_at is null
$$;

-- The sums ----------------------------------------------------------------------------------------

-- Who to call again on `today`: 2 or more finished jobs (the contract's MIN_JOBS_OF_GOOD_CUSTOMER),
-- the last one 3 months ago or more (QUIET_MONTHS), no open job. The list and the count both read it.
create function analytics.customers_to_call(business uuid, today date)
returns table (customer_id uuid, name text, phone text, jobs_done bigint, charged_cents bigint,
               last_job_at timestamptz)
language sql stable set search_path = '' as $$
  with quiet as materialized (
    select d.customer_id, count(*) as jobs_done, sum(d.charged_cents)::bigint as charged_cents,
           max(d.closed_at) as last_job_at
      from jobs.done_by_customer(customers_to_call.business, 'infinity') d
     group by d.customer_id
    having count(*) >= 2
       and max(d.closed_at) < ((customers_to_call.today - interval '3 months')::date + 1)::timestamp
             at time zone identity.business_time_zone(customers_to_call.business)
  )
  select q.customer_id, c.name, c.phone, q.jobs_done, q.charged_cents, q.last_job_at
    from quiet q
    join customers.contacts_of(customers_to_call.business, (select array_agg(quiet.customer_id) from quiet)) c
      on c.id = q.customer_id
   where not exists (select 1 from jobs.customers_with_open_job(customers_to_call.business) o(customer_id)
                      where o.customer_id = q.customer_id)
$$;

create function analytics.call_again_on(business uuid, today date) returns jsonb
language sql stable set search_path = '' as $$
  with to_call as materialized (
    select t.*, row_number() over (order by t.charged_cents desc, t.jobs_done desc, t.customer_id) as n
      from analytics.customers_to_call(call_again_on.business, call_again_on.today) t
  )
  select jsonb_build_object(
    'time_zone', identity.business_time_zone(call_again_on.business),
    'total', (select count(*) from to_call),
    -- 100: the contract's MAX_CALL_AGAIN.
    'customers', (select coalesce(jsonb_agg(jsonb_build_object(
                           'customer_id', t.customer_id, 'name', t.name, 'phone', t.phone,
                           'jobs_done', t.jobs_done, 'last_job_at', t.last_job_at) order by t.n), '[]')
                    from to_call t where t.n <= 100))
$$;

-- One month (yyyy-mm) of a business read on `today`. Checks nothing itself: `sees_customers` false
-- leaves best_customers null.
create function analytics.returning_customers_on(business uuid, month text, sees_customers boolean, today date)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(returning_customers_on.business);
  first_day date := to_date(returning_customers_on.month, 'YYYY-MM');
  next_month date := (first_day + interval '1 month')::date;
  month_end timestamptz := next_month::timestamp at time zone zone;
  is_running boolean := date_trunc('month', returning_customers_on.today)::date = first_day;
  sums jsonb;
begin
  with done as materialized (
    -- nth 1 is the customer's first finished job; every later one came back.
    select d.*, row_number() over jobs_of_customer as nth,
           lead(d.closed_at) over jobs_of_customer as next_closed_at
      from jobs.done_by_customer(returning_customers_on.business, month_end) d
    window jobs_of_customer as (partition by d.customer_id order by d.closed_at, d.id)
  ), day_sums as (
    -- The money comes from the same rows as analytics.owner_insights_on, so the two always match.
    select (c.closed_at at time zone zone)::date as closed_day, d.nth > 1 as came_back,
           count(*) as jobs_done, sum(c.amount_cents) as charged_cents,
           sum(c.business_share_cents - c.parts_business_cents) as kept_cents
      from jobs.closed_rows_in(returning_customers_on.business,
             (first_day - interval '1 month')::timestamp at time zone zone, month_end) c
      join done d on d.id = c.id
     group by 1, 2
  ), day_items as (
    select s.closed_day, s.came_back, jsonb_build_object(
             'day', extract(day from s.closed_day)::int, 'came_back', s.came_back, 'jobs_done', s.jobs_done,
             'charged_cents', s.charged_cents, 'kept_cents', s.kept_cents) as item
      from day_sums s
  ), month_counts as (
    select date_trunc('month', d.closed_at at time zone zone)::date as first,
           count(*) filter (where d.nth > 1) as came_back, count(*) filter (where d.nth = 1) as new
      from done d
     where d.closed_at >= (first_day - interval '5 months')::timestamp at time zone zone
     group by 1
  ), first_jobs as (
    -- 3 months of first jobs that end 3 months before the asked one, so each had its 2 months to
    -- come back (the contract's COME_BACK_RATE_MONTHS and COME_BACK_MONTHS). Whole days count.
    select f.tech_id, f.job_type_id,
           coalesce((f.next_closed_at at time zone zone)::date
                      <= ((f.closed_at at time zone zone)::date + interval '2 months')::date, false) as came_back
      from done f
     where f.nth = 1
       and f.closed_at >= (first_day - interval '5 months')::timestamp at time zone zone
       and f.closed_at < (first_day - interval '2 months')::timestamp at time zone zone
  ), type_counts as (
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select l.latest_id, l.latest_name, count(*) as first_jobs, count(*) filter (where f.came_back) as came_back
      from first_jobs f
      join jobs.latest_job_types(returning_customers_on.business) l on l.id = f.job_type_id
     group by l.latest_id, l.latest_name
  ), tech_counts as (
    select f.tech_id, count(*) as first_jobs, count(*) filter (where f.came_back) as came_back
      from first_jobs f
     group by f.tech_id
  ), good_customers as materialized (
    select d.customer_id, count(*) as jobs_done, sum(d.charged_cents) as charged_cents,
           max(d.closed_at) as last_job_at
      from done d
     where returning_customers_on.sees_customers
     group by d.customer_id
    having count(*) >= 2
  ), best as (
    select c.name, g.*
      from good_customers g
      join customers.contacts_of(returning_customers_on.business,
             (select array_agg(good_customers.customer_id) from good_customers)) c on c.id = g.customer_id
     order by g.jobs_done desc, g.charged_cents desc, g.customer_id
     limit 5
  )
  select jsonb_build_object(
      'days', (select coalesce(jsonb_agg(item order by closed_day, came_back), '[]')
                 from day_items where closed_day >= first_day),
      'before_days', (select coalesce(jsonb_agg(item order by closed_day, came_back), '[]')
                        from day_items where closed_day < first_day),
      'months', (select jsonb_agg(jsonb_build_object(
                          'month', to_char(m.first, 'YYYY-MM'), 'came_back', coalesce(c.came_back, 0),
                          'new', coalesce(c.new, 0)) order by m.first)
                   from (select (first_day - make_interval(months => n))::date as first
                           from generate_series(0, 5) n) m
                   left join month_counts c on c.first = m.first),
      'job_types', (select coalesce(jsonb_agg(jsonb_build_object(
                             'job_type_id', latest_id, 'name', latest_name, 'first_jobs', first_jobs,
                             'came_back', came_back)), '[]') from type_counts),
      'techs', (select coalesce(jsonb_agg(jsonb_build_object(
                         'tech_id', tech_id,
                         'name', identity.member_name(returning_customers_on.business, tech_id),
                         'first_jobs', first_jobs, 'came_back', came_back)), '[]') from tech_counts),
      -- A booked job is a past customer's when they have a finished job by now.
      'booked', case when is_running then
                  (select coalesce(jsonb_agg(jsonb_build_object(
                            'day', extract(day from b.start_at at time zone zone)::int,
                            'quoted_price_cents', b.quoted_price_cents, 'job_percent', b.job_percent,
                            'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent)
                            order by b.start_at), '[]')
                     from jobs.booked_in(returning_customers_on.business,
                            first_day::timestamp at time zone zone, month_end) b
                    where b.customer_id in (select d.customer_id from done d where d.nth = 1))
                else '[]' end,
      'best_customers', case when returning_customers_on.sees_customers then
                          (select coalesce(jsonb_agg(jsonb_build_object(
                                    'customer_id', customer_id, 'name', name, 'jobs_done', jobs_done,
                                    'charged_cents', charged_cents, 'last_job_at', last_job_at)
                                    order by jobs_done desc, charged_cents desc, customer_id), '[]')
                             from best) end)
    into sums;

  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'is_running', is_running,
    'through_day', extract(day from case when is_running then returning_customers_on.today else next_month - 1 end)::int,
    'business_percent', identity.split_percents(returning_customers_on.business, null) -> 'business_percent',
    'jobs_ever', (select coalesce(sum(s.jobs_done), 0) from analytics.monthly_stats s
                   where s.business_id = returning_customers_on.business),
    'call_again', (select count(*) from analytics.customers_to_call(returning_customers_on.business,
                                                                    returning_customers_on.today))) || sums;
end
$$;

revoke execute on function
  jobs.done_by_customer(uuid, timestamptz),
  jobs.customers_with_open_job(uuid),
  jobs.booked_in(uuid, timestamptz, timestamptz),
  customers.contacts_of(uuid, uuid[]),
  analytics.customers_to_call(uuid, date),
  analytics.call_again_on(uuid, date),
  analytics.returning_customers_on(uuid, text, boolean, date)
  from public, anon, authenticated, service_role, jovi_api;

-- The doors for the API: membership and actions are checked live, as in analytics.owner_insights.
-- No caller, or an action missing, raises 42501.

-- {outcome}: ok || the sums | not_found (not a member) | future_month. Without customer.view the
-- answer is the same, with best_customers null.
create function analytics.returning_customers(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date;
  asked text;
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the returning customers'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(returning_customers.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(returning_customers.business, 'analytics.view_all') then
    raise exception 'only someone who sees all analytics reads the returning customers'
      using errcode = 'insufficient_privilege';
  end if;
  -- Year 0001 is refused as in the contract: the page reads months before the asked one.
  if returning_customers.month is not null
     and returning_customers.month !~ '^(?!000[01])\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  today := (now() at time zone identity.business_time_zone(returning_customers.business))::date;
  asked := coalesce(returning_customers.month, to_char(today, 'YYYY-MM'));
  if to_date(asked, 'YYYY-MM') > today then
    return jsonb_build_object('outcome', 'future_month');
  end if;
  return jsonb_build_object('outcome', 'ok')
    || analytics.returning_customers_on(returning_customers.business, asked,
         platform.can(returning_customers.business, 'customer.view'), today);
end
$$;

-- {outcome}: ok || the list | not_found (not a member). Needs customer.view and analytics.view_all.
create function analytics.call_again(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'only a signed in member reads who to call again'
      using errcode = 'insufficient_privilege';
  end if;
  if not coalesce(call_again.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not (platform.can(call_again.business, 'customer.view')
          and platform.can(call_again.business, 'analytics.view_all')) then
    raise exception 'only someone who sees customers and all analytics reads who to call again'
      using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object('outcome', 'ok')
    || analytics.call_again_on(call_again.business,
         (now() at time zone identity.business_time_zone(call_again.business))::date);
end
$$;

revoke execute on function
  analytics.returning_customers(uuid, text),
  analytics.call_again(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  analytics.returning_customers(uuid, text),
  analytics.call_again(uuid)
  to jovi_api;
