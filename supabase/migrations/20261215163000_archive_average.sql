-- B210: the months archive also answers average_cents per month (as analytics.numbers_of: half
-- up, null with no job done). Same function as 20261215090000 plus that one key.
-- Spec: agent-os/specs/2026-12-15-1630-archive-avg-ticket

-- Every month from the current one back to the business's first (business time zone), newest
-- first, at most 120 (HISTORY_MAX_MONTHS in @jovi/shared). Numbers as analytics.month_numbers;
-- settlement open while the month is not over or a move written in it is unsettled. Any live
-- member reads; analytics.view_all widens it from their own jobs and moves to the business.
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
          select analytics.numbers_of(history_months.business, m.from_at, m.to_at, tech) as numbers) n),
      '[]'));
end
$$;

revoke execute on function analytics.history_months(uuid) from public, anon, authenticated, service_role;
grant execute on function analytics.history_months(uuid) to jovi_api;
