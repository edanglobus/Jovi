-- B144: a tech's "My month" (average earnings, best days, job types) inside analytics.month_numbers.
-- Spec: agent-os/specs/2026-12-15-0019-tech-my-month

-- The jobs door for a tech's month: their live done jobs of a business closed in [from, to), with
-- the job type and earnings (tech share minus parts the tech paid). Granted to no one; only
-- definer functions call it.
create function jobs.done_by_tech_in(business uuid, tech uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, closed_at timestamptz, job_type_id uuid, job_type_name text, earnings_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, j.job_type_id, t.name,
         (j.tech_share_cents
          - coalesce((select sum(p.cost_cents) from jobs.job_parts p
                       where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0))::bigint
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = done_by_tech_in.business and j.tech_id = done_by_tech_in.tech
     and j.deleted_at is null and j.status = 'done'
     and j.closed_at >= done_by_tech_in.from_at and j.closed_at < done_by_tech_in.to_at
$$;

revoke execute on function jobs.done_by_tech_in(uuid, uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

-- One tech's month: average earnings per done job, earnings per weekday (Monday first, business
-- time zone) and per job type (most first, then name). Granted to no one.
create function analytics.my_month_of(business uuid, tech uuid, from_at timestamptz, to_at timestamptz,
                                      zone text)
returns jsonb
language sql stable set search_path = '' as $$
  with done as (
    select * from jobs.done_by_tech_in(my_month_of.business, my_month_of.tech,
                                       my_month_of.from_at, my_month_of.to_at)
  ), days as (
    select d.n, coalesce(sum(done.earnings_cents), 0)::bigint as earnings
      from generate_series(1, 7) d(n)
      left join done on extract(isodow from done.closed_at at time zone my_month_of.zone) = d.n
     group by d.n
  ), types as (
    select job_type_id, job_type_name, sum(earnings_cents)::bigint as earnings
      from done
     group by job_type_id, job_type_name
  )
  select jsonb_build_object(
    'average_earnings_cents',
      -- floor(x + 0.5), not round(): round() goes away from zero, so a negative average was not half up.
      (select case when count(*) > 0 then floor(sum(earnings_cents)::numeric / count(*) + 0.5)::bigint end
         from done),
    'best_days', (select jsonb_agg(earnings order by n) from days),
    'by_job_type', coalesce((select jsonb_agg(jsonb_build_object('job_type_id', job_type_id,
                                                                 'name', job_type_name,
                                                                 'earnings_cents', earnings)
                                              order by earnings desc, job_type_name, job_type_id)
                               from types), '[]'::jsonb))
$$;

revoke execute on function analytics.my_month_of(uuid, uuid, timestamptz, timestamptz, text)
  from public, anon, authenticated, service_role;

-- Same checks and answer as B26 (20261214203500_month_numbers.sql), plus my_month in scope own.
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
    'current', analytics.numbers_of(month_numbers.business,
                 first_day::timestamp at time zone zone,
                 (first_day + interval '1 month')::timestamp at time zone zone, tech),
    'previous', analytics.numbers_of(month_numbers.business,
                  (first_day - interval '1 month')::timestamp at time zone zone,
                  first_day::timestamp at time zone zone, tech),
    'my_month', case when tech is not null then
                  analytics.my_month_of(month_numbers.business, tech,
                    first_day::timestamp at time zone zone,
                    (first_day + interval '1 month')::timestamp at time zone zone, zone) end);
end
$$;
