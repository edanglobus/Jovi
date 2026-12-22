-- B458: the raw sums behind the owner's Insights, of one business or of one tech in it. Read-only
-- functions, no table change. The API orders the rows, picks the titles and splits booked jobs.
-- Spec: agent-os/specs/2026-12-23-0004-owner-insights-api

-- Doors (granted to no one) -----------------------------------------------------------------------

-- The kind of a cancel reason, from the fixed words the apps save, alone or with ": note"
-- (i18n: jobs.cancel.* on the web, board.cancel.reason.* on the phone). Anything else is other.
create function jobs.cancel_kind(reason text) returns text
language sql immutable set search_path = '' as $$
  select case split_part(cancel_kind.reason, ': ', 1)
    when 'Customer canceled' then 'customer_canceled'
    when 'Customer found someone else' then 'found_someone_else'
    when 'Customer wasn''t there' then 'customer_not_there'
    when 'Price too high' then 'price_too_high'
    when 'Made by mistake' then 'made_by_mistake'
    else 'other'
  end
$$;

-- jobs.closed_rows_in (one filter to keep, B177) with what the owner's cards group by. The cancel
-- text never leaves this schema, only its kind. No customer and no street.
create function jobs.insight_rows_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, closed_at timestamptz, start_at timestamptz, tech_id uuid,
               job_type_id uuid, charged_cents bigint, kept_cents bigint, tech_pay_cents bigint,
               parts_cents bigint, payment_method text, paid_to text, lead_source text, area text,
               quoted_price_cents bigint, cancel_kind text)
language sql stable set search_path = '' as $$
  select c.id, c.status, c.closed_at, jobs.job_start(j.scheduled_at, j.created_at), c.tech_id,
         c.job_type_id, c.amount_cents, c.business_share_cents - c.parts_business_cents,
         c.tech_share_cents - c.parts_tech_cents, c.parts_business_cents + c.parts_tech_cents,
         j.payment_method, j.paid_to, j.lead_source, coalesce(p.city, p.postal_code),
         j.quoted_price_cents,
         case when c.status = 'canceled' then jobs.cancel_kind(j.cancel_reason) end
    from jobs.closed_rows_in(insight_rows_in.business, insight_rows_in.from_at, insight_rows_in.to_at) c
    join jobs.jobs j on j.business_id = insight_rows_in.business and j.id = c.id
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
$$;

-- Open jobs that start in [from, to), with the percents a close would pick from now (as
-- jobs.job_percent_peek).
create function jobs.booked_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (start_at timestamptz, tech_id uuid, quoted_price_cents bigint, job_percent smallint,
               job_type_percent smallint, tech_percent smallint)
language sql stable set search_path = '' as $$
  select jobs.job_start(j.scheduled_at, j.created_at), j.tech_id, j.quoted_price_cents, j.job_percent,
         jobs.job_type_percent(j.business_id, j.job_type_id),
         (identity.split_percents(j.business_id, j.tech_id) ->> 'tech_percent')::smallint
    from jobs.jobs j
   where j.business_id = booked_in.business and j.deleted_at is null
     and j.status not in ('done', 'canceled')
     and jobs.job_start(j.scheduled_at, j.created_at) >= booked_in.from_at
     and jobs.job_start(j.scheduled_at, j.created_at) < booked_in.to_at
$$;

-- True for a member now or before: a tech who left keeps their months.
create function identity.was_member(business uuid, person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from identity.memberships m
                  where m.business_id = was_member.business and m.user_id = was_member.person)
$$;

-- The sums ----------------------------------------------------------------------------------------

-- One month (yyyy-mm) of a business read on `today`, or of one tech (null: every job). Checks
-- nothing itself. The month, the month before and the busy hours come from the jobs closed in 3
-- months; the 6 months and jobs ever from analytics.monthly_stats.
create function analytics.owner_insights_on(business uuid, month text, tech uuid, today date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(owner_insights_on.business);
  first_day date := to_date(owner_insights_on.month, 'YYYY-MM');
  next_month date := (first_day + interval '1 month')::date;
  is_running boolean := date_trunc('month', owner_insights_on.today)::date = first_day;
  percents jsonb := identity.split_percents(owner_insights_on.business, owner_insights_on.tech);
  jobs_ever bigint;
  first_jobs jsonb := '[]';
  booked jsonb := '[]';
  sums jsonb;
begin
  select coalesce(sum(s.jobs_done), 0) into jobs_ever
    from analytics.monthly_stats s where s.business_id = owner_insights_on.business;

  -- Under 10 (the contract's MIN_JOBS_FOR_CHARTS) the page shows these jobs, whatever the month.
  if jobs_ever < 10 and owner_insights_on.tech is null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'job_id', c.id, 'job_type_name', l.latest_name, 'tech_id', c.tech_id,
             'tech_name', identity.member_name(owner_insights_on.business, c.tech_id),
             'closed_at', c.closed_at, 'charged_cents', c.charged_cents, 'kept_cents', c.kept_cents)), '[]')
      into first_jobs
      from jobs.insight_rows_in(owner_insights_on.business, '-infinity', 'infinity') c
      join jobs.latest_job_types(owner_insights_on.business) l on l.id = c.job_type_id
     where c.status = 'done';
  end if;

  if is_running then
    select coalesce(jsonb_agg(jsonb_build_object(
             'day', extract(day from b.start_at at time zone zone)::int,
             'quoted_price_cents', b.quoted_price_cents, 'job_percent', b.job_percent,
             'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent)), '[]')
      into booked
      from jobs.booked_in(owner_insights_on.business, first_day::timestamp at time zone zone,
                          next_month::timestamp at time zone zone) b
     where owner_insights_on.tech is null or b.tech_id = owner_insights_on.tech;
  end if;

  with closed as materialized (
    select c.*, (c.closed_at at time zone zone)::date as closed_day,
           c.start_at at time zone zone as local_start, c.status = 'done' as is_done,
           owner_insights_on.tech is null or c.tech_id is not distinct from owner_insights_on.tech as is_mine
      from jobs.insight_rows_in(owner_insights_on.business,
             (first_day - interval '2 months')::timestamp at time zone zone,
             next_month::timestamp at time zone zone) c
  ), this_month as (
    select * from closed where closed_day >= first_day
  ), my_month as (
    select * from this_month where is_mine
  ), day_sums as (
    select closed_day, jsonb_build_object(
             'day', extract(day from closed_day)::int,
             'charged_cents', coalesce(sum(charged_cents) filter (where is_done), 0),
             'kept_cents', coalesce(sum(kept_cents) filter (where is_done), 0),
             'tech_pay_cents', coalesce(sum(tech_pay_cents) filter (where is_done), 0),
             'parts_cents', coalesce(sum(parts_cents) filter (where is_done), 0),
             'jobs_done', count(*) filter (where is_done),
             'jobs_canceled', count(*) filter (where not is_done)) as item
      from closed
     where is_mine and closed_day >= first_day - interval '1 month'
     group by closed_day
  ), month_sums as (
    select m.first, jsonb_build_object(
             'month', to_char(m.first, 'YYYY-MM'),
             'charged_cents', coalesce(sum(s.revenue_cents), 0),
             'kept_cents', coalesce(sum(s.business_share_cents - s.parts_business_cents), 0),
             'tech_pay_cents', coalesce(sum(s.tech_share_cents - s.parts_tech_cents), 0),
             'parts_cents', coalesce(sum(s.parts_business_cents + s.parts_tech_cents), 0),
             'jobs_done', coalesce(sum(s.jobs_done), 0),
             'jobs_canceled', coalesce(sum(s.jobs_canceled), 0)) as item
      from (select (first_day - make_interval(months => n))::date as first from generate_series(0, 5) n) m
      left join analytics.monthly_stats s
        on s.business_id = owner_insights_on.business and s.month = m.first
       and (owner_insights_on.tech is null or s.tech_id = owner_insights_on.tech)
     group by m.first
  ), type_sums as (
    -- For one tech the row also holds the other techs' jobs of the type, for the same job prices.
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select jsonb_build_object(
             'job_type_id', l.latest_id, 'name', l.latest_name,
             'jobs_done', count(*) filter (where t.is_mine),
             'charged_cents', sum(t.charged_cents) filter (where t.is_mine),
             'kept_cents', sum(t.kept_cents) filter (where t.is_mine),
             'others_jobs_done', count(*) filter (where not t.is_mine and t.tech_id is not null),
             'others_charged_cents',
               coalesce(sum(t.charged_cents) filter (where not t.is_mine and t.tech_id is not null), 0)) as item
      from this_month t
      join jobs.latest_job_types(owner_insights_on.business) l on l.id = t.job_type_id
     where t.is_done
     group by l.latest_id, l.latest_name
    having count(*) filter (where t.is_mine) > 0
  ), tech_sums as (
    -- Always every tech: one tech is shown next to the others.
    select tech_id, jsonb_build_object(
             'tech_id', tech_id, 'name', identity.member_name(owner_insights_on.business, tech_id),
             'charged_cents', coalesce(sum(charged_cents) filter (where is_done), 0),
             'kept_cents', coalesce(sum(kept_cents) filter (where is_done), 0),
             'tech_pay_cents', coalesce(sum(tech_pay_cents) filter (where is_done), 0),
             'parts_cents', coalesce(sum(parts_cents) filter (where is_done), 0),
             'jobs_done', count(*) filter (where is_done),
             'jobs_canceled', count(*) filter (where not is_done)) as item
      from this_month
     group by tech_id
  ), busy as (
    -- 2-hour blocks (the contract's BUSY_BLOCK_HOURS) of the start, for jobs closed in the 3 months.
    select jsonb_build_object(
             'weekday', extract(dow from local_start)::int,
             'start_hour', extract(hour from local_start)::int / 2 * 2,
             'jobs', count(*), 'jobs_in_month', count(*) filter (where closed_day >= first_day)) as item
      from closed
     where is_mine and is_done
     group by extract(dow from local_start)::int, extract(hour from local_start)::int / 2 * 2
  ), got_away as (
    select jsonb_build_object(
             'reason', cancel_kind, 'jobs', count(*), 'quoted_cents', coalesce(sum(quoted_price_cents), 0),
             'jobs_without_price', count(*) filter (where quoted_price_cents is null)) as item
      from my_month
     where not is_done and cancel_kind <> 'made_by_mistake'
     group by cancel_kind
  ), areas as (
    select jsonb_build_object('area', area, 'jobs_done', count(*), 'charged_cents', sum(charged_cents),
                              'kept_cents', sum(kept_cents)) as item
      from my_month where is_done group by area
  ), sources as (
    select jsonb_build_object('lead_source', lead_source, 'jobs_done', count(*),
                              'charged_cents', sum(charged_cents)) as item
      from my_month where is_done group by lead_source
  ), payments as (
    select jsonb_build_object('method', payment_method, 'paid_to', paid_to, 'jobs_done', count(*),
                              'charged_cents', sum(charged_cents)) as item
      from my_month where is_done group by payment_method, paid_to
  )
  select jsonb_build_object(
      'days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_sums where closed_day >= first_day),
      'before_days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_sums where closed_day < first_day),
      'months', (select jsonb_agg(item order by first) from month_sums),
      'job_types', (select coalesce(jsonb_agg(item), '[]') from type_sums),
      'techs', (select coalesce(jsonb_agg(item order by tech_id), '[]') from tech_sums),
      'busy', (select coalesce(jsonb_agg(item), '[]') from busy),
      'got_away', (select coalesce(jsonb_agg(item), '[]') from got_away),
      'areas', (select coalesce(jsonb_agg(item), '[]') from areas),
      'lead_sources', (select coalesce(jsonb_agg(item), '[]') from sources),
      'payments', (select coalesce(jsonb_agg(item), '[]') from payments))
    into sums;

  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'is_running', is_running,
    'through_day', extract(day from case when is_running then owner_insights_on.today else next_month - 1 end)::int,
    'business_percent', percents -> 'business_percent',
    'tech', case when owner_insights_on.tech is not null then jsonb_build_object(
              'tech_id', owner_insights_on.tech,
              'name', identity.member_name(owner_insights_on.business, owner_insights_on.tech),
              'tech_percent', percents -> 'tech_percent') end,
    'booked', booked,
    'jobs_ever', jobs_ever,
    'first_jobs', first_jobs) || sums;
end
$$;

revoke execute on function
  jobs.cancel_kind(text),
  jobs.insight_rows_in(uuid, timestamptz, timestamptz),
  jobs.booked_in(uuid, timestamptz, timestamptz),
  identity.was_member(uuid, uuid),
  analytics.owner_insights_on(uuid, text, uuid, date)
  from public, anon, authenticated, service_role, jovi_api;

-- The door for the API. Membership and analytics.view_all are checked live, as in
-- analytics.tech_pay_of. {outcome}: ok || the sums | not_found (not a member, or a tech who never
-- was: the same answer) | future_month. No caller or no analytics.view_all raises 42501.
create function analytics.owner_insights(business uuid, month text, tech uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date;
  asked text;
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the owner numbers'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(owner_insights.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(owner_insights.business, 'analytics.view_all') then
    raise exception 'only someone who sees all analytics reads the owner numbers'
      using errcode = 'insufficient_privilege';
  end if;
  if owner_insights.month is not null
     and owner_insights.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  if owner_insights.tech is not null
     and not identity.was_member(owner_insights.business, owner_insights.tech) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  today := (now() at time zone identity.business_time_zone(owner_insights.business))::date;
  asked := coalesce(owner_insights.month, to_char(today, 'YYYY-MM'));
  if to_date(asked, 'YYYY-MM') > today then
    return jsonb_build_object('outcome', 'future_month');
  end if;
  return jsonb_build_object('outcome', 'ok')
    || analytics.owner_insights_on(owner_insights.business, asked, owner_insights.tech, today);
end
$$;

revoke execute on function analytics.owner_insights(uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.owner_insights(uuid, text, uuid) to jovi_api;
