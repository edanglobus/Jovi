-- The calendar hides the address by the Jobs table's rule (B531), and an undo locks a job only for
-- the person who added it (B514).
-- Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
-- Functions only, same signatures: the grants stay.

-- As 20261223223000, but `address` is '' unless the caller sees the job's customer
-- (jobs.sees_customer). Not null: installed apps read it as text.
create or replace function jobs.calendar(
  business uuid, from_day date, days integer, include_canceled boolean default false
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
           'start', jobs.job_start(j.scheduled_at, j.created_at), 'minutes', j.duration_minutes,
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
         order by jobs.job_start(j.scheduled_at, j.created_at), j.id), '[]')
    into found
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = calendar.business and j.deleted_at is null
     and (calendar.include_canceled or j.status <> 'canceled')
     and jobs.job_start(j.scheduled_at, j.created_at) >= range_start
     and jobs.job_start(j.scheduled_at, j.created_at) < range_end;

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

-- As 20261223213300, but it checks who added the job before it locks the job too.
create or replace function jobs.undo_own_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  added jobs.tech_adds;
begin
  if not platform.can(undo_own_job.business, 'job.add_own') then
    raise exception 'only someone who adds jobs for themself can undo one'
      using errcode = 'insufficient_privilege';
  end if;
  -- Before the lock: only the person who added the job may hold it through undo.
  if not exists (select 1 from jobs.tech_adds a
                  where a.business_id = undo_own_job.business and a.job_id = undo_own_job.job
                    and a.added_by = auth.uid()) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from jobs.jobs j
   where j.business_id = undo_own_job.business and j.id = undo_own_job.job
     for update;
  -- Read after the lock: another undo may have finished while this one waited.
  select * into added from jobs.tech_adds a
   where a.business_id = undo_own_job.business and a.job_id = undo_own_job.job
     and a.added_by = auth.uid();
  if added.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if added.undone_at is not null then
    return jsonb_build_object('outcome', 'undone');
  end if;
  if saved.status <> 'accepted' or saved.tech_id is distinct from auth.uid()
     -- Given back and taken again: the owner knows of it.
     or saved.accepted_at is distinct from saved.created_at
     or now() >= saved.created_at + interval '20 seconds'
     -- An estimate or invoice may be with the customer already.
     or exists (select 1 from jobs.estimates e
                 where e.business_id = saved.business_id and e.job_id = saved.id)
     or documents.has_invoice(saved.business_id, saved.id)
     -- now() is when this call began: the notice may have gone out while it waited for the job.
     or messaging.job_added_told(saved.id) then
    return jsonb_build_object('outcome', 'too_late');
  end if;
  perform jobs.remove_added_job(saved.business_id, saved.id);
  return jsonb_build_object('outcome', 'undone');
end
$$;
