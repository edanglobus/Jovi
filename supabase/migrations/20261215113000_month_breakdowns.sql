-- B191: one month broken down for the owner web's This month: 6-month revenue, profit by job type,
-- revenue by tech and rule-based highlights. Spec: agent-os/specs/2026-12-15-1125-month-breakdowns
-- Read on ask, the same rules as analytics.month_numbers, so the cards add up to its tiles.

-- The jobs door for breakdowns: live done jobs of a business closed in [from, to), with their job
-- type and business profit (business share minus parts the business paid). Granted to no one.
-- It mirrors jobs.closed_in (B26) plus job type: keep the two in step so the cards add up to the tiles.
create function jobs.done_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, closed_at timestamptz, tech_id uuid, job_type_id uuid, job_type_name text,
               amount_cents bigint, profit_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, j.tech_id, j.job_type_id, t.name, j.amount_cents,
         (j.business_share_cents
          - coalesce((select sum(p.cost_cents) from jobs.job_parts p
                       where p.business_id = j.business_id and p.job_id = j.id
                         and p.paid_by = 'business'), 0))::bigint
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = done_in.business and j.deleted_at is null and j.status = 'done'
     and j.closed_at >= done_in.from_at and j.closed_at < done_in.to_at
$$;

revoke execute on function jobs.done_in(uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

-- The breakdowns of the month starting first_day. tech null: the whole business; else only that
-- tech's jobs, no profit by job type and no highlights. Granted to no one.
create function analytics.breakdowns_of(business uuid, first_day date, zone text, tech uuid)
returns jsonb
language sql stable set search_path = '' as $$
  with done as (
    select d.*, to_char(d.closed_at at time zone breakdowns_of.zone, 'YYYY-MM') as month
      from jobs.done_in(breakdowns_of.business,
                        (breakdowns_of.first_day - interval '5 months')::timestamp at time zone breakdowns_of.zone,
                        (breakdowns_of.first_day + interval '1 month')::timestamp at time zone breakdowns_of.zone) d
     where breakdowns_of.tech is null or d.tech_id = breakdowns_of.tech
  ), trend as (
    select n, to_char(breakdowns_of.first_day - make_interval(months => 5 - n), 'YYYY-MM') as month
      from generate_series(0, 5) n
  ), trend_sums as (
    select t.n, t.month, coalesce(sum(d.amount_cents), 0)::bigint as revenue
      from trend t left join done d on d.month = t.month
     group by t.n, t.month
  ), this_month as (
    select * from done where month = to_char(breakdowns_of.first_day, 'YYYY-MM')
  ), totals as (
    select coalesce(sum(amount_cents), 0)::bigint as revenue,
           coalesce(sum(profit_cents), 0)::bigint as profit
      from this_month
  ), types as (
    select job_type_id, job_type_name as name, count(*) as jobs_done, sum(profit_cents)::bigint as profit,
           row_number() over (order by sum(profit_cents) desc, job_type_name, job_type_id) as rank
      from this_month
     group by job_type_id, job_type_name
  ), techs as (
    select tech_id, identity.member_name(breakdowns_of.business, tech_id) as name,
           count(*) as jobs_done, sum(amount_cents)::bigint as revenue
      from this_month
     group by tech_id
  ), ranked_techs as (
    select *, row_number() over (order by revenue desc, name nulls last, tech_id nulls last) as rank,
           row_number() over (partition by tech_id is null
                              order by revenue desc, name nulls last, tech_id) as tech_rank
      from techs
  ), best as (
    -- The month with the most revenue, the latest on a tie; none when all are 0.
    select month from trend_sums where revenue > 0 order by revenue desc, n desc limit 1
  ), highlights as (
    select 1 as sort, jsonb_build_object(
             'kind', 'top_job_type', 'job_type_id', y.job_type_id, 'name', y.name,
             'profit_cents', y.profit, 'jobs_done', y.jobs_done,
             'share_basis_points', round(y.profit * 10000::numeric / s.profit)::bigint) as item
      from types y, totals s
     -- Other types losing money can push the share above 100%: then no highlight, not a bad number.
     where y.rank = 1 and s.profit > 0 and y.profit > 0 and y.profit <= s.profit
       and (select count(*) from types) >= 2
    union all
    select 2, jsonb_build_object(
             'kind', 'top_tech', 'tech_id', r.tech_id, 'name', r.name,
             'revenue_cents', r.revenue, 'jobs_done', r.jobs_done,
             'share_basis_points', round(r.revenue * 10000::numeric / s.revenue)::bigint)
      from ranked_techs r, totals s
     where r.tech_id is not null and r.tech_rank = 1 and s.revenue > 0
       and (select count(*) from techs where tech_id is not null and revenue > 0) >= 2
    union all
    select 3, jsonb_build_object('kind', 'best_month', 'month', c.month, 'revenue_cents', c.revenue)
      from trend_sums c
     where c.n = 5
       and c.revenue > (select max(revenue) from trend_sums where n < 5)
       and (select max(revenue) from trend_sums where n < 5) > 0
  )
  select jsonb_build_object(
    'revenue_by_month',
      (select jsonb_agg(jsonb_build_object('month', month, 'revenue_cents', revenue) order by n)
         from trend_sums),
    'best_month', (select month from best),
    'profit_by_job_type',
      case when breakdowns_of.tech is null then
        (select coalesce(jsonb_agg(jsonb_build_object('job_type_id', job_type_id, 'name', name,
                                                      'jobs_done', jobs_done, 'profit_cents', profit)
                                   order by rank), '[]'::jsonb)
           from types)
      end,
    'by_tech',
      (select coalesce(jsonb_agg(jsonb_build_object('tech_id', tech_id, 'name', name,
                                                    'jobs_done', jobs_done, 'revenue_cents', revenue)
                                 order by rank), '[]'::jsonb)
         from ranked_techs),
    'highlights',
      case when breakdowns_of.tech is null then
        (select coalesce(jsonb_agg(item order by sort), '[]'::jsonb) from highlights)
      else '[]'::jsonb end)
$$;

revoke execute on function analytics.breakdowns_of(uuid, date, text, uuid)
  from public, anon, authenticated, service_role;

-- One month (yyyy-mm, null: the business's current month). Any live member reads;
-- analytics.view_all widens it from their own jobs to the business, checked live.
create function analytics.month_breakdowns(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
  tech uuid;
begin
  -- No user id must refuse, not fall through to the business scope below.
  if auth.uid() is null then
    raise exception 'only a signed in member reads breakdowns' using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(month_breakdowns.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its breakdowns'
      using errcode = 'insufficient_privilege';
  end if;
  if month_breakdowns.month is not null
     and month_breakdowns.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(month_breakdowns.business);
  first_day := coalesce(to_date(month_breakdowns.month, 'YYYY-MM'),
                        date_trunc('month', now() at time zone zone)::date);
  if not platform.can(month_breakdowns.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'scope', case when tech is null then 'business' else 'own' end)
    || analytics.breakdowns_of(month_breakdowns.business, first_day, zone, tech);
end
$$;

revoke execute on function analytics.month_breakdowns(uuid, text) from public, anon, authenticated, service_role;
grant execute on function analytics.month_breakdowns(uuid, text) to jovi_api;
