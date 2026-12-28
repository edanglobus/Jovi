-- A done job stands at the time it was closed (B883), not at its planned time.
-- Spec: agent-os/specs/2026-12-27-1700-after-release-fixes. Functions only, no table change.

-- Where a job stands in the lists and the calendar: its close when it is done, else its planned
-- start. Same rule as shownStart in packages/shared/src/calendar/calendar.ts. `zone` is not used any
-- more; it stays so that every caller stays as it is.
create or replace function jobs.shown_start(
  status text, scheduled_at timestamptz, created_at timestamptz, closed_at timestamptz, zone text
)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case when shown_start.status = 'done' and shown_start.closed_at is not null
    then shown_start.closed_at
    else jobs.job_start(shown_start.scheduled_at, shown_start.created_at) end
$$;

-- The planned time when it was on another business day than `shown`; null for a job made for now.
create function jobs.planned_other_day(scheduled_at timestamptz, shown timestamptz, zone text)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case when (planned_other_day.scheduled_at at time zone planned_other_day.zone)::date
                <> (planned_other_day.shown at time zone planned_other_day.zone)::date
    then planned_other_day.scheduled_at end
$$;

revoke execute on function jobs.planned_other_day(timestamptz, timestamptz, text)
  from public, anon, authenticated;
grant execute on function jobs.planned_other_day(timestamptz, timestamptz, text)
  to jovi_api, service_role;

-- Newest before this: 20261231090000, for the three below. Only `planned_start` and the date range
-- change, and the calendar says the job's number.
create or replace function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean, unpaid jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', job.id, 'business_id', job.business_id, 'number', job.number, 'status', job.status,
    'urgent', job.urgent,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                   from jobs.job_types t
                  where t.business_id = job.business_id and t.id = job.job_type_id),
    'customer_id', jobs.customer_id_seen(job),
    'customer_name', case when contact
      then coalesce(jobs.contact_seen(job) ->> 'name', job.imported_customer_name) end,
    'address', case when contact then job.address end,
    'tech_id', job.tech_id,
    'tech_name', case when job.tech_id is not null
      then identity.member_name(job.business_id, job.tech_id) else job.imported_tech_name end,
    'imported', job.import_id is not null,
    'start', start, 'closed_at', job.closed_at,
    'planned_start', case when job.status = 'done' and job.scheduled_at is distinct from start
      then jobs.planned_other_day(job.scheduled_at, start,
                                  identity.business_time_zone(job.business_id)) end,
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'tax_cents', case when job.status = 'done' then coalesce(job.tax_cents, 0) end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid,
    -- For the export, never in an answer to the apps.
    'is_copy', job.is_copy)
$$;

create or replace function jobs.matching_jobs(business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid, methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz, lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz, done_to timestamptz, cancel_kinds text[], canceled_from timestamptz, canceled_to timestamptz)
returns TABLE(job jobs.jobs, start timestamptz, contact boolean)
language plpgsql
stable
set search_path = ''
as $$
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
    select j as job, jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone) as start,
           jobs.sees_customer(j, see_customers) as contact
      from jobs.jobs j
      join zones z on z.business_id = j.business_id
     where j.deleted_at is null
       -- Said here too, not only by the join: an index starts with it.
       and j.business_id = any (targets)
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (matching_jobs.statuses is null or j.status = any (matching_jobs.statuses))
       and (matching_jobs.tech_ids is null or j.tech_id = any (matching_jobs.tech_ids))
       and (matching_jobs.job_type_ids is null
            or exists (select 1 from wanted_types w
                        where w.business_id = j.business_id and w.id = j.job_type_id))
       and (matching_jobs.customer is null
            or (j.customer_id = matching_jobs.customer and not j.is_copy
                and not exists (select 1 from typed t where t.job_id = j.id)))
       and (matching_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (matching_jobs.methods)))
       and (matching_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= matching_jobs.min_cents))
       and (matching_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= matching_jobs.max_cents))
       -- The exact range is `shown_start`; the same again on plain columns, so an index is used.
       and (matching_jobs.from_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              >= matching_jobs.from_at)
       and (matching_jobs.to_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              < matching_jobs.to_at)
       and (((matching_jobs.from_at is null
              or jobs.job_start(j.scheduled_at, j.created_at) >= matching_jobs.from_at)
             and (matching_jobs.to_at is null
                  or jobs.job_start(j.scheduled_at, j.created_at) < matching_jobs.to_at))
            or (j.status = 'done'
                and (matching_jobs.from_at is null or j.closed_at >= matching_jobs.from_at)
                and (matching_jobs.to_at is null or j.closed_at < matching_jobs.to_at)))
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
      -- A word finds a copy by nothing else: its customer is in no search.
      or (s.contact and not (s.job).is_copy
          and ((s.job).address ilike pattern or (s.job).notes ilike pattern
               or typed.name ilike pattern
               or (s.job).imported_customer_name ilike pattern
               or (s.job).imported_tech_name ilike pattern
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

create or replace function jobs.calendar(business uuid, from_day date, days integer, include_canceled boolean DEFAULT false)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  zone text;
  range_start timestamptz;
  range_end timestamptz;
  found jsonb;
  see_names boolean := platform.can(calendar.business, 'customer.view');
  see_customers uuid[] := platform.my_business_ids_with('customer.view');
  see_phones boolean := platform.can(calendar.business, 'team.manage');
begin
  if not platform.can(calendar.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the calendar'
      using errcode = 'insufficient_privilege';
  end if;
  if calendar.days not between 1 and 7 then
    raise exception 'days is 1 to 7' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(calendar.business);
  range_start := calendar.from_day::timestamp at time zone zone;
  range_end := (calendar.from_day + calendar.days)::timestamp at time zone zone;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', j.id, 'number', j.number, 'status', j.status, 'urgent', j.urgent, 'tech_id', j.tech_id,
           'job_type', jsonb_build_object('name', t.name, 'icon', t.icon),
           'address', case when jobs.sees_customer(j, see_customers) then j.address else '' end,
           'start', s.start, 'planned_start', case when j.status = 'done'
             then jobs.planned_other_day(j.scheduled_at, s.start, zone) end,
           'minutes', j.duration_minutes,
           'quoted_price_cents', j.quoted_price_cents,
           'offered_to', case when j.status = 'offered'
                              then cardinality(dispatch.open_offer_tech_ids(j.business_id, j.id))
                              else 0 end,
           'customer_name', case when see_names
             then customers.contact_by_id(j.business_id, j.customer_id) ->> 'name' end,
           'late_since', jobs.late_since(j.status, jobs.job_start(j.scheduled_at, j.created_at),
                                         j.status_changed_at, now()),
           'tech_phone', case when see_phones and j.status in ('accepted', 'on_the_way', 'arrived')
             then identity.member_phone(j.business_id, j.tech_id) end)
         order by s.start, j.id), '[]')
    into found
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    cross join lateral (select jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone)) s(start)
   where j.business_id = calendar.business and j.deleted_at is null and j.import_id is null
     and (calendar.include_canceled or j.status <> 'canceled')
     -- The same range on plain columns, so an index is used.
     and ((jobs.job_start(j.scheduled_at, j.created_at) >= range_start
           and jobs.job_start(j.scheduled_at, j.created_at) < range_end)
          or (j.status = 'done' and j.closed_at >= range_start and j.closed_at < range_end))
     and s.start >= range_start and s.start < range_end;

  return jsonb_build_object(
    'time_zone', zone,
    'from', calendar.from_day,
    'days', calendar.days,
    'techs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)
                                        order by x.name, x.id), '[]')
                from (select ids.id, coalesce(identity.member_name(calendar.business, ids.id), '') as name
                        from (select unnest(identity.permission_holder_ids(calendar.business, 'job.accept'))
                              union
                              select (r ->> 'tech_id')::uuid from jsonb_array_elements(found) r
                               where r ->> 'tech_id' is not null) ids(id)) x),
    'jobs', found);
end
$$;
