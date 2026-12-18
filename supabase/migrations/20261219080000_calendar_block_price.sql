-- B264: each calendar job carries its quoted price and how many techs hold an open offer, for
-- the web Day blocks. Function only, no table change.
-- Spec: agent-os/specs/2026-12-18-2200-calendar-block-price

-- As 20261214203000_calendar.sql, plus quoted_price_cents and offered_to.
-- The calendar: jobs starting in `days` business days from `from_day` (not canceled, not
-- deleted; done stays), and a column per tech: active members who can take jobs, plus anyone
-- holding one of these jobs. Address, quoted price and open offer count (the jobs.board_row and
-- jobs.free_techs rules); no phone, customer id or paid amount. Needs job.view_all, checked live.
create or replace function jobs.calendar(business uuid, from_day date, days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  range_start timestamptz;
  range_end timestamptz;
  found jsonb;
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
           'start', jobs.job_start(j.scheduled_at, j.created_at), 'minutes', t.duration_minutes,
           'quoted_price_cents', j.quoted_price_cents,
           'offered_to', case when j.status = 'offered'
                              then cardinality(dispatch.open_offer_tech_ids(j.business_id, j.id))
                              else 0 end)
         order by jobs.job_start(j.scheduled_at, j.created_at), j.id), '[]')
    into found
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = calendar.business and j.deleted_at is null and j.status <> 'canceled'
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

revoke execute on function jobs.calendar(uuid, date, integer)
  from public, anon, authenticated, service_role;
grant execute on function jobs.calendar(uuid, date, integer) to jovi_api;
