-- A tech sees a job's customer only while the job is theirs and open (B433, Edan #206): no more
-- 24 hours after close. One helper, asked by every read that shows a customer. No table changes.
-- Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close

-- True when the caller may see the customer of this job (name, phone, email, address, notes, custom
-- fields, who a document is billed to): customer.view in its business, or their own open job.
-- see_customers is platform.my_business_ids_with('customer.view'), read once by the caller so a
-- list checks it once. The status decides, not closed_at. No `set`, so a list can inline it.
create function jobs.sees_customer(job jobs.jobs, see_customers uuid[]) returns boolean
language sql stable as $$
  select coalesce(job.business_id = any (see_customers), false)
      or coalesce(job.tech_id = auth.uid() and job.status in ('accepted', 'on_the_way', 'arrived'),
                  false)
$$;

-- As 20261222183000, with `contact` from jobs.sees_customer.
create or replace function jobs.matching_jobs(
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

-- As 20261215090000, but customer_name is null when the caller may not see the customer.
create or replace function jobs.settled_rows(business uuid, ids uuid[])
returns table (id uuid, closed_at timestamptz, job_type text, amount_cents bigint, tech_id uuid,
               customer_name text)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, t.name, j.amount_cents, j.tech_id,
         case when jobs.sees_customer(j, (select platform.my_business_ids_with('customer.view')))
              then c.name end
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
    left join customers.customers c on c.id = j.customer_id and c.business_id = j.business_id
   where j.business_id = settled_rows.business and j.id = any (settled_rows.ids)
$$;

-- As 20261215090000; jobs.settled_rows now hides the customer.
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
                 'amount_cents', j.amount_cents,
                 'move_cents', (select sum(m.cents) from moves m where m.job_id = j.id))
               order by j.closed_at desc nulls last, j.id desc)
          from job_rows j), '[]')));
end
$$;

-- The note may name the customer, so it follows the customer. Invoices and their PDF ask this too
-- (jobs.invoice_job).
create or replace function jobs.estimate_note_shown(job jobs.jobs) returns boolean
language sql stable set search_path = '' as $$
  select jobs.sees_customer(job, platform.my_business_ids_with('customer.view'))
$$;

-- As 20261219190000, but a caller who may not see the customer gets address '', notes null and
-- custom fields {}. The address stays a string: installed apps refuse a null one.
create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'number', saved.number,
    'customer_id', saved.customer_id, 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', case when seen.customer then saved.address else '' end,
    'scheduled_at', saved.scheduled_at,
    'duration_minutes', saved.duration_minutes,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source,
    'notes', case when seen.customer then saved.notes end,
    'custom_fields', case when seen.customer then saved.custom_fields else '{}' end,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
    from (select jobs.sees_customer(saved, platform.my_business_ids_with('customer.view')) as customer) seen
$$;

revoke execute on function
  jobs.sees_customer(jobs.jobs, uuid[]),
  jobs.matching_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz,
    timestamptz, text[], integer[], integer[], timestamptz, timestamptz),
  jobs.settled_rows(uuid, uuid[]), jobs.estimate_note_shown(jobs.jobs), jobs.job_answer(jobs.jobs),
  analytics.settlement_export(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.settlement_export(uuid, uuid) to jovi_api;
