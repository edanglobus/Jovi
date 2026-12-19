-- B71: the months archive (numbers and settlement open or closed per month) and one settlement
-- read for its Excel export. Read only, no table change.
-- Spec: agent-os/specs/2026-12-15-0800-monthly-archive

-- The ledger door for the archive: true when a move of the business written in [from, to) is in
-- no settlement (tech null: any tech's). Granted to no one; only definer functions call it.
create function ledger.unsettled_in(business uuid, from_at timestamptz, to_at timestamptz, tech uuid)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from ledger.entries e
     where e.business_id = unsettled_in.business
       and e.created_at >= unsettled_in.from_at and e.created_at < unsettled_in.to_at
       and (unsettled_in.tech is null or e.tech_id = unsettled_in.tech)
       and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id))
$$;

revoke execute on function ledger.unsettled_in(uuid, timestamptz, timestamptz, uuid)
  from public, anon, authenticated, service_role;

-- The jobs door for the settlement export: the named jobs of a business with their closed time,
-- job type, amount, tech and customer name. Granted to no one; only definer functions call it.
create function jobs.settled_rows(business uuid, ids uuid[])
returns table (id uuid, closed_at timestamptz, job_type text, amount_cents bigint, tech_id uuid,
               customer_name text)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, t.name, j.amount_cents, j.tech_id, c.name
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
    left join customers.customers c on c.id = j.customer_id and c.business_id = j.business_id
   where j.business_id = settled_rows.business and j.id = any (settled_rows.ids)
$$;

revoke execute on function jobs.settled_rows(uuid, uuid[]) from public, anon, authenticated, service_role;

-- Every month from the current one back to the business's first (business time zone), newest
-- first, at most 120 (HISTORY_MAX_MONTHS in @jovi/shared). Numbers as analytics.month_numbers;
-- settlement open while the month is not over or a move written in it is unsettled. Any live
-- member reads; analytics.view_all widens it from their own jobs and moves to the business.
create function analytics.history_months(business uuid) returns jsonb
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

-- One settlement for its Excel export, read-only. Same caller rule and settlement object as
-- ledger.settlement_view (42501 without balance.view_own, not_found for another tech's without
-- balance.view_all). A customer name follows searchJobs: hidden from a caller without
-- job.view_all once their job closed 24 hours ago (TECH_CONTACT_HOURS in @jovi/shared).
create function analytics.settlement_export(business uuid, settlement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  viewed jsonb;
  see_customers boolean;
  me uuid := auth.uid();
begin
  viewed := ledger.settlement_view(settlement_export.business, settlement_export.settlement);
  if viewed ->> 'outcome' <> 'ok' then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  see_customers := platform.can(settlement_export.business, 'job.view_all');
  return (
    with moves as (
      select (e ->> 'id')::uuid as id, (e ->> 'job_id')::uuid as job_id, e ->> 'kind' as kind,
             (e ->> 'cents')::bigint as cents, (e ->> 'created_at')::timestamptz as created_at
        from jsonb_array_elements(viewed -> 'entries') e
    ), job_rows as (
      select r.* from jobs.settled_rows(settlement_export.business,
                                        array(select distinct m.job_id from moves m where m.job_id is not null)) r
    )
    select jsonb_build_object(
      'outcome', 'ok',
      'time_zone', identity.business_time_zone(settlement_export.business),
      'tech_name', identity.member_name(settlement_export.business, (viewed #>> '{settlement,tech_id}')::uuid),
      'settlement', viewed -> 'settlement',
      'moves', coalesce((
        select jsonb_agg(jsonb_build_object('id', m.id, 'job_id', m.job_id, 'kind', m.kind,
                                            'cents', m.cents, 'created_at', m.created_at,
                                            'job_type', j.job_type)
                         order by m.created_at desc, m.id desc)
          from moves m left join job_rows j on j.id = m.job_id), '[]'),
      'jobs', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', j.id, 'closed_at', j.closed_at, 'job_type', j.job_type,
                 'customer_name',
                   case when see_customers
                          or (j.tech_id = me and (j.closed_at is null or j.closed_at > now() - interval '24 hours'))
                        then j.customer_name end,
                 'amount_cents', j.amount_cents,
                 'move_cents', (select sum(m.cents) from moves m where m.job_id = j.id))
               order by j.closed_at desc nulls last, j.id desc)
          from job_rows j), '[]')));
end
$$;

revoke execute on function analytics.settlement_export(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function analytics.settlement_export(uuid, uuid) to jovi_api;
