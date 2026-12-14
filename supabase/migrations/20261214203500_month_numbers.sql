-- B26: one month in numbers for one business, with the month before, by the business time zone.
-- Spec: agent-os/specs/2026-12-14-2035-monthly-insights
-- Read on ask (no monthly_stats table yet): a month of closed jobs is small for the pilot.

-- The jobs door for analytics: live jobs of a business closed in [from, to), with their money and
-- parts by payer. Granted to no one; only definer functions call it.
create function jobs.closed_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, tech_id uuid, amount_cents bigint, tech_share_cents bigint,
               business_share_cents bigint, parts_business_cents bigint, parts_tech_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.status, j.tech_id, j.amount_cents, j.tech_share_cents, j.business_share_cents,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'business'), 0)::bigint,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0)::bigint
    from jobs.jobs j
   where j.business_id = closed_in.business and j.deleted_at is null
     and j.status in ('done', 'canceled')
     and j.closed_at >= closed_in.from_at and j.closed_at < closed_in.to_at
$$;

revoke execute on function jobs.closed_in(uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

create schema analytics;
grant usage on schema analytics to jovi_api;

-- The numbers of one month. tech null: the whole business; else only that tech's jobs.
-- Granted to no one: analytics.month_numbers checks the caller.
create function analytics.numbers_of(business uuid, from_at timestamptz, to_at timestamptz, tech uuid)
returns jsonb
language sql stable set search_path = '' as $$
  with closed as (
    select * from jobs.closed_in(numbers_of.business, numbers_of.from_at, numbers_of.to_at) c
     where numbers_of.tech is null or c.tech_id = numbers_of.tech
  ), sums as (
    select count(*) filter (where status = 'done') as done,
           count(*) filter (where status = 'canceled') as canceled,
           coalesce(sum(amount_cents) filter (where status = 'done'), 0) as revenue,
           coalesce(sum(business_share_cents - parts_business_cents) filter (where status = 'done'), 0) as profit,
           coalesce(sum(tech_share_cents - parts_tech_cents) filter (where status = 'done'), 0) as earnings
      from closed
  )
  select jsonb_build_object(
    'revenue_cents', revenue,
    'jobs_done', done,
    'jobs_canceled', canceled,
    'average_cents', case when done > 0 then round(revenue::numeric / done)::bigint end,
    'cancel_rate_basis_points',
      case when done + canceled > 0 then round(canceled * 10000::numeric / (done + canceled))::bigint end,
    'business_profit_cents', case when numbers_of.tech is null then profit end,
    'earnings_cents', case when numbers_of.tech is not null then earnings end)
  from sums
$$;

revoke execute on function analytics.numbers_of(uuid, timestamptz, timestamptz, uuid)
  from public, anon, authenticated, service_role;

-- One month (yyyy-mm, null: the business's current month) and the month before. Any live member
-- reads; analytics.view_all widens it from their own jobs to the business, checked live.
create function analytics.month_numbers(business uuid, month text) returns jsonb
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
                  first_day::timestamp at time zone zone, tech));
end
$$;

revoke execute on function analytics.month_numbers(uuid, text) from public, anon, authenticated, service_role;
grant execute on function analytics.month_numbers(uuid, text) to jovi_api;
