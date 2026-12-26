-- B721: the tax of B718 in the job lists, the settle-ups, what came in, the month and the forecast.
-- Functions only: it writes no row. A price stays before tax with `tax_cents` next to it; a sum of what came in has it.
-- A done job from before B718 has no tax_cents: it counts as 0. An open or canceled job's tax is null.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md

-- As 20261225210000, plus tax_cents.
create or replace function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean, unpaid jsonb)
 returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', job.id, 'business_id', job.business_id, 'number', job.number, 'status', job.status,
    'urgent', job.urgent,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                   from jobs.job_types t
                  where t.business_id = job.business_id and t.id = job.job_type_id),
    'customer_id', jobs.customer_id_seen(job),
    'customer_name', case when contact
      then jobs.contact_seen(job) ->> 'name' end,
    'address', case when contact then job.address end,
    'tech_id', job.tech_id,
    'tech_name', case when job.tech_id is not null
      then identity.member_name(job.business_id, job.tech_id) end,
    'start', start, 'closed_at', job.closed_at,
    -- Only when the job stands somewhere else than planned.
    'planned_start', nullif(jobs.job_start(job.scheduled_at, job.created_at), start),
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'tax_cents', case when job.status = 'done' then coalesce(job.tax_cents, 0) end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid)
$$;

-- As 20261226180100, plus tax_cents in the totals.
create or replace function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null, cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null
) returns jsonb
language sql stable security definer set search_path = '' set jit = off as $$
  with rights as materialized (
    select platform.my_business_ids_with('job.view_all') as see_all,
           platform.my_business_ids_with('customer.view') as see_customers
  ),
  owed as materialized (
    select o.* from jobs.my_unpaid_invoices(search_jobs.business) o
  ),
  matched as materialized (
    select m.job, m.start, m.contact, owed.invoice as unpaid from jobs.matching_jobs(
      search_jobs.business, search_jobs.term, search_jobs.statuses, search_jobs.tech_ids,
      search_jobs.job_type_ids, search_jobs.customer, search_jobs.methods, search_jobs.min_cents,
      search_jobs.max_cents, search_jobs.from_at, search_jobs.to_at, search_jobs.lead_sources,
      search_jobs.weekdays, search_jobs.hours, search_jobs.done_from, search_jobs.done_to,
      search_jobs.cancel_kinds, search_jobs.canceled_from, search_jobs.canceled_to) m
      left join owed on owed.business_id = (m.job).business_id and owed.job_id = (m.job).id
     where owed.invoice is not null or search_jobs.only_unpaid is not true
  ),
  page as (
    select m.* from matched m
     where search_jobs.after_start is null
        or (m.start, (m.job).id) < (search_jobs.after_start, search_jobs.after_id)
     order by m.start desc, (m.job).id desc
     limit least(greatest(search_jobs.page_size, 1), 101)
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(
                jobs.list_row(p.job, p.start, p.contact, p.unpaid) || jsonb_build_object(
                  'quoted_price_cents', case when (p.job).status not in ('done', 'canceled')
                                              and (p.job).business_id = any (r.see_all)
                    then (p.job).quoted_price_cents end,
                  'notes', case when search_jobs.customer is not null
                                 and (p.job).business_id = any (r.see_all)
                                 and (p.job).business_id = any (r.see_customers)
                    then (p.job).notes end)
                order by p.start desc, (p.job).id desc), '[]') from page p cross join rights r),
    'totals', (select coalesce(jsonb_agg(jsonb_build_object(
                 'business_id', x.business_id, 'jobs', x.jobs, 'amount_cents', x.amount_cents,
                 'tax_cents', x.tax_cents,
                 'unpaid_cents', x.unpaid_cents)
               order by x.business_id), '[]')
                 from (select (m.job).business_id, count(*) as jobs,
                              coalesce(sum((m.job).amount_cents)
                                filter (where (m.job).status = 'done'), 0) as amount_cents,
                              coalesce(sum((m.job).tax_cents)
                                filter (where (m.job).status = 'done'), 0) as tax_cents,
                              coalesce(sum((m.unpaid ->> 'total_cents')::bigint), 0) as unpaid_cents
                         from matched m group by 1) x))
$$;

-- As 20261225183000, plus the tax in a done job's money (unpaid had it already).
create or replace function jobs.jobs_table(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz,
  only_needs_you boolean, at timestamptz, after_place integer, after_days_ago integer,
  after_start timestamptz, after_id uuid, page_size integer,
  cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null, with_unpaid boolean default null,
  waiting_of_last integer default null
) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  zone text;
  moment timestamptz := coalesce(jobs_table.at, now());
  today date;
  day_start timestamptz;
  see_phones boolean := platform.can(jobs_table.business, 'team.manage');
  -- An estimate asks job.close, as jobs.my_unpaid_invoices does for an invoice.
  see_waiting boolean := jobs_table.waiting_of_last is not null
                         and platform.can(jobs_table.business, 'job.close');
  answer jsonb;
begin
  if not platform.can(jobs_table.business, 'job.view_all') then
    raise exception 'no job.view_all in this business' using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(jobs_table.business);
  today := (moment at time zone zone)::date;
  day_start := today::timestamp at time zone zone;

  with owed as materialized (
    select o.*, case when jobs_table.with_unpaid then (o.invoice ->> 'total_cents')::bigint end as cents
      from jobs.my_unpaid_invoices(jobs_table.business) o
  ),
  -- Not read at all without the filter: a null limit would read every estimate.
  waiting as materialized (
    select e.job_id, e.total_cents as cents
      from jobs.last_estimates(jobs_table.business, jobs_table.waiting_of_last) e
     where see_waiting and e.result = 'waiting'
  ),
  found as materialized (
    -- Every status: needs_you_jobs counts them all. Closed jobs, most rows, skip the slow call.
    select m.job, m.start, m.contact, owed.invoice as unpaid,
           case when waiting.job_id is null then owed.cents end as unpaid_cents,
           waiting.cents as waiting_cents,
           (m.start at time zone zone)::date as day,
           case when (m.job).status not in ('done', 'canceled')
             then jobs.needs_you((m.job).status, m.start, (m.job).status_changed_at, moment,
                                 day_start)
                when (m.job).status = 'done' and owed.cents is not null then 'unpaid' end as reason,
           coalesce(waiting.cents, owed.cents, case (m.job).status
             when 'done' then (m.job).amount_cents + coalesce((m.job).tax_cents, 0)
             when 'canceled' then 0 else (m.job).quoted_price_cents end, 0) as cents
      from jobs.matching_jobs(
      jobs_table.business, jobs_table.term, null, jobs_table.tech_ids, jobs_table.job_type_ids,
      jobs_table.customer, jobs_table.methods, jobs_table.min_cents, jobs_table.max_cents,
      jobs_table.from_at, jobs_table.to_at, jobs_table.lead_sources, jobs_table.weekdays,
      jobs_table.hours, jobs_table.done_from, jobs_table.done_to,
      jobs_table.cancel_kinds, jobs_table.canceled_from, jobs_table.canceled_to) m
      left join owed on owed.business_id = (m.job).business_id and owed.job_id = (m.job).id
      left join waiting on waiting.job_id = (m.job).id
     where waiting.job_id is not null or jobs_table.waiting_of_last is null
  ),
  listed as materialized (
    select f.*,
           case when f.reason = 'late' then 0 when f.reason = 'no_tech' then 1
                when f.reason in ('not_closed', 'unpaid') then 2 when f.day = today then 3
                when f.day > today then 4 else 5 end as place,
           case when f.reason = 'unpaid' then 1
                when f.reason is null and f.day < today then today - f.day else 0 end as days_ago
      from found f
     where (jobs_table.statuses is null or (f.job).status = any (jobs_table.statuses))
       and (f.reason is not null or jobs_table.only_needs_you is not true)
       and (f.unpaid is not null or jobs_table.only_unpaid is not true)
  ),
  page as (
    select l.* from listed l
     where jobs_table.after_id is null
        or (l.place, l.days_ago, l.start, (l.job).id)
           > (jobs_table.after_place, jobs_table.after_days_ago, jobs_table.after_start,
              jobs_table.after_id)
     order by l.place, l.days_ago, l.start, (l.job).id
     limit least(greatest(jobs_table.page_size, 1), 101)
  ),
  groups as (
    select case when l.reason is null then l.day end as day, count(*) as jobs,
           sum(l.cents) as cents, min(l.place) as place, min(l.days_ago) as days_ago
      from listed l group by 1
  )
  select jsonb_build_object(
    'moment', moment, 'time_zone', zone, 'today', today,
    'items', (select coalesce(jsonb_agg(
                jobs.list_row(p.job, p.start, p.contact, p.unpaid) || jsonb_build_object(
                  'day', p.day, 'needs_you', p.reason, 'place', p.place, 'days_ago', p.days_ago,
                  'late_since', jobs.late_since((p.job).status, p.start,
                                                (p.job).status_changed_at, moment),
                  'quoted_price_cents', case when (p.job).status not in ('done', 'canceled')
                    then (p.job).quoted_price_cents end,
                  'waiting_estimate_cents', p.waiting_cents,
                  'tech_phone', case when see_phones
                                      and (p.job).status in ('accepted', 'on_the_way', 'arrived')
                    then identity.member_phone((p.job).business_id, (p.job).tech_id) end)
                order by p.place, p.days_ago, p.start, (p.job).id), '[]') from page p),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object(
                 'day', g.day, 'jobs', g.jobs, 'total_cents', g.cents)
               order by g.place, g.days_ago, g.day), '[]')
                 from groups g
                where exists (select 1 from page p
                               where (case when p.reason is null then p.day end)
                                     is not distinct from g.day)),
    'totals', (select jsonb_build_object(
                 'jobs', count(*),
                 'paid_cents', coalesce(sum(l.cents) filter (
                   where (l.job).status = 'done' and l.unpaid_cents is null), 0),
                 'unpaid_cents', coalesce(sum(l.unpaid_cents), 0),
                 'still_to_do_cents', coalesce(sum(l.cents) filter (
                   where (l.job).status <> 'done' and l.unpaid_cents is null), 0))
                 from listed l),
    'needs_you_jobs', (select count(f.reason) from found f),
    'all_jobs', (select count(*) from jobs.jobs j
                  where j.business_id = jobs_table.business and j.deleted_at is null))
    into answer;
  return answer;
end
$$;

-- As 20261219100000, plus tax_cents.
drop function jobs.settle_up_rows(uuid, uuid[]);
create function jobs.settle_up_rows(business uuid, ids uuid[])
returns table (id uuid, number integer, job_type text, closed_at timestamptz, payment_method text,
               amount_cents bigint, status text, parts_paid_cents bigint, tech_share_cents bigint,
               tax_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.number, t.name, j.closed_at, j.payment_method, j.amount_cents, j.status::text,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0)::bigint,
         j.tech_share_cents,
         case when j.status = 'done' then coalesce(j.tax_cents, 0) end
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
   where j.business_id = settle_up_rows.business and j.id = any (settle_up_rows.ids)
$$;

-- As 20261225230000, plus tax_cents.
drop function jobs.settled_rows(uuid, uuid[]);
create function jobs.settled_rows(business uuid, ids uuid[])
returns table (id uuid, closed_at timestamptz, job_type text, amount_cents bigint, tech_id uuid,
               customer_name text, tax_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, t.name, j.amount_cents, j.tech_id,
         case when jobs.sees_customer(j, (select platform.my_business_ids_with('customer.view')))
              then coalesce(c.name, c.company) end,
         case when j.status = 'done' then coalesce(j.tax_cents, 0) end
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
    left join customers.customers c on c.id = j.customer_id and c.business_id = j.business_id
   where j.business_id = settled_rows.business and j.id = any (settled_rows.ids)
$$;

-- As 20261226160000, plus tax_cents, shown as tech_percent is.
drop function jobs.money_rows(uuid, uuid[]);
create function jobs.money_rows(business uuid, ids uuid[])
returns table (id uuid, number integer, job_type_name text, customer_name text, address text,
               closed_at timestamptz, tech_id uuid, tech_percent smallint, done boolean,
               tax_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.number, t.name,
         case when s.sees then case when a.job_id is not null then a.name else c.name end end,
         case when s.sees then nullif(j.address, 'erased') end,
         j.closed_at, j.tech_id,
         case when (select platform.can(money_rows.business, 'job.view_all')) then j.tech_percent end,
         j.status = 'done' and j.deleted_at is null,
         case when j.status = 'done' and (select platform.can(money_rows.business, 'job.view_all'))
              then coalesce(j.tax_cents, 0) end
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    cross join lateral (
      select jobs.sees_customer(j, (select platform.my_business_ids_with('customer.view'))) as sees) s
    left join customers.contacts_of(money_rows.business, array(
      select x.customer_id from jobs.jobs x
       where x.business_id = money_rows.business and x.id = any (money_rows.ids))) c
      on c.id = j.customer_id
    left join jobs.my_typed_contacts() a on a.business_id = j.business_id and a.job_id = j.id
   where j.business_id = money_rows.business and j.id = any (money_rows.ids)
$$;

-- As 20261226150000, plus the job's own rate and if the business splits the tax.
drop function jobs.booked_in(uuid, timestamptz, timestamptz);
create function jobs.booked_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (start_at timestamptz, tech_id uuid, quoted_price_cents bigint, job_percent smallint,
               job_type_percent smallint, tech_percent smallint, customer_id uuid,
               tax_basis_points integer, tech_shares_tax boolean)
language sql stable set search_path = '' as $$
  select jobs.job_start(j.scheduled_at, j.created_at), j.tech_id, j.quoted_price_cents,
         case when (s.percents ->> 'tech_owns')::boolean then 0::smallint else j.job_percent end,
         jobs.job_type_percent(j.business_id, j.job_type_id),
         (s.percents ->> 'tech_percent')::smallint,
         j.customer_id, j.tax_basis_points, (s.percents ->> 'tech_shares_tax')::boolean
    from jobs.jobs j
    cross join lateral (select identity.split_percents(j.business_id, j.tech_id) as percents offset 0) s
   where j.business_id = booked_in.business and j.deleted_at is null
     and j.status not in ('done', 'canceled')
     and jobs.job_start(j.scheduled_at, j.created_at) >= booked_in.from_at
     and jobs.job_start(j.scheduled_at, j.created_at) < booked_in.to_at
$$;

-- The tax of the jobs done from from_at and before to_at, by the time of the close: the state gets it all, also
-- when a tech shares it, still holds the cash, or the customer didn't pay yet.
create function jobs.tax_in(business uuid, from_at timestamptz, to_at timestamptz) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(j.tax_cents), 0)::bigint
    from jobs.jobs j
   where j.business_id = tax_in.business and j.deleted_at is null and j.status = 'done'
     and j.closed_at >= tax_in.from_at and j.closed_at < tax_in.to_at
$$;

-- A dropped function loses its revokes. Only the functions below and definer functions call these.
revoke execute on function
  jobs.settle_up_rows(uuid, uuid[]), jobs.settled_rows(uuid, uuid[]), jobs.money_rows(uuid, uuid[]),
  jobs.booked_in(uuid, timestamptz, timestamptz), jobs.tax_in(uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261219100000, plus tax_cents on each job.
create or replace function analytics.settle_up(business uuid, settlement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved ledger.settlements;
begin
  if me is null or not platform.can(settle_up.business, 'balance.view_own') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from ledger.settlements s
   where s.id = settle_up.settlement and s.business_id = settle_up.business;
  if not found or (saved.tech_id <> me and not platform.can(settle_up.business, 'balance.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', identity.business_time_zone(settle_up.business),
    'closed_by_name', identity.member_name(settle_up.business, saved.closed_by),
    'settle_up', ledger.settle_up_answer(saved)
                 || jsonb_build_object('tech_name', identity.member_name(settle_up.business, saved.tech_id)),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'job_id', j.id, 'number', j.number, 'job_type', j.job_type, 'closed_at', j.closed_at,
               'payment_method', j.payment_method, 'amount_cents', j.amount_cents,
               'tax_cents', j.tax_cents,
               'status', j.status, 'parts_paid_cents', j.parts_paid_cents,
               'tech_share_cents', j.tech_share_cents)
             order by j.closed_at desc nulls last, j.id desc)
        from jobs.settle_up_rows(settle_up.business,
               array(select distinct e.job_id from ledger.settlement_entries se
                       join ledger.entries e on e.id = se.entry_id
                      where se.settlement_id = saved.id and e.job_id is not null)) j), '[]'));
end
$$;

-- As 20261223204000, plus tax_cents on each job.
create or replace function analytics.settlement_export(business uuid, settlement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  viewed jsonb;
begin
  viewed := ledger.settlement_view(settlement_export.business, settlement_export.settlement);
  if viewed ->> 'outcome' <> 'ok' then
    return jsonb_build_object('outcome', 'not_found');
  end if;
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
                 'customer_name', j.customer_name,
                 'amount_cents', j.amount_cents, 'tax_cents', j.tax_cents,
                 'move_cents', (select sum(m.cents) from moves m where m.job_id = j.id))
               order by j.closed_at desc nulls last, j.id desc)
          from job_rows j), '[]')));
end
$$;

-- As 20261226160000, plus tax_cents: the job's whole tax, also when only a correction is open.
create or replace function ledger.jobs_to_settle(business uuid, per_group integer) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off
  set plan_cache_mode = force_custom_plan as $$
declare
  zone text;
  today date;
  sees_customers_owe boolean;
  owners uuid[];
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(jobs_to_settle.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(jobs_to_settle.business, 'balance.view_all') then
    raise exception 'only someone who sees every balance reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers_owe := platform.can(jobs_to_settle.business, 'job.close');
  zone := identity.business_time_zone(jobs_to_settle.business);
  today := (now() at time zone zone)::date;
  owners := identity.owner_ids(jobs_to_settle.business);
  return (
    with open_moves as materialized (
      -- The same open entries as ledger.balances, summed per job; every entry has a job.
      select s.tech_id, s.job_id, s.cents
        from (select e.tech_id, e.job_id, sum(e.cents)::bigint as cents,
                     sum(sum(e.cents)) over (partition by e.tech_id) as balance
                from ledger.entries e
               where e.business_id = jobs_to_settle.business
                 and not exists (select 1 from ledger.settlement_entries se
                                  where se.business_id = jobs_to_settle.business and se.entry_id = e.id)
               group by e.tech_id, e.job_id) s
       where s.tech_id <> all (owners) or (s.balance <> 0 and s.cents <> 0)
    ), invoices as materialized (
      select u.job_id, u.sent_at, u.total_cents, u.invoice_id, u.number
        from documents.unpaid_sent(jobs_to_settle.business) u
       where sees_customers_owe
    ), job_rows as materialized (
      select r.* from jobs.money_rows(jobs_to_settle.business, array(
        select o.job_id from open_moves o
        union select i.job_id from invoices i)) r
    ), unpaid as materialized (
      select i.job_id, i.total_cents, i.invoice_id, i.number as invoice_number,
             greatest(today - (i.sent_at at time zone zone)::date, 0) as days,
             row_number() over (order by i.sent_at, i.number) as place
        from invoices i
        join job_rows r on r.id = i.job_id and r.done
    ), techs as (
      select o.tech_id, identity.member_name(jobs_to_settle.business, o.tech_id) as tech_name,
             sum(o.cents)::bigint as total_cents, count(*) as job_count
        from open_moves o
       group by o.tech_id
    ), lines as (
      select null::uuid as group_tech, u.job_id, u.total_cents as cents, u.place,
             jsonb_build_object('id', u.invoice_id, 'number', u.invoice_number, 'days', u.days) as invoice,
             exists (select 1 from open_moves o where o.job_id = u.job_id) as both_open
        from unpaid u
      union all
      select o.tech_id, o.job_id, o.cents,
             row_number() over (partition by o.tech_id order by r.closed_at desc, r.number desc),
             null, exists (select 1 from unpaid u where u.job_id = o.job_id)
        from open_moves o
        join job_rows r on r.id = o.job_id
    ), shown as (
      select l.group_tech, jsonb_agg(jsonb_build_object(
               'job_id', r.id, 'job_number', r.number, 'job_type_name', r.job_type_name,
               'customer_name', r.customer_name, 'address', r.address, 'closed_at', r.closed_at,
               'tech_id', r.tech_id,
               'tech_name', identity.member_name(jobs_to_settle.business, r.tech_id),
               -- 0 on an owner's job means no split; an old split still shows.
               'tech_percent', case when r.tech_percent <> 0 or r.tech_id <> all (owners)
                                    then r.tech_percent end,
               'tax_cents', r.tax_cents,
               'cents', l.cents, 'both_open', l.both_open,
               -- Only a job whose tech side is closed; an owner's job without a split has none.
               'settled_at', case when l.group_tech is null and not l.both_open then (
                 select max(s.closed_at)
                   from ledger.entries e
                   join ledger.settlement_entries se on se.business_id = e.business_id and se.entry_id = e.id
                   join ledger.settlements s on s.business_id = e.business_id and s.id = se.settlement_id
                  where e.business_id = jobs_to_settle.business and e.job_id = r.id
                    and (e.cents <> 0 or r.tech_id <> all (owners))) end,
               'invoice', l.invoice) order by l.place) as jobs
        from lines l
        join job_rows r on r.id = l.job_id
       where l.place <= jobs_to_settle.per_group
       group by l.group_tech
    ), groups as (
      select 0 as part, null::uuid as tech_id, null::text as tech_name,
             sum(u.total_cents)::bigint as total_cents, count(*) as job_count
        from unpaid u
      having count(*) > 0
      union all
      select 1, t.tech_id, t.tech_name, t.total_cents, t.job_count from techs t
    )
    select jsonb_build_object(
      'outcome', 'ok',
      'counts', jsonb_build_object(
        'all', (select count(*) from (select o.job_id from open_moves o
                                      union select u.job_id from unpaid u) a),
        'techs', (select count(distinct o.job_id) from open_moves o),
        'customers', (select count(*) from unpaid)),
      'totals', jsonb_build_object(
        'techs_owe_cents', (select coalesce(sum(-t.total_cents), 0) from techs t where t.total_cents < 0),
        'you_owe_cents', (select coalesce(sum(t.total_cents), 0) from techs t where t.total_cents > 0),
        'customers_owe_cents', case when sees_customers_owe
                                    then (select coalesce(sum(u.total_cents), 0) from unpaid u) end),
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'kind', case g.part when 0 then 'customers' else 'tech' end,
                 'tech_id', g.tech_id, 'tech_name', g.tech_name, 'total_cents', g.total_cents,
                 'job_count', g.job_count,
                 'settled_at', (select max(s.closed_at) from ledger.settlements s
                                 where s.business_id = jobs_to_settle.business and s.tech_id = g.tech_id),
                 'jobs', coalesce(w.jobs, '[]'))
                 order by g.part, abs(g.total_cents) desc, g.tech_name, g.tech_id), '[]')
          from groups g
          left join shown w on w.group_tech is not distinct from g.tech_id)));
end
$$;

-- As 20261220180100, plus the tax in money_in.
create or replace function jobs.day_summary(business uuid, at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text := identity.business_time_zone(day_summary.business);
  day date := (day_summary.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
  stuck_after constant interval := interval '60 minutes'; -- on the way this long is stuck (B14)
begin
  return jsonb_build_object(
    'day', day,
    'jobs_done', (select count(*)::int from jobs.jobs j
                   where j.business_id = day_summary.business and j.deleted_at is null
                     and j.status = 'done' and j.closed_at >= day_start
                     and j.closed_at < day_end and j.closed_at <= day_summary.at),
    'money_in', (select coalesce(jsonb_agg(jsonb_build_object('method', m.method, 'cents', m.cents)
                                           -- Must match paymentMethods in
                                           -- packages/shared/src/contract/jobs.ts.
                                           order by array_position(
                                             array['cash', 'card', 'check', 'zelle', 'venmo'],
                                             m.method)), '[]')
                   from (select j.payment_method as method, sum(j.amount_cents + coalesce(j.tax_cents, 0))::bigint as cents
                           from jobs.jobs j
                          where j.business_id = day_summary.business and j.deleted_at is null
                            and j.status = 'done' and j.closed_at >= day_start
                            and j.closed_at < day_end and j.closed_at <= day_summary.at
                            and j.payment_method is not null and j.amount_cents is not null
                          group by j.payment_method) m),
    'open', (select count(*)::int from jobs.jobs j
              where j.business_id = day_summary.business and j.deleted_at is null
                and j.status not in ('done', 'canceled')
                and (j.scheduled_at is null or j.scheduled_at <= day_summary.at)),
    'stuck', (select count(*)::int from jobs.jobs j
               where j.business_id = day_summary.business and j.deleted_at is null
                 and j.status = 'on_the_way'
                 and (j.scheduled_at is null or j.scheduled_at <= day_summary.at)
                 and j.status_changed_at <= day_summary.at - stuck_after));
end
$$;

-- As 20261218160218, plus tax_cents, shown as the amount is.
create or replace function jobs.closed_notice_seen_by_caller(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'number', j.number,
           'amount_cents', case when j.status = 'done'
                                 and platform.can(j.business_id, 'balance.view_all')
                                then j.amount_cents end,
           'tax_cents', case when j.status = 'done'
                              and platform.can(j.business_id, 'balance.view_all')
                             then coalesce(j.tax_cents, 0) end)
    from jobs.jobs j
   where j.business_id = closed_notice_seen_by_caller.business
     and j.id = closed_notice_seen_by_caller.job
     and j.deleted_at is null
     and j.business_id = any (platform.my_business_ids())
     and platform.can(j.business_id, 'job.view_all')
$$;

-- As 20261223213300, plus tax_cents.
create or replace function messaging.notifications_page(business uuid, before_at timestamptz,
                                                        before_id uuid, max_rows integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p)
                     || jsonb_build_object(
                          'business_name', identity.business_name(p.business_id),
                          'job_title', case when p.job_id is not null
                                            then jobs.title_seen_by_caller(p.business_id, p.job_id) end,
                          'job_number', c.seen -> 'number',
                          'amount_cents', c.seen -> 'amount_cents',
                          'tax_cents', c.seen -> 'tax_cents')
                     -- Only on rows about an export, so every other row answers as before.
                     || case when p.export_id is not null
                             then jsonb_build_object('export_id', p.export_id) else '{}' end
                     || case when p.category = 'job_added'
                             then jsonb_build_object('added_job',
                                    jobs.added_notice_seen_by_caller(p.business_id, p.job_id))
                             else '{}' end
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p
      cross join lateral (
        select case when p.category = 'job_closed' and p.job_id is not null
                    then jobs.closed_notice_seen_by_caller(p.business_id, p.job_id) end as seen) c),
    '[]'));
end
$$;

-- As 20261223090000, plus tax_to_hand_over_cents and the tax of booked jobs.
create or replace function analytics.owner_insights_on(business uuid, month text, tech uuid, today date) returns jsonb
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
             'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent,
             'tax_basis_points', b.tax_basis_points, 'tech_shares_tax', b.tech_shares_tax)), '[]')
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
    'tax_to_hand_over_cents', case when owner_insights_on.tech is null then
      jobs.tax_in(owner_insights_on.business, first_day::timestamp at time zone zone,
                  next_month::timestamp at time zone zone) end,
    'booked', booked,
    'jobs_ever', jobs_ever,
    'first_jobs', first_jobs) || sums;
end
$$;

-- As 20261223205000, plus the tax of booked jobs.
create or replace function analytics.own_month_on(business uuid, tech uuid, month text, today date) returns jsonb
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
             'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent,
             'tax_basis_points', b.tax_basis_points, 'tech_shares_tax', b.tech_shares_tax)), '[]')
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

-- As 20261223203000, plus the tax of booked jobs.
create or replace function analytics.returning_customers_on(business uuid, month text, sees_customers boolean, today date)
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
                            'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent,
                            'tax_basis_points', b.tax_basis_points, 'tech_shares_tax', b.tech_shares_tax)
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
