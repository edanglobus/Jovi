-- B266: the job search gains lead source, weekday, hour and "done in" filters, so a This month
-- breakdown bar opens exactly the jobs it counts. Spec: agent-os/specs/2026-12-18-2201-month-drilldown
-- Read only: no table, column, index or RLS change. New arguments go last, so drop the 14 argument
-- function (an overload would leave two doors) and create the 19 argument one, same grants. The
-- new ones default to null, so 14 argument callers (older pgTAP tests) still mean "no filter".

drop function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[],
  integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer);

-- The job list (F10), run as the caller. B155: a `term` that is a job number also matches that
-- job exactly, in every job the caller sees. Businesses: the caller's live ones, or only
-- `business` (42501 when the caller is not live in it). Per business, job.view_all sees every
-- live job, job.update_status only jobs the caller holds, anyone else none. Customer name and
-- address show with customer.view, or on the caller's own job until 24 h (TECH_CONTACT_HOURS)
-- after close; the search text matches only through what the caller sees. Amount and payment
-- filters match done jobs only. B266: lead_sources match any status; weekdays (0 Sunday to 6) and
-- hours (0 to 23) are of the job start in the job's own business time zone (as
-- analytics.breakdowns_of counts them); done_from/done_to match done jobs closed in [from, to).
-- job_type_ids match every version of each type (B238 rule, jobs.latest_job_types), so a profit
-- by job type bar, which groups versions under the newest id, opens all the jobs it counts.
-- jit off: the per-row calls (jobs.job_start) price the plan over
-- jit_above_cost, and compiling took seconds on a cold CI runner for a query of a few ms. Answers {items: up to page_size jobs after (after_start,
-- after_id), newest start first; totals: one per business with a match, over every page}.
create function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null
) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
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
  answer jsonb;
begin
  if search_jobs.business is null then
    targets := platform.my_business_ids();
  elsif search_jobs.business = any (platform.my_business_ids()) then
    targets := array[search_jobs.business];
  else
    raise exception 'not a member of this business' using errcode = 'insufficient_privilege';
  end if;
  if search_jobs.term is not null then
    pattern := platform.like_contains(search_jobs.term);
    digits := nullif(regexp_replace(search_jobs.term, '[^0-9]', '', 'g'), '');
    -- Keep in sync with PHONE_SEARCH_MIN_DIGITS (@jovi/shared; job-search.repo.test.ts checks).
    if length(digits) < 4 then
      digits := null;
    end if;
    if btrim(search_jobs.term) ~ '^#?\s*[0-9]{1,9}$' then
      wanted := regexp_replace(search_jobs.term, '[^0-9]', '', 'g')::integer;
    end if;
  end if;

  with zones as materialized (
    -- One time zone lookup per target business, not per row.
    select t.b as business_id, identity.business_time_zone(t.b) as zone from unnest(targets) t(b)
  ),
  wanted_types as materialized (
    -- Per business, every type row whose newest version is the newest version of a given id.
    select t.b as business_id, l.id
      from unnest(targets) t(b), jobs.latest_job_types(t.b) l
     where search_jobs.job_type_ids is not null
       and l.latest_id in (select k.latest_id from jobs.latest_job_types(t.b) k
                            where k.id = any (search_jobs.job_type_ids))
  ),
  found_customers as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, search_jobs.term, digits) ids(id)
     where search_jobs.term is not null
  ),
  seen as (
    select j.*, jobs.job_start(j.scheduled_at, j.created_at) as start,
           (j.business_id = any (see_customers)
            -- Keep in sync with TECH_CONTACT_HOURS (@jovi/shared; job-search.repo.test.ts checks).
            or (j.tech_id = me and (j.closed_at is null or j.closed_at > now() - interval '24 hours')))
             as contact
      from jobs.jobs j
      join zones z on z.business_id = j.business_id
     where j.deleted_at is null
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (search_jobs.statuses is null or j.status = any (search_jobs.statuses))
       and (search_jobs.tech_ids is null or j.tech_id = any (search_jobs.tech_ids))
       and (search_jobs.job_type_ids is null
            or exists (select 1 from wanted_types w
                        where w.business_id = j.business_id and w.id = j.job_type_id))
       and (search_jobs.customer is null or j.customer_id = search_jobs.customer)
       and (search_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (search_jobs.methods)))
       and (search_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= search_jobs.min_cents))
       and (search_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= search_jobs.max_cents))
       and (search_jobs.from_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) >= search_jobs.from_at)
       and (search_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < search_jobs.to_at)
       and (search_jobs.lead_sources is null or j.lead_source = any (search_jobs.lead_sources))
       and (search_jobs.weekdays is null
            or extract(dow from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (search_jobs.weekdays))
       and (search_jobs.hours is null
            or extract(hour from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (search_jobs.hours))
       and (search_jobs.done_from is null
            or (j.status = 'done' and j.closed_at >= search_jobs.done_from))
       and (search_jobs.done_to is null
            or (j.status = 'done' and j.closed_at < search_jobs.done_to))
  ),
  matched as (
    select s.* from seen s
     where search_jobs.term is null
        -- The number is not personal data: it matches without contact, exactly (not contains).
        or s.number = wanted
        or (s.contact
            and (s.address ilike pattern or s.notes ilike pattern
                 or exists (select 1 from found_customers f
                             where f.business_id = s.business_id and f.id = s.customer_id)))
  ),
  page as (
    select m.* from matched m
     where search_jobs.after_start is null
        or (m.start, m.id) < (search_jobs.after_start, search_jobs.after_id)
     order by m.start desc, m.id desc
     limit least(greatest(search_jobs.page_size, 1), 101)
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'number', p.number, 'status', p.status,
                'urgent', p.urgent,
                'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                               from jobs.job_types t
                              where t.business_id = p.business_id and t.id = p.job_type_id),
                'customer_id', p.customer_id,
                'customer_name', case when p.contact
                  then customers.contact_by_id(p.business_id, p.customer_id) ->> 'name' end,
                'address', case when p.contact then p.address end,
                'tech_id', p.tech_id,
                'tech_name', case when p.tech_id is not null
                  then identity.member_name(p.business_id, p.tech_id) end,
                'start', p.start, 'closed_at', p.closed_at,
                'amount_cents', case when p.status = 'done' then p.amount_cents end,
                'payment_method', case when p.status = 'done' then p.payment_method end)
              order by p.start desc, p.id desc), '[]') from page p),
    'totals', (select coalesce(jsonb_agg(jsonb_build_object(
                 'business_id', x.business_id, 'jobs', x.jobs, 'amount_cents', x.amount_cents)
               order by x.business_id), '[]')
                 from (select m.business_id, count(*) as jobs,
                              coalesce(sum(m.amount_cents) filter (where m.status = 'done'), 0) as amount_cents
                         from matched m group by m.business_id) x))
    into answer;
  return answer;
end
$$;

revoke execute on function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[],
  integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[],
  timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[],
  integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[],
  timestamptz, timestamptz) to jovi_api;
