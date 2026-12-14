-- B23: the owner's calendar, the overlap check on assign, the reminder before a scheduled job.
-- Spec: agent-os/specs/2026-12-14-2030-calendar

-- When a job starts: its scheduled time, or when it was made for a "now" job. One helper so the
-- calendar, the overlap check and the index agree.
create function jobs.job_start(scheduled_at timestamptz, created_at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select coalesce(job_start.scheduled_at, job_start.created_at)
$$;

-- The calendar and the overlap check read jobs of a business by start.
create index jobs_business_start on jobs.jobs (business_id, jobs.job_start(scheduled_at, created_at))
  where deleted_at is null;

-- A tech's other taken jobs whose time meets this job's time. A job lasts its job type's
-- duration; touching ends are not an overlap; done, canceled and deleted jobs never block.
-- Jobs door for dispatch.assign_job (a module reads only its own tables). Not a definer: run
-- directly by jovi_api it reads nothing (no table grant).
create function jobs.tech_busy_job_ids(business uuid, tech uuid, job uuid) returns uuid[]
language sql stable set search_path = '' as $$
  with this as (
    select jobs.job_start(j.scheduled_at, j.created_at) as starts,
           jobs.job_start(j.scheduled_at, j.created_at) + make_interval(mins => t.duration_minutes) as ends
      from jobs.jobs j
      join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
     where j.id = tech_busy_job_ids.job and j.business_id = tech_busy_job_ids.business
  )
  select coalesce(array_agg(o.id order by jobs.job_start(o.scheduled_at, o.created_at), o.id), '{}')
    from this, jobs.jobs o
    join jobs.job_types ot on ot.business_id = o.business_id and ot.id = o.job_type_id
   where o.business_id = tech_busy_job_ids.business and o.tech_id = tech_busy_job_ids.tech
     and o.id <> tech_busy_job_ids.job and o.deleted_at is null
     and o.status in ('accepted', 'on_the_way', 'arrived')
     and jobs.job_start(o.scheduled_at, o.created_at) < this.ends
     and jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => ot.duration_minutes) > this.starts
$$;

revoke execute on function jobs.job_start(timestamptz, timestamptz),
  jobs.tech_busy_job_ids(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;

-- The calendar: jobs starting in `days` business days from `from_day` (not canceled, not
-- deleted; done stays), and a column per tech: active members who can take jobs, plus anyone
-- holding one of these jobs. Address only, no phone, customer id or money. Needs job.view_all, checked live.
create function jobs.calendar(business uuid, from_day date, days integer) returns jsonb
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
           'start', jobs.job_start(j.scheduled_at, j.created_at), 'minutes', t.duration_minutes)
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

-- Assign (B12) now refuses a tech who holds another job at that time, until the owner says
-- "anyway" (allow_overlap). Same answers as before, plus tech_busy {busy_job_ids}.
drop function dispatch.assign_job(uuid, uuid, uuid);
create function dispatch.assign_job(business uuid, job uuid, tech uuid, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  busy uuid[];
  given jsonb;
begin
  if not platform.can(assign_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can assign one'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(assign_job.business, assign_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;
  if not (assign_job.tech = any (identity.accepter_ids(assign_job.business))) then
    return jsonb_build_object('outcome', 'bad_tech');
  end if;
  -- Two assigns to one tech at once: the second waits here, then sees the first one's job.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('jobs.tech_time:' || assign_job.business || ':' || assign_job.tech, 0));
  if not coalesce(assign_job.allow_overlap, false) then
    busy := jobs.tech_busy_job_ids(assign_job.business, assign_job.tech, assign_job.job);
    if cardinality(busy) > 0 then
      return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
    end if;
  end if;
  given := jobs.give_to(assign_job.job, assign_job.tech, array['new', 'offered']);
  update dispatch.job_offers o
     set answer = case when o.tech_id = assign_job.tech then 'accepted' else 'taken' end,
         answered_at = now()
   where o.job_id = assign_job.job and o.answer is null;
  return jsonb_build_object('outcome', 'assigned', 'job', given);
end
$$;

revoke execute on function dispatch.assign_job(uuid, uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.assign_job(uuid, uuid, uuid, boolean) to jovi_api;

-- Once per job and tech: two sweeps at once can never remind twice. A moved job keeps its one
-- reminder until a reschedule flow exists (shape.md).
create unique index notifications_one_reminder on messaging.notifications (job_id, user_id)
  where category = 'job_reminder';

-- Sweep, run by the API timer (no person, so no caller check; only jovi_api may run it), the
-- B22 pattern. An accepted job scheduled in (now, now + lead_minutes] reminds its tech once,
-- if they still take jobs here (identity.accepter_ids: active, not removed) and did not turn
-- job_reminder off (messaging.record checks). A job whose time has passed or
-- a "now" job gets none. The limit is capped at 1000. Answers {outcome: ok, notifications}.
create function messaging.remind_scheduled_jobs(lead_minutes integer, max_rows integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  due record;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  for due in
    select j.business_id, j.id as job_id, j.tech_id
      from jobs.jobs j
     where j.status = 'accepted' and j.deleted_at is null and j.tech_id is not null
       and j.tech_id = any (identity.accepter_ids(j.business_id))
       and j.scheduled_at > now()
       and j.scheduled_at <= now() + make_interval(mins => remind_scheduled_jobs.lead_minutes)
       and coalesce((select s.enabled from messaging.settings s
                      where s.business_id = j.business_id and s.user_id = j.tech_id
                        and s.category = 'job_reminder'), true)
       and not exists (select 1 from messaging.notifications n
                        where n.job_id = j.id and n.user_id = j.tech_id
                          and n.category = 'job_reminder')
     order by j.scheduled_at, j.id
     limit least(greatest(remind_scheduled_jobs.max_rows, 0), 1000)
  loop
    saved := messaging.record(due.business_id, due.tech_id, 'job_reminder', due.job_id);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.notification_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

revoke execute on function messaging.remind_scheduled_jobs(integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function messaging.remind_scheduled_jobs(integer, integer) to jovi_api;
