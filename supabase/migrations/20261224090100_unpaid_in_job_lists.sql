-- B564: both job lists say which jobs have an unpaid invoice, filter by it and add it up.
-- Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists
-- Functions only. New arguments mean drop and create (an overload would leave two doors). They go
-- last and default to null on the two the API calls, so the API version before this one still works.

drop function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
  timestamptz, text[], timestamptz, timestamptz);
drop function jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz, timestamptz);
drop function jobs.list_row(jobs.jobs, timestamptz, boolean);

-- Door of documents: every unpaid invoice of these businesses, at most one per job. The one place that
-- says what unpaid is: a sent version not marked paid. Checks no right: the caller of the door does.
-- rows: a handful per business; the default of 1,000 misleads the planner. hot_query_plans.sql has
-- the same query.
create function documents.unpaid_invoices(businesses uuid[])
returns table (business_id uuid, job_id uuid, invoice_id uuid, number integer, total_cents bigint)
language sql stable rows 20 set search_path = '' as $$
  select i.business_id, i.job_id, i.id, i.number, i.total_cents from documents.invoices i
   where i.business_id = any (unpaid_invoices.businesses) and i.status = 'sent'
     and i.deleted_at is null
$$;

-- The unpaid invoices the caller may know of, in `business` or (null) all of theirs: only with
-- job.close there now, as jobs.estimate_job asks for the invoice itself. Call it once per list, and
-- join it only to jobs the caller sees.
create function jobs.my_unpaid_invoices(business uuid)
returns table (business_id uuid, job_id uuid, invoice jsonb)
language sql stable rows 20 set search_path = '' as $$
  select u.business_id, u.job_id,
         jsonb_build_object('id', u.invoice_id, 'number', u.number, 'total_cents', u.total_cents)
    from documents.unpaid_invoices(array(
      select mine.id from unnest(platform.my_business_ids_with('job.close')) mine(id)
       where my_unpaid_invoices.business is null or mine.id = my_unpaid_invoices.business)) u
$$;

-- As 20261223213200, with `unpaid`, from jobs.my_unpaid_invoices.
create function jobs.list_row(
  job jobs.jobs, start timestamptz, contact boolean, unpaid jsonb
) returns jsonb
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
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid)
$$;

-- As 20261223232000, with the unpaid invoices.
create function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null, cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null
) returns jsonb
language sql stable security definer set search_path = '' set jit = off as $$
  with owed as materialized (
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
    'items', (select coalesce(jsonb_agg(jobs.list_row(p.job, p.start, p.contact, p.unpaid)
                                        order by p.start desc, (p.job).id desc), '[]') from page p),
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

-- As 20261223232000, with the unpaid invoices. with_unpaid is an app that knows them: a done job with
-- one needs you (last, oldest start first), and a job's money is its unpaid invoice before anything
-- else. Without it the reasons, groups and money are as before. Unpaid is place 2 with days_ago 1, so
-- no place moves: a cursor may cross a deploy.
create function jobs.jobs_table(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz,
  only_needs_you boolean, at timestamptz, after_place integer, after_days_ago integer,
  after_start timestamptz, after_id uuid, page_size integer,
  cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null, with_unpaid boolean default null
) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  zone text;
  moment timestamptz := coalesce(jobs_table.at, now());
  today date;
  day_start timestamptz;
  see_phones boolean := platform.can(jobs_table.business, 'team.manage');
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
  found as materialized (
    -- Every status: needs_you_jobs counts them all. Closed jobs, most rows, skip the slow call.
    select m.job, m.start, m.contact, owed.invoice as unpaid, owed.cents as unpaid_cents,
           (m.start at time zone zone)::date as day,
           case when (m.job).status not in ('done', 'canceled')
             then jobs.needs_you((m.job).status, m.start, (m.job).status_changed_at, moment,
                                 day_start)
                when (m.job).status = 'done' and owed.cents is not null then 'unpaid' end as reason,
           coalesce(owed.cents, case (m.job).status
             when 'done' then (m.job).amount_cents
             when 'canceled' then 0 else (m.job).quoted_price_cents end, 0) as cents
      from jobs.matching_jobs(
      jobs_table.business, jobs_table.term, null, jobs_table.tech_ids, jobs_table.job_type_ids,
      jobs_table.customer, jobs_table.methods, jobs_table.min_cents, jobs_table.max_cents,
      jobs_table.from_at, jobs_table.to_at, jobs_table.lead_sources, jobs_table.weekdays,
      jobs_table.hours, jobs_table.done_from, jobs_table.done_to,
      jobs_table.cancel_kinds, jobs_table.canceled_from, jobs_table.canceled_to) m
      left join owed on owed.business_id = (m.job).business_id and owed.job_id = (m.job).id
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

-- Every role first: Supabase's default privileges grant a new function to more than public.
revoke execute on function documents.unpaid_invoices(uuid[]), jobs.my_unpaid_invoices(uuid),
  jobs.list_row(jobs.jobs, timestamptz, boolean, jsonb),
  jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
  timestamptz, text[], timestamptz, timestamptz, boolean),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz,
  timestamptz, boolean, boolean)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
  timestamptz, text[], timestamptz, timestamptz, boolean),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz,
  timestamptz, boolean, boolean)
  to jovi_api;
