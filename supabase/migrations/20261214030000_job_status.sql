-- Job statuses (F3, B14): legal order, an event row per change, stuck after 60 minutes on the way.
-- Spec: agent-os/specs/2026-12-14-0300-job-status

-- When the status last changed: stuck is read from it.
alter table jobs.jobs add column status_changed_at timestamptz not null default now();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'status_changed_at', false);

-- The legal order (F3). done and canceled are final.
create function jobs.is_legal_move(from_status text, to_status text) returns boolean
language sql immutable set search_path = '' as $$
  select case from_status
    when 'new' then to_status in ('offered', 'accepted', 'canceled')
    when 'offered' then to_status in ('accepted', 'canceled')
    when 'accepted' then to_status in ('on_the_way', 'canceled')
    when 'on_the_way' then to_status in ('arrived', 'canceled')
    when 'arrived' then to_status in ('done', 'canceled')
    else false
  end
$$;

-- Every writer (dispatch, the status function, close) goes through this, so no jump slips by.
-- Definer so a writer with an update grant (service_role) needs no grant on is_legal_move.
create function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;
create trigger check_status_move before update of status on jobs.jobs
  for each row execute function jobs.check_status_move();

-- One row per status change, with who, when and (if the phone sent it) where. Append-only, except
-- that jobs.erase_event_points may clear the point (ADR 0011: personal values stay erasable).
create table jobs.job_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  -- Null when the job was created.
  from_status text,
  to_status text not null,
  -- Null when no person made the change (a migration or the database owner).
  user_id uuid references identity.users (id),
  -- The moment itself, so two changes in one transaction keep their order.
  occurred_at timestamptz not null default clock_timestamp(),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  accuracy_m double precision check (accuracy_m between 0 and 100000),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  check ((lat is null) = (lng is null)),
  check (accuracy_m is null or lat is not null)
);
create index job_events_business_job on jobs.job_events (business_id, job_id, occurred_at);

create function jobs.refuse_event_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The one change allowed: clearing the point, nothing else.
  if tg_op = 'UPDATE' and new.lat is null and new.lng is null and new.accuracy_m is null
     and (to_jsonb(new) - array['lat', 'lng', 'accuracy_m'])
         = (to_jsonb(old) - array['lat', 'lng', 'accuracy_m']) then
    return new;
  end if;
  raise exception 'jobs.job_events is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on jobs.job_events
  for each row execute function jobs.refuse_event_change();
create trigger refuse_truncate before truncate on jobs.job_events
  for each statement execute function jobs.refuse_event_change();

create trigger audit after insert or update or delete on jobs.job_events
  for each row execute function audit.capture_change();
-- ADR 0011: the point is where the tech was, so it is personal.
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_events', 'id', false),
  ('jobs.job_events', 'business_id', false),
  ('jobs.job_events', 'job_id', false),
  ('jobs.job_events', 'from_status', false),
  ('jobs.job_events', 'to_status', false),
  ('jobs.job_events', 'user_id', false),
  ('jobs.job_events', 'occurred_at', false),
  ('jobs.job_events', 'lat', true),
  ('jobs.job_events', 'lng', true),
  ('jobs.job_events', 'accuracy_m', true);

alter table jobs.job_events enable row level security;
grant select on jobs.job_events to authenticated;
-- Rows come only from the trigger below, so no role writes them directly.
grant select on jobs.job_events to service_role;
-- 8.6: whoever sees every job sees its history, while the job is live. A tech's own timeline
-- comes with its screen (B15).
create policy job_events_read on jobs.job_events for select to authenticated
  using ((select platform.can(business_id, 'job.view_all'))
         and exists (select 1 from jobs.jobs j
                      where j.id = job_events.job_id and j.business_id = job_events.business_id
                        and j.deleted_at is null));

-- Clears every GPS point a person's moves recorded, for a deletion request (CCPA, ADR 0011).
-- Granted to no one: the erase flow (B64) calls it.
create function jobs.erase_event_points(person uuid) returns integer
language sql security definer set search_path = '' as $$
  with cleared as (
    update jobs.job_events e set lat = null, lng = null, accuracy_m = null
     where e.user_id = erase_event_points.person and e.lat is not null
    returning 1)
  select count(*)::int from cleared
$$;

-- Writes the event. The point comes through the setting jobs.event_point: only jobs.move_status
-- may set it, local to its transaction, and it clears it right after its update.
create function jobs.record_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  point jsonb := nullif(current_setting('jobs.event_point', true), '')::jsonb;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m)
    values (new.business_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            auth.uid(), (point ->> 'lat')::float8, (point ->> 'lng')::float8,
            (point ->> 'accuracy_m')::float8);
  end if;
  return null;
end
$$;
create trigger record_status_change after insert or update of status on jobs.jobs
  for each row execute function jobs.record_status_change();

-- The job answer gains stuck: on the way for more than 60 minutes (F3).
create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'customer_id', saved.customer_id, 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', saved.address, 'scheduled_at', saved.scheduled_at,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source, 'notes', saved.notes, 'custom_fields', saved.custom_fields,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
$$;

-- Moves a job on the way or arrived, with an optional GPS point. Needs job.update_status, and the
-- job is the caller's own, or the caller sees every job (8.6: the owner moves statuses too).
-- done and canceled come with close (B16). Answers {outcome}: moved {job} (also when it already
-- has that status: a retry adds no event) | illegal | not_found.
create function jobs.move_status(
  business uuid, job uuid, to_status text, lat double precision, lng double precision,
  accuracy_m double precision
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(move_status.business, 'job.update_status') then
    raise exception 'only someone who moves jobs can move one'
      using errcode = 'insufficient_privilege';
  end if;
  if move_status.to_status is null or move_status.to_status not in ('on_the_way', 'arrived') then
    raise exception 'a job moves here only to on_the_way or arrived, not %', move_status.to_status
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = move_status.job and j.business_id = move_status.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.tech_id is distinct from auth.uid()
     and not platform.can(move_status.business, 'job.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = move_status.to_status then
    return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer(current));
  end if;
  if not jobs.is_legal_move(current.status, move_status.to_status) then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  perform set_config('jobs.event_point', case when move_status.lat is not null then
    jsonb_build_object('lat', move_status.lat, 'lng', move_status.lng,
                       'accuracy_m', move_status.accuracy_m)::text else '' end, true);
  update jobs.jobs j set status = move_status.to_status where j.id = move_status.job
    returning * into current;
  perform set_config('jobs.event_point', '', true);
  return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer(current));
end
$$;

revoke execute on function jobs.is_legal_move(text, text), jobs.check_status_move(),
  jobs.refuse_event_change(), jobs.record_status_change(), jobs.erase_event_points(uuid),
  jobs.move_status(uuid, uuid, text, double precision, double precision, double precision)
  from public, anon, authenticated, service_role;
grant execute on function
  jobs.move_status(uuid, uuid, text, double precision, double precision, double precision)
  to jovi_api;
