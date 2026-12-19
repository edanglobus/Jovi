-- B238: month breakdowns by job type show a renamed type's old and new versions as one row under
-- the current name (Edan, issue #342). B112 versions a type that jobs use: the old row is archived
-- and replaced_by names the new one. Read-only functions only; answers keep their shape.
-- Spec: agent-os/specs/2026-12-18-1200-renamed-type-one-row

-- The jobs door for type versions: every job type row of a business with its newest version
-- (replaced_by followed to the end) and that version's name. A type renamed and then archived
-- ends at its last version. Granted to no one; only definer functions call it.
create function jobs.latest_job_types(business uuid)
returns table (id uuid, latest_id uuid, latest_name text)
language sql stable set search_path = '' as $$
  with recursive walk as (
    select t.id, t.id as at_id, t.name, t.replaced_by
      from jobs.job_types t
     where t.business_id = latest_job_types.business
    union
    -- union, not union all: stops even if replaced_by ever made a loop. The key
    -- (business_id, replaced_by) keeps the walk inside the business.
    select w.id, n.id, n.name, n.replaced_by
      from walk w
      join jobs.job_types n on n.business_id = latest_job_types.business and n.id = w.replaced_by
  )
  select w.id, w.at_id, w.name from walk w where w.replaced_by is null
$$;

revoke execute on function jobs.latest_job_types(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Same as 20261215120000_more_breakdowns.sql, one change: profit by job type (and so the
-- top_job_type highlight) groups by the newest version. create or replace keeps its grants.
create or replace function analytics.breakdowns_of(business uuid, first_day date, zone text, tech uuid)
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
    select *, job_at at time zone breakdowns_of.zone as local_job_at
      from done where month = to_char(breakdowns_of.first_day, 'YYYY-MM')
  ), totals as (
    select coalesce(sum(amount_cents), 0)::bigint as revenue,
           coalesce(sum(profit_cents), 0)::bigint as profit
      from this_month
  ), types as (
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select l.latest_id as job_type_id, l.latest_name as name, count(*) as jobs_done,
           sum(m.profit_cents)::bigint as profit,
           row_number() over (order by sum(m.profit_cents) desc, l.latest_name, l.latest_id) as rank
      from this_month m
      join jobs.latest_job_types(breakdowns_of.business) l on l.id = m.job_type_id
     group by l.latest_id, l.latest_name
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
  ), methods as (
    -- Most revenue first, then paymentMethods order; the null line last.
    select payment_method as method, count(*) as jobs_done, sum(amount_cents)::bigint as revenue,
           coalesce(sum(amount_cents) filter (where paid_to = 'tech'), 0)::bigint as to_techs,
           row_number() over (order by payment_method is null, sum(amount_cents) desc,
                              array_position(array['cash', 'card', 'check', 'zelle', 'venmo'],
                                             payment_method)) as rank
      from this_month
     group by payment_method
  ), sources as (
    select lead_source, count(*) as jobs_done, sum(amount_cents)::bigint as revenue,
           row_number() over (order by lead_source is null, sum(amount_cents) desc,
                              array_position(array['google', 'yelp', 'repeat', 'referral', 'other'],
                                             lead_source)) as rank
      from this_month
     group by lead_source
  ), weekdays as (
    select w.weekday, count(m.id) as jobs_done, coalesce(sum(m.amount_cents), 0)::bigint as revenue
      from generate_series(0, 6) w(weekday)
      left join this_month m on extract(dow from m.local_job_at) = w.weekday
     group by w.weekday
  ), hours as (
    select h.hour, count(m.id) as jobs_done, coalesce(sum(m.amount_cents), 0)::bigint as revenue
      from generate_series(0, 23) h(hour)
      left join this_month m on extract(hour from m.local_job_at) = h.hour
     group by h.hour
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
             'kind', 'top_payment_method', 'method', p.method, 'revenue_cents', p.revenue,
             'collected_by_techs_cents', p.to_techs, 'jobs_done', p.jobs_done,
             'share_basis_points', round(p.revenue * 10000::numeric / s.revenue)::bigint)
      from methods p, totals s
     where p.rank = 1 and p.method is not null and s.revenue > 0 and p.revenue <= s.revenue
       and (select count(*) from methods where method is not null and revenue > 0) >= 2
    union all
    select 3, jsonb_build_object(
             'kind', 'top_tech', 'tech_id', r.tech_id, 'name', r.name,
             'revenue_cents', r.revenue, 'jobs_done', r.jobs_done,
             'share_basis_points', round(r.revenue * 10000::numeric / s.revenue)::bigint)
      from ranked_techs r, totals s
     where r.tech_id is not null and r.tech_rank = 1 and s.revenue > 0
       and (select count(*) from techs where tech_id is not null and revenue > 0) >= 2
    union all
    select 4, jsonb_build_object('kind', 'best_month', 'month', c.month, 'revenue_cents', c.revenue)
      from trend_sums c
     where c.n = 5
       and c.revenue > (select max(revenue) from trend_sums where n < 5)
       and (select max(revenue) from trend_sums where n < 5) > 0
  ), shown as (
    -- At most 3 (the contract's MAX_HIGHLIGHTS): the last kinds drop first.
    select * from highlights order by sort limit 3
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
    'by_payment_method',
      (select coalesce(jsonb_agg(jsonb_build_object('method', method, 'jobs_done', jobs_done,
                                                    'revenue_cents', revenue,
                                                    'collected_by_techs_cents', to_techs)
                                 order by rank), '[]'::jsonb)
         from methods),
    'by_lead_source',
      (select coalesce(jsonb_agg(jsonb_build_object('lead_source', lead_source, 'jobs_done', jobs_done,
                                                    'revenue_cents', revenue)
                                 order by rank), '[]'::jsonb)
         from sources),
    'by_weekday',
      (select jsonb_agg(jsonb_build_object('weekday', weekday, 'jobs_done', jobs_done,
                                           'revenue_cents', revenue) order by weekday)
         from weekdays),
    'by_hour',
      (select jsonb_agg(jsonb_build_object('hour', hour, 'jobs_done', jobs_done,
                                           'revenue_cents', revenue) order by hour)
         from hours),
    'highlights',
      case when breakdowns_of.tech is null then
        (select coalesce(jsonb_agg(item order by sort), '[]'::jsonb) from shown)
      else '[]'::jsonb end)
$$;

-- Same as 20261215003000_my_month.sql, one change: by_job_type groups by the newest version.
create or replace function analytics.my_month_of(business uuid, tech uuid, from_at timestamptz, to_at timestamptz,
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
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select l.latest_id as job_type_id, l.latest_name as job_type_name,
           sum(done.earnings_cents)::bigint as earnings
      from done
      join jobs.latest_job_types(my_month_of.business) l on l.id = done.job_type_id
     group by l.latest_id, l.latest_name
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
