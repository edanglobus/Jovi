-- A job done before its planned day shows on the day it was closed (B627).
-- Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses

-- Where a job stands in the lists and the calendar: its planned start, or its close when it was done
-- on an earlier business day. Same rule as shownStart in packages/shared/src/calendar/calendar.ts.
create function jobs.shown_start(
  status text, scheduled_at timestamptz, created_at timestamptz, closed_at timestamptz, zone text
)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case
    when shown_start.status = 'done'
     and (shown_start.closed_at at time zone shown_start.zone)::date
         < (shown_start.scheduled_at at time zone shown_start.zone)::date
    then shown_start.closed_at
    else jobs.job_start(shown_start.scheduled_at, shown_start.created_at) end
$$;

revoke execute on function jobs.shown_start(text, timestamptz, timestamptz, timestamptz, text)
  from public, anon, authenticated;
grant execute on function jobs.shown_start(text, timestamptz, timestamptz, timestamptz, text)
  to jovi_api, service_role;

-- Newest before this: 20261223232000. The start shown, and the two date filters on it.
CREATE OR REPLACE FUNCTION jobs.matching_jobs(business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid, methods text[], min_cents integer, max_cents integer, from_at timestamp with time zone, to_at timestamp with time zone, lead_sources text[], weekdays integer[], hours integer[], done_from timestamp with time zone, done_to timestamp with time zone, cancel_kinds text[], canceled_from timestamp with time zone, canceled_to timestamp with time zone)
 RETURNS TABLE(job jobs.jobs, start timestamp with time zone, contact boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
       -- A job done early stands before its planned start, never after it: the filter above
       -- keeps the index, this one lets the early ones in.
       and (matching_jobs.from_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              >= matching_jobs.from_at)
       and (matching_jobs.to_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              < matching_jobs.to_at)
       -- The same again on plain columns, so the end of the range uses an index too.
       and (matching_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < matching_jobs.to_at
            or (j.status = 'done' and j.closed_at < matching_jobs.to_at))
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
$function$;

-- Newest before this: 20261224090100.
CREATE OR REPLACE FUNCTION jobs.list_row(job jobs.jobs, start timestamp with time zone, contact boolean, unpaid jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid)
$function$;

-- Newest before this: 20261223239000.
CREATE OR REPLACE FUNCTION jobs.calendar(business uuid, from_day date, days integer, include_canceled boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
           'id', j.id, 'status', j.status, 'urgent', j.urgent, 'tech_id', j.tech_id,
           'job_type', jsonb_build_object('name', t.name, 'icon', t.icon),
           'address', case when jobs.sees_customer(j, see_customers) then j.address else '' end,
           'start', s.start, 'planned_start', nullif(jobs.job_start(j.scheduled_at, j.created_at), s.start),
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
   where j.business_id = calendar.business and j.deleted_at is null
     and (calendar.include_canceled or j.status <> 'canceled')
     -- Nothing stands after its planned start, so this and the next keep the index.
     and jobs.job_start(j.scheduled_at, j.created_at) >= range_start
     and (jobs.job_start(j.scheduled_at, j.created_at) < range_end
          or (j.status = 'done' and j.closed_at < range_end))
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
$function$;

-- Newest before this: 20261215064100.
CREATE OR REPLACE FUNCTION jobs.customer_last_job(business uuid, ids uuid[])
 RETURNS TABLE(customer_id uuid, start timestamp with time zone, job_type text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select i.id, l.start, l.job_type
    from (select identity.business_time_zone(customer_last_job.business) as zone offset 0) z,
         unnest(customer_last_job.ids) i(id),
         lateral (
           select s.start, t.name as job_type
             from jobs.jobs j
             join jobs.job_types t on t.id = j.job_type_id and t.business_id = j.business_id
             cross join lateral (select jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)) s(start)
            where j.customer_id = i.id and j.business_id = customer_last_job.business
              and j.deleted_at is null
            order by s.start desc, j.id desc
            limit 1
         ) l
$function$;

-- Newest before this: 20261222230000. The day's totals count the jobs its schedule lists.
CREATE OR REPLACE FUNCTION jobs.today_at(business uuid, at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET jit TO 'off'
AS $function$
declare
  zone text := identity.business_time_zone(today_at.business);
  day date := (today_at.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
  days_to_settle integer :=
    (identity.settle_up_weekday(today_at.business) - extract(dow from day)::integer + 7) % 7;
  see_phones boolean := platform.can(today_at.business, 'team.manage');
  -- Both, as ledger.balances and ledger.fix_requests_page ask. Without one the rest still shows.
  see_balances boolean := platform.can(today_at.business, 'balance.view_own')
    and platform.can(today_at.business, 'balance.view_all');
  owed jsonb := '[]';
  answer jsonb;
begin
  -- Read once: the rows and the total both use it.
  if see_balances then
    select coalesce(jsonb_agg(to_jsonb(b)), '[]') into owed
      from ledger.open_balances(today_at.business) b;
  end if;

  with open_jobs as materialized (
    select j as job, s.start,
           jobs.needs_you(j.status, s.start, j.status_changed_at, today_at.at, day_start) as reason
      from jobs.jobs j
      cross join lateral (select jobs.job_start(j.scheduled_at, j.created_at) as start) s
     where j.business_id = today_at.business and j.deleted_at is null
       and j.status not in ('done', 'canceled')
  ),
  not_closed as (
    select count(*)::integer as jobs, min(o.start) as since,
           (array_agg(o.job order by o.start, (o.job).id))[1] as job,
           case when count(distinct (o.job).tech_id) = 1 then min((o.job).tech_id::text)::uuid end as tech_id
      from open_jobs o where o.reason = 'not_closed'
    having count(*) > 0
  ),
  needs as (
    select case o.reason when 'late' then 0 else 1 end as place, o.start as sort_at, null::text as sort_name,
           (o.job).id as id, o.job, jsonb_build_object('reason', o.reason) as more
      from open_jobs o where o.reason in ('late', 'no_tech')
    union all
    select 2, n.since, null, (n.job).id, n.job, jsonb_build_object(
             'reason', 'not_closed', 'jobs', n.jobs, 'since_day', (n.since at time zone zone)::date,
             'tech_name', identity.member_name(today_at.business, n.tech_id))
      from not_closed n
    union all
    select 3, q.asked_at, null, q.id, j, jsonb_build_object(
             'reason', 'question', 'tech_name', q.tech_name, 'asked_at', q.asked_at)
      from ledger.open_questions(today_at.business) q
      join jobs.jobs j on j.business_id = today_at.business and j.id = q.job_id and j.deleted_at is null
     where see_balances
    union all
    select 4, null, b ->> 'tech_name', (b ->> 'tech_id')::uuid, null, b || '{"reason": "balance"}'
      from jsonb_array_elements(owed) b
     where days_to_settle = 0
  ),
  listed as (
    select n.* from needs n order by n.place, n.sort_at, n.sort_name, n.id limit 50
  ),
  techs as (
    select ids.id, identity.member_name(today_at.business, ids.id) as name
      from unnest(identity.accepter_ids(today_at.business)) ids(id)
  ),
  -- The job a tech last set off to or reached today, else today's first accepted job whose start
  -- has passed. One left open from an earlier day only needs closing: the tech is not there.
  at_work as (
    select distinct on ((o.job).tech_id) (o.job).tech_id as tech_id, o.job, o.start
      from open_jobs o
     where ((o.job).status in ('on_the_way', 'arrived')
            and greatest(o.start, (o.job).status_changed_at) >= day_start)
        or ((o.job).status = 'accepted' and o.start >= day_start and o.start <= today_at.at)
     order by (o.job).tech_id, (o.job).status = 'accepted',
              case when (o.job).status <> 'accepted' then (o.job).status_changed_at end desc,
              o.start, (o.job).id
  ),
  next_up as (
    select (o.job).tech_id as tech_id, min(o.start) as start from open_jobs o
     where (o.job).status = 'accepted' and o.start > today_at.at and o.start < day_end
     group by 1
  )
  select jsonb_build_object(
    'needs_you', (select coalesce(jsonb_agg(
        l.more
        || case when (l.job).id is null then '{}' else
             jsonb_build_object('job', jobs.board_row(l.job)) end
        || case when l.place = 0 then jsonb_build_object(
             'late_since', jobs.late_since((l.job).status, l.sort_at, (l.job).status_changed_at,
                                           today_at.at),
             'tech_phone', case when see_phones
               then identity.member_phone(today_at.business, (l.job).tech_id) end) else '{}' end
        order by l.place, l.sort_at, l.sort_name, l.id), '[]') from listed l),
    'needs_you_count', (select count(*) from needs),
    'techs', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', t.id, 'name', t.name,
                 'phone', case when see_phones then identity.member_phone(today_at.business, t.id) end,
                 'available', dispatch.is_available(today_at.business, t.id),
                 'now', case when w.tech_id is not null
                   then jsonb_build_object('job', jobs.board_row(w.job), 'start', w.start) end,
                 'free_until', case when w.tech_id is null then n.start end)
               order by t.name, t.id), '[]')
                from techs t
                left join at_work w on w.tech_id = t.id
                left join next_up n on n.tech_id = t.id),
    'totals', (select jsonb_build_object(
                 'jobs', count(*),
                 'done', count(*) filter (where j.status = 'done'),
                 'in_progress', count(*) filter (where j.status in ('on_the_way', 'arrived')),
                 'booked_cents', coalesce(sum(case when j.status = 'done' then j.amount_cents
                                                   else j.quoted_price_cents end), 0),
                 'techs_owe_cents', case when see_balances then
                   (select coalesce(sum(-(b ->> 'balance_cents')::bigint), 0)
                      from jsonb_array_elements(owed) b where (b ->> 'balance_cents')::bigint < 0) end)
                 from jobs.jobs j
                where j.business_id = today_at.business and j.deleted_at is null
                  and j.status <> 'canceled'
                  and jobs.job_start(j.scheduled_at, j.created_at) >= day_start
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) >= day_start
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) < day_end),
    'settle_up_on', day + days_to_settle)
    into answer;
  return answer;
end
$function$;
