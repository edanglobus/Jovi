-- B502: the calendar's customer name, late and tech phone, canceled jobs on request; the customer
-- card's money, last job and since when.
-- Spec: agent-os/specs/2026-12-23-0651-calendar-customers
-- Functions only: no table, column, index or RLS change.

-- Dropped and made again in one transaction: a second jobs.calendar beside the old one would make
-- a call with three arguments ambiguous. The API version still running makes that call, and the
-- default answers it as before.
drop function jobs.calendar(uuid, date, integer);

-- As 20261219190000, plus three fields per job by the board's rules (jobs.board_row,
-- jobs.today_at): the name only with customer.view, the phone only with team.manage while the tech
-- holds the open job, as in jobs.jobs_table.
create function jobs.calendar(
  business uuid, from_day date, days integer, include_canceled boolean default false
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  range_start timestamptz;
  range_end timestamptz;
  found jsonb;
  see_names boolean := platform.can(calendar.business, 'customer.view');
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
           'job_type', jsonb_build_object('name', t.name, 'icon', t.icon), 'address', j.address,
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

revoke execute on function jobs.calendar(uuid, date, integer, boolean)
  from public, anon, authenticated, service_role;
grant execute on function jobs.calendar(uuid, date, integer, boolean) to jovi_api;

-- As 20261215053000, plus spent_cents, last_job and created_at, read as customers.search reads them.
create or replace function customers.by_id(business uuid, customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(by_id.business, 'customer.view') then
    raise exception 'only someone who sees customers can open one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.id = by_id.customer and c.business_id = by_id.business and c.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved) || jsonb_build_object(
    'spent_cents', coalesce((select s.spent_cents
                               from jobs.customer_spent(saved.business_id, array[saved.id]) s), 0),
    'last_job', (select jsonb_build_object('start', l.start, 'job_type', l.job_type)
                   from jobs.customer_last_job(saved.business_id, array[saved.id]) l),
    'created_at', saved.created_at);
end
$$;
