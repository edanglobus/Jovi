-- B497: both job lists filter by why a job was canceled and when, so "What got away" can open the
-- jobs it counts. Spec: agent-os/specs/2026-12-23-1230-filter-cancel-reason
-- Functions only. New arguments mean drop and create (an overload would leave two doors). They go
-- last and default to null on the two the API calls, so the API version before this one still works.

drop function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
  timestamptz);
drop function jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
  timestamptz, integer, integer, timestamptz, uuid, integer);
drop function jobs.matching_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
  timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz);

-- The filter of every job list, as 20261223213200. New: cancel_kinds (jobs.cancel_kind, as the
-- card counts them), canceled_from and canceled_to match canceled jobs only, closed in [from, to).
create function jobs.matching_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz, cancel_kinds text[], canceled_from timestamptz, canceled_to timestamptz
) returns table (job jobs.jobs, start timestamptz, contact boolean)
language plpgsql stable set search_path = '' as $$
declare
  me uuid := auth.uid();
  targets uuid[];
  see_all uuid[] := platform.my_business_ids_with('job.view_all');
  see_customers uuid[] := platform.my_business_ids_with('customer.view');
  -- Own jobs need the live action for working them, as jobs.work_view does (a held job alone
  -- is not a right: the role may have lost it since).
  see_own uuid[] := platform.my_business_ids_with('job.update_status');
  pattern text;
  digits text;
  -- The job number `term` names: digits with an optional leading # (1042, #1042, # 1042).
  wanted integer;
begin
  if matching_jobs.business is null then
    targets := platform.my_business_ids();
  elsif matching_jobs.business = any (platform.my_business_ids()) then
    targets := array[matching_jobs.business];
  else
    raise exception 'not a member of this business' using errcode = 'insufficient_privilege';
  end if;
  if matching_jobs.term is not null then
    pattern := platform.like_contains(matching_jobs.term);
    digits := nullif(regexp_replace(matching_jobs.term, '[^0-9]', '', 'g'), '');
    -- Keep in sync with PHONE_SEARCH_MIN_DIGITS (@jovi/shared; job-search.repo.test.ts checks).
    if length(digits) < 4 then
      digits := null;
    end if;
    if btrim(matching_jobs.term) ~ '^#?\s*[0-9]{1,9}$' then
      wanted := regexp_replace(matching_jobs.term, '[^0-9]', '', 'g')::integer;
    end if;
  end if;

  return query
  with zones as materialized (
    -- One time zone lookup per target business, not per row.
    select t.b as business_id, identity.business_time_zone(t.b) as zone from unnest(targets) t(b)
  ),
  wanted_types as materialized (
    -- Per business, every type row whose newest version is the newest version of a given id.
    select t.b as business_id, l.id
      from unnest(targets) t(b), jobs.latest_job_types(t.b) l
     where matching_jobs.job_type_ids is not null
       and l.latest_id in (select k.latest_id from jobs.latest_job_types(t.b) k
                            where k.id = any (matching_jobs.job_type_ids))
  ),
  found_customers as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, matching_jobs.term, digits) ids(id)
     where matching_jobs.term is not null
  ),
  typed as materialized (
    -- Jobs the caller added (B435): the saved name and the customer id must not find them.
    select t.* from jobs.my_typed_contacts() t
     where matching_jobs.term is not null or matching_jobs.customer is not null
  ),
  found_phones as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, null, digits) ids(id)
     where digits is not null and exists (select 1 from typed)
  ),
  seen as (
    select j as job, jobs.job_start(j.scheduled_at, j.created_at) as start,
           jobs.sees_customer(j, see_customers) as contact
      from jobs.jobs j
      join zones z on z.business_id = j.business_id
     where j.deleted_at is null
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (matching_jobs.statuses is null or j.status = any (matching_jobs.statuses))
       and (matching_jobs.tech_ids is null or j.tech_id = any (matching_jobs.tech_ids))
       and (matching_jobs.job_type_ids is null
            or exists (select 1 from wanted_types w
                        where w.business_id = j.business_id and w.id = j.job_type_id))
       and (matching_jobs.customer is null
            or (j.customer_id = matching_jobs.customer
                and not exists (select 1 from typed t where t.job_id = j.id)))
       and (matching_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (matching_jobs.methods)))
       and (matching_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= matching_jobs.min_cents))
       and (matching_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= matching_jobs.max_cents))
       and (matching_jobs.from_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) >= matching_jobs.from_at)
       and (matching_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < matching_jobs.to_at)
       and (matching_jobs.lead_sources is null or j.lead_source = any (matching_jobs.lead_sources))
       and (matching_jobs.weekdays is null
            or extract(dow from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (matching_jobs.weekdays))
       and (matching_jobs.hours is null
            or extract(hour from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (matching_jobs.hours))
       and (matching_jobs.done_from is null
            or (j.status = 'done' and j.closed_at >= matching_jobs.done_from))
       and (matching_jobs.done_to is null
            or (j.status = 'done' and j.closed_at < matching_jobs.done_to))
       and (matching_jobs.cancel_kinds is null
            or (j.status = 'canceled'
                and jobs.cancel_kind(j.cancel_reason) = any (matching_jobs.cancel_kinds)))
       and (matching_jobs.canceled_from is null
            or (j.status = 'canceled' and j.closed_at >= matching_jobs.canceled_from))
       and (matching_jobs.canceled_to is null
            or (j.status = 'canceled' and j.closed_at < matching_jobs.canceled_to))
  )
  select s.job, s.start, s.contact from seen s
    left join typed on typed.job_id = (s.job).id
   where matching_jobs.term is null
      -- The number is not personal data: it matches without contact, exactly (not contains).
      or (s.job).number = wanted
      or (s.contact
          and ((s.job).address ilike pattern or (s.job).notes ilike pattern
               or typed.name ilike pattern
               or (typed.job_id is null
                   and exists (select 1 from found_customers f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))
               or (typed.job_id is not null
                   and exists (select 1 from found_phones f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))));
end
$$;

-- As 20261222183000, with the cancel filters.
create function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null, cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null
) returns jsonb
language sql stable security definer set search_path = '' set jit = off as $$
  with matched as materialized (
    select m.job, m.start, m.contact from jobs.matching_jobs(
      search_jobs.business, search_jobs.term, search_jobs.statuses, search_jobs.tech_ids,
      search_jobs.job_type_ids, search_jobs.customer, search_jobs.methods, search_jobs.min_cents,
      search_jobs.max_cents, search_jobs.from_at, search_jobs.to_at, search_jobs.lead_sources,
      search_jobs.weekdays, search_jobs.hours, search_jobs.done_from, search_jobs.done_to,
      search_jobs.cancel_kinds, search_jobs.canceled_from, search_jobs.canceled_to) m
  ),
  page as (
    select m.* from matched m
     where search_jobs.after_start is null
        or (m.start, (m.job).id) < (search_jobs.after_start, search_jobs.after_id)
     order by m.start desc, (m.job).id desc
     limit least(greatest(search_jobs.page_size, 1), 101)
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jobs.list_row(p.job, p.start, p.contact)
                                        order by p.start desc, (p.job).id desc), '[]') from page p),
    'totals', (select coalesce(jsonb_agg(jsonb_build_object(
                 'business_id', x.business_id, 'jobs', x.jobs, 'amount_cents', x.amount_cents)
               order by x.business_id), '[]')
                 from (select (m.job).business_id, count(*) as jobs,
                              coalesce(sum((m.job).amount_cents)
                                filter (where (m.job).status = 'done'), 0) as amount_cents
                         from matched m group by 1) x))
$$;

-- As 20261222183000, with the cancel filters.
create function jobs.jobs_table(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz,
  only_needs_you boolean, at timestamptz, after_place integer, after_days_ago integer,
  after_start timestamptz, after_id uuid, page_size integer,
  cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null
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

  with found as materialized (
    -- Every status: needs_you_jobs counts them all. Closed jobs, most rows, skip the slow call.
    select m.job, m.start, m.contact, (m.start at time zone zone)::date as day,
           case when (m.job).status not in ('done', 'canceled')
             then jobs.needs_you((m.job).status, m.start, (m.job).status_changed_at, moment,
                                 day_start) end as reason,
           case (m.job).status when 'done' then coalesce((m.job).amount_cents, 0)
                               when 'canceled' then 0
                               else coalesce((m.job).quoted_price_cents, 0) end as cents
      from jobs.matching_jobs(
      jobs_table.business, jobs_table.term, null, jobs_table.tech_ids, jobs_table.job_type_ids,
      jobs_table.customer, jobs_table.methods, jobs_table.min_cents, jobs_table.max_cents,
      jobs_table.from_at, jobs_table.to_at, jobs_table.lead_sources, jobs_table.weekdays,
      jobs_table.hours, jobs_table.done_from, jobs_table.done_to,
      jobs_table.cancel_kinds, jobs_table.canceled_from, jobs_table.canceled_to) m
  ),
  listed as materialized (
    select f.*,
           case when f.reason = 'late' then 0 when f.reason = 'no_tech' then 1
                when f.reason = 'not_closed' then 2 when f.day = today then 3
                when f.day > today then 4 else 5 end as place,
           case when f.reason is null and f.day < today then today - f.day else 0 end as days_ago
      from found f
     where (jobs_table.statuses is null or (f.job).status = any (jobs_table.statuses))
       and (f.reason is not null or jobs_table.only_needs_you is not true)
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
                jobs.list_row(p.job, p.start, p.contact) || jsonb_build_object(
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
                 'paid_cents', coalesce(sum(l.cents) filter (where (l.job).status = 'done'), 0),
                 'still_to_do_cents',
                   coalesce(sum(l.cents) filter (where (l.job).status <> 'done'), 0))
                 from listed l),
    'needs_you_jobs', (select count(f.reason) from found f),
    'all_jobs', (select count(*) from jobs.jobs j
                  where j.business_id = jobs_table.business and j.deleted_at is null))
    into answer;
  return answer;
end
$$;

-- Every role first: Supabase's default privileges grant a new function to more than public.
revoke execute on function
  jobs.matching_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
    timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz,
    text[], timestamptz, timestamptz),
  jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
    timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
    timestamptz, text[], timestamptz, timestamptz),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
    timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
    timestamptz, integer, integer, timestamptz, uuid, integer,
    text[], timestamptz, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
    timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz,
    timestamptz, text[], timestamptz, timestamptz),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer,
    timestamptz, timestamptz, text[], integer[], integer[], timestamptz, timestamptz, boolean,
    timestamptz, integer, integer, timestamptz, uuid, integer,
    text[], timestamptz, timestamptz)
  to jovi_api;
