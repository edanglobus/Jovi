-- B594: the Jobs table can show only the jobs whose estimate waits for an answer, with its total.
-- Spec: agent-os/specs/2026-12-25-1830-web-estimate-waiting
-- Functions only. A new column or argument means drop and create (an overload would leave two doors).
-- The argument is last and null by default, so the API version before this one still works.

drop function jobs.last_estimates(uuid, integer);
drop function jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz, timestamptz,
  boolean, boolean);

-- As 20261224130000, plus the job. analytics.money_to_act_on picks its columns by name.
create function jobs.last_estimates(business uuid, how_many integer)
returns table (job_id uuid, result text, total_cents bigint, sent_at timestamptz)
language sql stable rows 10 set search_path = '' as $$
  with newest as (
    select distinct on (e.job_id) e.id, e.job_id, e.status, e.total_cents,
           max(e.sent_at) over (partition by e.job_id) as sent_at
      from jobs.estimates e
     where e.business_id = last_estimates.business and e.status <> 'draft' and e.deleted_at is null
     order by e.job_id, e.version desc
  )
  select n.job_id, case
           when n.status = 'approved' then 'became_job'
           when n.status = 'declined' then 'declined'
           when j.status = 'done' then 'became_job'
           when j.status = 'canceled' then 'declined'
           else 'waiting'
         end, n.total_cents, n.sent_at
    from newest n
    join jobs.jobs j on j.business_id = last_estimates.business and j.id = n.job_id
   where n.sent_at is not null and j.deleted_at is null
     and (n.status in ('approved', 'declined') or j.status <> 'canceled'
          or jobs.cancel_kind(j.cancel_reason) <> 'made_by_mistake')
   order by n.sent_at desc, n.id desc
   limit last_estimates.how_many
$$;

-- As 20261224090100, with the filter. waiting_of_last: how many sent estimates to look at, null is no
-- filter. A listed job's money is then its waiting estimate, before an unpaid invoice or the quote.
create function jobs.jobs_table(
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
             when 'done' then (m.job).amount_cents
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

-- Every role first: Supabase's default privileges grant a new function to more than public.
revoke execute on function jobs.last_estimates(uuid, integer),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz, timestamptz,
  boolean, boolean, integer)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer, text[], timestamptz, timestamptz,
  boolean, boolean, integer)
  to jovi_api;
