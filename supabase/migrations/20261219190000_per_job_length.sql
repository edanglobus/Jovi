-- B143: a job keeps its own length, copied from its job type at create; the owner can change it.
-- Spec: agent-os/specs/2026-12-19-0530-per-job-length
-- Readers of the length (overlap rule, calendar, My schedule, free techs) read the job's own
-- length, so editing a job type's length no longer moves existing jobs. The reminder sweep uses
-- the start only, so it does not change.

alter table jobs.jobs add column duration_minutes smallint;
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'duration_minutes', false);

update jobs.jobs j set duration_minutes = t.duration_minutes
  from jobs.job_types t
 where t.business_id = j.business_id and t.id = j.job_type_id and j.duration_minutes is null;

alter table jobs.jobs alter column duration_minutes set not null,
  add constraint jobs_duration_minutes check (duration_minutes between 5 and 1440);

-- Every insert path without a length takes the job type's (tests and seeds insert directly).
-- Definer: reads the job type whatever RLS the inserting role has.
create function jobs.fill_job_length() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.duration_minutes is null then
    select t.duration_minutes into new.duration_minutes from jobs.job_types t
     where t.business_id = new.business_id and t.id = new.job_type_id;
  end if;
  return new;
end
$$;

revoke execute on function jobs.fill_job_length() from public, anon, authenticated, service_role;

create trigger jobs_fill_length before insert on jobs.jobs
  for each row execute function jobs.fill_job_length();

-- As 20261215062200, plus duration_minutes.
create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'number', saved.number,
    'customer_id', saved.customer_id, 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', saved.address, 'scheduled_at', saved.scheduled_at,
    'duration_minutes', saved.duration_minutes,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source, 'notes', saved.notes, 'custom_fields', saved.custom_fields,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
$$;

-- As 20261215080000, plus duration_minutes last (null = the job type's length). New signature, so
-- drop and create; grants to jovi_api only.
drop function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer,
                              text, text, jsonb, boolean);
create function jobs.create_job(
  new_id uuid, business uuid, customer_phone text, customer_name text, job_address text,
  job_type uuid, scheduled timestamptz, is_urgent boolean, quoted_cents integer, lead text,
  job_notes text, fields jsonb, allow_open_job boolean, duration_minutes integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
  open_ids jsonb;
  sees_customers boolean;
begin
  if not platform.can(create_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can create one'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers := platform.can(create_job.business, 'customer.view');
  -- Two sends with the same id wait here, so the second one answers existing.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from jobs.jobs j where j.id = new_id;
  if found then
    if saved.business_id <> create_job.business or saved.created_by is distinct from auth.uid()
       or saved.deleted_at is not null then
      return jsonb_build_object('outcome', 'id_taken');
    end if;
    customer := case when sees_customers then customers.answer_by_id(saved.customer_id) end;
    return jsonb_build_object('outcome', 'existing', 'job', jobs.job_answer(saved), 'customer', customer);
  end if;

  -- After the replay check, so a retry of a saved job still answers existing. 5 minutes of grace
  -- for a slow phone clock or network (SCHEDULED_AT_GRACE_MINUTES).
  if scheduled < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if not exists (select 1 from jobs.job_types t
                  where t.id = create_job.job_type and t.business_id = create_job.business
                    and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;

  if not allow_open_job then
    -- Two new jobs for one phone at once: the second waits and then sees the first.
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(create_job.business::text || create_job.customer_phone, 0));
    select jsonb_agg(j.id order by j.created_at) into open_ids from jobs.jobs j
     where j.customer_id = customers.id_for_phone(create_job.business, create_job.customer_phone)
       and j.business_id = create_job.business and j.deleted_at is null
       and j.status not in ('done', 'canceled');
    if open_ids is not null then
      return jsonb_build_object('outcome', 'open_job_exists', 'open_job_ids',
        case when platform.can(create_job.business, 'job.view_all') then open_ids else '[]'::jsonb end);
    end if;
  end if;

  customer := customers.save_for_job(create_job.business, create_job.customer_phone,
                                     create_job.customer_name, create_job.job_address);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, scheduled_at, urgent,
                         quoted_price_cents, lead_source, notes, custom_fields, created_by,
                         duration_minutes)
    values (new_id, create_job.business, (customer ->> 'id')::uuid, create_job.job_type,
            btrim(job_address), scheduled, is_urgent, quoted_cents, lead,
            nullif(btrim(job_notes), ''), fields, auth.uid(), create_job.duration_minutes)
    returning * into saved;
  return jsonb_build_object('outcome', 'created', 'job', jobs.job_answer(saved),
    'customer', case when sees_customers then customer end);
end
$$;

revoke execute on function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean,
                                           integer, text, text, jsonb, boolean, integer)
  from public, anon, authenticated, service_role;
grant execute on function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean,
                                          integer, text, text, jsonb, boolean, integer)
  to jovi_api;

-- As 20261219140000: the other jobs end at their own length.
create or replace function jobs.tech_busy_job_ids_at(business uuid, tech uuid, job uuid, starts timestamptz,
                                          minutes integer) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(o.id order by jobs.job_start(o.scheduled_at, o.created_at), o.id), '{}')
    from jobs.jobs o
   where o.business_id = tech_busy_job_ids_at.business and o.tech_id = tech_busy_job_ids_at.tech
     and o.id <> tech_busy_job_ids_at.job and o.deleted_at is null
     and o.status in ('accepted', 'on_the_way', 'arrived')
     and jobs.job_start(o.scheduled_at, o.created_at)
         < tech_busy_job_ids_at.starts + make_interval(mins => tech_busy_job_ids_at.minutes)
     and jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => o.duration_minutes)
         > tech_busy_job_ids_at.starts
$$;

-- As 20261219140000: the saved job's own window and length.
create or replace function jobs.tech_busy_job_ids(business uuid, tech uuid, job uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce((
    select jobs.tech_busy_job_ids_at(tech_busy_job_ids.business, tech_busy_job_ids.tech,
                                     tech_busy_job_ids.job, jobs.job_start(j.scheduled_at, j.created_at),
                                     j.duration_minutes)
      from jobs.jobs j
     where j.id = tech_busy_job_ids.job and j.business_id = tech_busy_job_ids.business), '{}')
$$;

-- As 20261219140000, plus `duration_minutes` in changes. A new job type without it takes the
-- type's length. A changed length counts as a change, and as a new window for a taken job
-- (overlap check, tech lock, job_changed notice).
create or replace function jobs.edit_job(business uuid, job uuid, changes jsonb,
                              allow_overlap boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
  busy uuid[];
begin
  if not platform.can(edit_job.business, 'job.create')
     or not platform.can(edit_job.business, 'job.view_all') then
    raise exception 'only someone who creates jobs and sees every job can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = edit_job.job and j.business_id = edit_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  wanted := current;
  if changes ? 'address' then wanted.address := btrim(changes ->> 'address'); end if;
  if changes ? 'job_type_id' then wanted.job_type_id := (changes ->> 'job_type_id')::uuid; end if;
  if changes ? 'custom_fields' then wanted.custom_fields := changes -> 'custom_fields'; end if;
  if changes ? 'scheduled_at' then
    wanted.scheduled_at := (changes ->> 'scheduled_at')::timestamptz;
  end if;
  if changes ? 'urgent' then wanted.urgent := (changes ->> 'urgent')::boolean; end if;
  if changes ? 'quoted_price_cents' then
    wanted.quoted_price_cents := (changes ->> 'quoted_price_cents')::integer;
  end if;
  if changes ? 'lead_source' then wanted.lead_source := changes ->> 'lead_source'; end if;
  if changes ? 'notes' then wanted.notes := nullif(btrim(changes ->> 'notes'), ''); end if;
  -- Whole minutes only: 90.5 fails the cast; the column check refuses outside 5 to 1440.
  if changes ? 'duration_minutes' then
    wanted.duration_minutes := (changes ->> 'duration_minutes')::smallint;
  end if;

  if changes ? 'job_type_id'
     and wanted.job_type_id is distinct from current.job_type_id
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- A new job type without a length takes that type's length (the length starts from the type).
  if wanted.job_type_id is distinct from current.job_type_id and not changes ? 'duration_minutes' then
    select t.duration_minutes into wanted.duration_minutes from jobs.job_types t
     where t.business_id = edit_job.business and t.id = wanted.job_type_id;
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes, wanted.duration_minutes)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes,
      current.duration_minutes) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  -- A taken job's new window (time or length): same overlap rule as assign.
  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and (wanted.scheduled_at is distinct from current.scheduled_at
          or wanted.duration_minutes is distinct from current.duration_minutes) then
    perform dispatch.lock_tech_time(edit_job.business, current.tech_id);
    if not coalesce(edit_job.allow_overlap, false) then
      busy := jobs.tech_busy_job_ids_at(edit_job.business, current.tech_id, edit_job.job,
                                        jobs.job_start(wanted.scheduled_at, current.created_at),
                                        wanted.duration_minutes);
      if cardinality(busy) > 0 then
        return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
      end if;
    end if;
  end if;

  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes,
         duration_minutes = wanted.duration_minutes
   where j.id = edit_job.job
  returning * into current;

  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(edit_job.business, edit_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

-- As 20261219080000: each block's minutes are the job's own length.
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
           'start', jobs.job_start(j.scheduled_at, j.created_at), 'minutes', j.duration_minutes,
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

-- As 20261215002500: each job's minutes are its own length.
create or replace function jobs.my_schedule(from_day date, days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  answer jsonb;
begin
  if my_schedule.days is null or my_schedule.days not between 1 and 7 then
    raise exception 'days is 1 to 7' using errcode = 'invalid_parameter_value';
  end if;

  with biz as (
    select b.id, identity.business_name(b.id) as name, b.zone,
           coalesce(my_schedule.from_day, (now() at time zone b.zone)::date) as first_day,
           (now() at time zone b.zone)::date as today
      from (select x.id, identity.business_time_zone(x.id) as zone
              from unnest(platform.my_business_ids_with('job.update_status')) x(id)) b
  ),
  found as (
    select j.id, j.business_id, j.status, j.urgent, j.address, j.scheduled_at,
           t.name as type_name, t.icon, j.duration_minutes,
           jobs.job_start(j.scheduled_at, j.created_at) as starts, biz.zone
      from biz
      join jobs.jobs j
        on j.business_id = biz.id and j.tech_id = me and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived')
       and jobs.job_start(j.scheduled_at, j.created_at) >= biz.first_day::timestamp at time zone biz.zone
       and jobs.job_start(j.scheduled_at, j.created_at)
           < (biz.first_day + my_schedule.days)::timestamp at time zone biz.zone
      -- Inner join is safe: job_type_id is NOT NULL with a foreign key, so every job has a type.
      join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
  )
  select jsonb_build_object(
    'businesses', (select coalesce(jsonb_agg(jsonb_build_object(
                            'id', biz.id, 'name', coalesce(biz.name, ''), 'time_zone', biz.zone,
                            'today', biz.today) order by biz.name, biz.id), '[]')
                     from biz),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object(
                      'id', f.id, 'business_id', f.business_id, 'status', f.status,
                      'urgent', f.urgent,
                      'job_type', jsonb_build_object('name', f.type_name, 'icon', f.icon),
                      'address', f.address, 'start', f.starts, 'scheduled_at', f.scheduled_at,
                      'minutes', f.duration_minutes, 'day', (f.starts at time zone f.zone)::date)
                    order by f.starts, f.id), '[]')
               from found f))
    into answer;
  return answer;
end
$$;

-- As 20261218233200: this job and the techs' other jobs use their own length.
create or replace function jobs.free_techs(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  this_start timestamptz;
  this_end timestamptz;
  holder uuid;
  day_start timestamptz;
  day_end timestamptz;
  found jsonb;
  header jsonb;
begin
  if not platform.can(free_techs.business, 'job.assign') then
    raise exception 'only someone who can assign jobs asks who is free'
      using errcode = 'insufficient_privilege';
  end if;
  select jobs.job_start(j.scheduled_at, j.created_at),
         jobs.job_start(j.scheduled_at, j.created_at) + make_interval(mins => j.duration_minutes),
         j.tech_id
    into this_start, this_end, holder
    from jobs.jobs j
   where j.id = free_techs.job and j.business_id = free_techs.business and j.deleted_at is null;
  if this_start is null then
    return null;
  end if;
  zone := identity.business_time_zone(free_techs.business);
  day_start := (this_start at time zone zone)::date::timestamp at time zone zone;
  day_end := ((this_start at time zone zone)::date + 1)::timestamp at time zone zone;

  with techs as (
    select ids.id, coalesce(identity.member_name(free_techs.business, ids.id), '') as name,
           ids.id is not distinct from holder as current
      from (select unnest(identity.accepter_ids(free_techs.business))
            union
            select holder where holder is not null) ids(id)
  ),
  -- The tech's other jobs that count for overlap (the tech_busy_job_ids rule). No time bound:
  -- fine at pilot size.
  counted as (
    select o.id, o.tech_id, jobs.job_start(o.scheduled_at, o.created_at) as starts,
           jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => o.duration_minutes) as ends
      from jobs.jobs o
     where o.business_id = free_techs.business and o.id <> free_techs.job and o.deleted_at is null
       and o.status in ('accepted', 'on_the_way', 'arrived')
       and o.tech_id in (select id from techs)
  ),
  -- Clash minutes and overlap_minutes both round up to whole minutes. free_from/free_until look
  -- only at jobs that start this business day, so a job from the day before is missed (known edge).
  answered as (
    select t.id, t.name, t.current, c.clashes,
           (select coalesce(ceil(sum(extract(epoch from upper(r) - lower(r))) / 60), 0)::integer
              from unnest((select range_agg(tstzrange(greatest(k.starts, this_start), least(k.ends, this_end)))
                             from counted k where k.id = any (c.ids))) r) as overlap_minutes,
           (select max(k.ends) from counted k
             where k.tech_id = t.id and k.starts >= day_start and k.starts < day_end
               and k.ends <= this_start) as free_from,
           (select min(k.starts) from counted k
             where k.tech_id = t.id and k.starts >= day_start and k.starts < day_end
               and k.starts > this_start) as free_until
      from techs t
      cross join lateral (
        select b.ids,
               coalesce((select jsonb_agg(jsonb_build_object('job_id', k.id, 'start', k.starts,
                                                             'minutes', ceil(extract(epoch from k.ends - k.starts) / 60)::integer)
                                          order by x.o)
                           from unnest(b.ids) with ordinality x(id, o)
                           join counted k on k.id = x.id), '[]') as clashes
          from (select jobs.tech_busy_job_ids(free_techs.business, t.id, free_techs.job) as ids) b
      ) c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'name', a.name, 'current', a.current, 'overlap_minutes', a.overlap_minutes,
           'free_from', a.free_from, 'free_until', a.free_until, 'clashes', a.clashes)
         order by jsonb_array_length(a.clashes) > 0, a.overlap_minutes, a.name, a.id), '[]')
    into found
    from answered a;

  -- The drawer's header: the jobs.board_row rules (B121), so the board and the drawer agree.
  select jsonb_build_object(
           'number', j.number,
           'customer_name', case when platform.can(j.business_id, 'customer.view')
                                 then customers.contact_by_id(j.business_id, j.customer_id) ->> 'name' end,
           'quoted_price_cents', j.quoted_price_cents,
           'offered_to', case when j.status = 'offered'
                              then cardinality(dispatch.open_offer_tech_ids(j.business_id, j.id))
                              else 0 end)
    into header
    from jobs.jobs j
   where j.id = free_techs.job and j.business_id = free_techs.business;

  return jsonb_build_object(
    'job_id', free_techs.job,
    'job', header,
    'time_zone', zone,
    'start', this_start,
    'minutes', extract(epoch from this_end - this_start)::integer / 60,
    'techs', found);
end
$$;
