-- The job search answers an open job's quote and, for one customer, the job's notes (B580).
-- Spec: agent-os/specs/2026-12-24-0910-customers-last-served. Functions only, no table change.

-- As 20261224090100, with quoted_price_cents and notes. Both need job.view_all in the job's business, live,
-- so a tech gets neither, also on their own job. Notes can hold a gate code: only when one customer is
-- asked, and with customer.view too.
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
                 'unpaid_cents', x.unpaid_cents)
               order by x.business_id), '[]')
                 from (select (m.job).business_id, count(*) as jobs,
                              coalesce(sum((m.job).amount_cents)
                                filter (where (m.job).status = 'done'), 0) as amount_cents,
                              coalesce(sum((m.unpaid ->> 'total_cents')::bigint), 0) as unpaid_cents
                         from matched m group by 1) x))
$$;
