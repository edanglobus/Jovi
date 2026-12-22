-- B371: one read for the Jobs table: rows, groups, totals and what needs the owner.
-- Spec: agent-os/specs/2026-12-22-1800-jobs-table-api
-- Functions only: no table, column, index or RLS change. jobs.search_jobs keeps its arguments and
-- answer; its filter moves to jobs.matching_jobs, so the two lists never disagree.

-- Since when a job is late at the moment `at`, or null: taken and 15 minutes past its start, or
-- 60 minutes on the way (the rule of jobs.stuck_since; jobs_table.sql keeps the two equal). A tech
-- who set off before the start counts from then.
create function jobs.late_since(
  status text, start timestamptz, status_changed_at timestamptz, at timestamptz
) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when late_since.status = 'accepted' and late_since.start <= late_since.at - interval '15 minutes'
      then late_since.start
    when late_since.status = 'on_the_way'
         and late_since.status_changed_at <= late_since.at - interval '60 minutes'
      then case when late_since.start <= late_since.at then late_since.start
                else late_since.status_changed_at end
  end
$$;

-- Why a job needs the owner at the moment `at`, or null: the first reason that fits, in the order
-- of needsYouReasons (@jovi/shared). `day_start` is midnight today in the business time zone. An
-- accepted job is never not_closed: it turns late.
create function jobs.needs_you(
  status text, start timestamptz, status_changed_at timestamptz, at timestamptz,
  day_start timestamptz
) returns text
language sql stable set search_path = '' as $$
  select case
    when jobs.late_since(needs_you.status, needs_you.start, needs_you.status_changed_at,
                         needs_you.at) is not null then 'late'
    when needs_you.status in ('new', 'offered') then 'no_tech'
    when needs_you.status in ('on_the_way', 'arrived')
         and needs_you.start < needs_you.day_start then 'not_closed'
  end
$$;

-- Door of jobs: a member's saved phone. Same erase and rejoin rule as identity.member_name: keep
-- them in step.
create function identity.member_phone(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select u.phone from identity.users u
   where u.id = member_phone.person and u.deleted_at is null
     and exists (
       select 1 from identity.memberships m
        where m.business_id = member_phone.business and m.user_id = member_phone.person
          and m.created_at > coalesce(
            (select max(x.erased_at) from identity.erased_members x
              where x.business_id = member_phone.business and x.user_id = member_phone.person),
            '-infinity'))
$$;

-- The filter of every job list, for the caller (auth.uid()): which jobs match and may be seen, and
-- `contact`, whether the caller may see the customer. Moved unchanged from jobs.search_jobs.
-- Businesses: the caller's live ones, or only `business` (42501 when the caller is not live in
-- it). Per business, job.view_all sees every live job, job.update_status only jobs the caller
-- holds, anyone else none. Customer details show with customer.view, or on the caller's own job
-- until 24 h (TECH_CONTACT_HOURS) after close; the search text matches only through what the
-- caller sees, but a job number (B155) matches that job exactly, in every job the caller sees.
-- Amount and payment filters match done jobs only. B266: lead_sources match any status; weekdays
-- (0 Sunday to 6) and hours (0 to 23) are of the job start in the job's own business time zone
-- (as analytics.breakdowns_of counts them); done_from/done_to match done jobs closed in
-- [from, to). job_type_ids match every version of each type (B238 rule, jobs.latest_job_types), so
-- a profit by job type bar, which groups versions under the newest id, opens all the jobs it counts.
create function jobs.matching_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz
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
  seen as (
    select j as job, jobs.job_start(j.scheduled_at, j.created_at) as start,
           (j.business_id = any (see_customers)
            -- Keep in sync with TECH_CONTACT_HOURS (@jovi/shared; job-search.repo.test.ts checks).
            or (j.tech_id = me and (j.closed_at is null or j.closed_at > now() - interval '24 hours')))
             as contact
      from jobs.jobs j
      join zones z on z.business_id = j.business_id
     where j.deleted_at is null
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (matching_jobs.statuses is null or j.status = any (matching_jobs.statuses))
       and (matching_jobs.tech_ids is null or j.tech_id = any (matching_jobs.tech_ids))
       and (matching_jobs.job_type_ids is null
            or exists (select 1 from wanted_types w
                        where w.business_id = j.business_id and w.id = j.job_type_id))
       and (matching_jobs.customer is null or j.customer_id = matching_jobs.customer)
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
  )
  select s.job, s.start, s.contact from seen s
   where matching_jobs.term is null
      -- The number is not personal data: it matches without contact, exactly (not contains).
      or (s.job).number = wanted
      or (s.contact
          and ((s.job).address ilike pattern or (s.job).notes ilike pattern
               or exists (select 1 from found_customers f
                           where f.business_id = (s.job).business_id and f.id = (s.job).customer_id)));
end
$$;

-- One job list row, with only what the caller may see.
create function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', job.id, 'business_id', job.business_id, 'number', job.number, 'status', job.status,
    'urgent', job.urgent,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                   from jobs.job_types t
                  where t.business_id = job.business_id and t.id = job.job_type_id),
    'customer_id', job.customer_id,
    'customer_name', case when contact
      then customers.contact_by_id(job.business_id, job.customer_id) ->> 'name' end,
    'address', case when contact then job.address end,
    'tech_id', job.tech_id,
    'tech_name', case when job.tech_id is not null
      then identity.member_name(job.business_id, job.tech_id) end,
    'start', start, 'closed_at', job.closed_at,
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'payment_method', case when job.status = 'done' then job.payment_method end)
$$;

-- The job list (F10), run as the caller; who sees what is in jobs.matching_jobs. Answers {items:
-- up to page_size jobs after (after_start, after_id), newest start first; totals: one per business
-- with a match, over every page}. jit off: the per-row calls (jobs.job_start) price the plan over
-- jit_above_cost, and compiling took seconds on a cold CI runner for a query of a few ms.
create or replace function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null
) returns jsonb
language sql stable security definer set search_path = '' set jit = off as $$
  with matched as materialized (
    select m.job, m.start, m.contact from jobs.matching_jobs(
      search_jobs.business, search_jobs.term, search_jobs.statuses, search_jobs.tech_ids,
      search_jobs.job_type_ids, search_jobs.customer, search_jobs.methods, search_jobs.min_cents,
      search_jobs.max_cents, search_jobs.from_at, search_jobs.to_at, search_jobs.lead_sources,
      search_jobs.weekdays, search_jobs.hours, search_jobs.done_from, search_jobs.done_to) m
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

-- The Jobs table of one business (web), for a caller who holds job.view_all there now (else
-- 42501). Order: needs you (by reason), today, days ahead, earlier days newest first; inside each
-- by start, then id. `place` numbers those parts 0 to 5 and `days_ago` turns the earlier days
-- around. A page starts after (after_place, after_days_ago, after_start, after_id) and passes the
-- first page's `moment` as `at`, so no job turns late between pages. Groups and money cover every
-- page; needs_you_jobs leaves out statuses and only_needs_you. The quoted price is of open jobs,
-- the tech's phone only with team.manage while the tech holds the open job. jit off as above.
create function jobs.jobs_table(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz,
  only_needs_you boolean, at timestamptz, after_place integer, after_days_ago integer,
  after_start timestamptz, after_id uuid, page_size integer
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
      jobs_table.hours, jobs_table.done_from, jobs_table.done_to) m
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

revoke execute on function jobs.late_since(text, timestamptz, timestamptz, timestamptz),
  jobs.needs_you(text, timestamptz, timestamptz, timestamptz, timestamptz),
  identity.member_phone(uuid, uuid),
  jobs.matching_jobs(uuid, text, text[], uuid[], uuid[], uuid,
  text[], integer, integer, timestamptz, timestamptz,
  text[], integer[], integer[], timestamptz,
  timestamptz),
  jobs.list_row(jobs.jobs, timestamptz, boolean),
  jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid,
  text[], integer, integer, timestamptz, timestamptz,
  text[], integer[], integer[], timestamptz,
  timestamptz,
  boolean, timestamptz, integer, integer, timestamptz, uuid, integer)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function jobs.jobs_table(uuid, text, text[], uuid[], uuid[], uuid,
  text[], integer, integer, timestamptz, timestamptz,
  text[], integer[], integer[], timestamptz,
  timestamptz,
  boolean, timestamptz, integer, integer, timestamptz, uuid, integer) to jovi_api;
