-- Quiet hours (only urgent notifications push) and unavailable techs (no new offers), F17, B75.
-- Spec: agent-os/specs/2026-12-14-2350-quiet-hours

-- A person's daily quiet window in one business, in the business time zone. Start is in the
-- window, end is not; end before start crosses midnight. Both null = cleared. No row = none.
create table messaging.quiet_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  starts time,
  ends time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quiet_hours_one unique (business_id, user_id),
  constraint quiet_hours_both check ((starts is null) = (ends is null)),
  constraint quiet_hours_not_empty check (starts <> ends)
);

-- A tech who turned new offers off (or on again) in one business. No row = available.
create table dispatch.availability (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  tech_id uuid not null references identity.users (id),
  available boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint availability_one unique (business_id, tech_id)
);

create trigger audit after insert or update or delete on messaging.quiet_hours
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on dispatch.availability
  for each row execute function audit.capture_change();
-- ADR 0011: a person's daily quiet window is close to a sleep schedule, so it is personal.
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.quiet_hours', 'id', false),
  ('messaging.quiet_hours', 'business_id', false),
  ('messaging.quiet_hours', 'user_id', false),
  ('messaging.quiet_hours', 'starts', true),
  ('messaging.quiet_hours', 'ends', true),
  ('messaging.quiet_hours', 'created_at', false),
  ('messaging.quiet_hours', 'updated_at', false),
  ('dispatch.availability', 'id', false),
  ('dispatch.availability', 'business_id', false),
  ('dispatch.availability', 'tech_id', false),
  ('dispatch.availability', 'available', false),
  ('dispatch.availability', 'created_at', false),
  ('dispatch.availability', 'updated_at', false);

alter table messaging.quiet_hours enable row level security;
alter table dispatch.availability enable row level security;
grant select on messaging.quiet_hours, dispatch.availability to authenticated;
grant select, insert, update, delete on messaging.quiet_hours, dispatch.availability to service_role;
-- A person reads only their own, in businesses they are still active in. Writes go through the API.
create policy quiet_hours_read on messaging.quiet_hours for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));
create policy availability_read on dispatch.availability for select to authenticated
  using (tech_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- Is a local wall clock time inside the window? Pure, so tests need no clock.
create function messaging.in_quiet_hours(starts time, ends time, at_time time) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when in_quiet_hours.starts is null or in_quiet_hours.ends is null then false
    when in_quiet_hours.starts < in_quiet_hours.ends
      then in_quiet_hours.at_time >= in_quiet_hours.starts and in_quiet_hours.at_time < in_quiet_hours.ends
    else in_quiet_hours.at_time >= in_quiet_hours.starts or in_quiet_hours.at_time < in_quiet_hours.ends
  end
$$;

-- Jobs door for messaging: is the job's Urgent toggle (F1) on? False for no such job. The one
-- place that says what "urgent" means for quiet hours. Granted to no one.
create function jobs.is_urgent(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select j.urgent from jobs.jobs j
                    where j.business_id = is_urgent.business and j.id = is_urgent.job), false)
$$;

-- Push now? No, when the person is inside their quiet hours in this business and the
-- notification is not about an urgent job. Only definer senders call it. Granted to no one.
create function messaging.should_push(business uuid, recipient uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select not coalesce((
           select messaging.in_quiet_hours(q.starts, q.ends,
                    (now() at time zone identity.business_time_zone(should_push.business))::time)
             from messaging.quiet_hours q
            where q.business_id = should_push.business and q.user_id = should_push.recipient), false)
      or (should_push.job is not null and jobs.is_urgent(should_push.business, should_push.job))
$$;

-- A new row as senders answer it: the row plus push (false = center only, no push).
create function messaging.sent_answer(n messaging.notifications) returns jsonb
language sql stable set search_path = '' as $$
  select messaging.notification_answer(n)
         || jsonb_build_object('push', messaging.should_push(n.business_id, n.user_id, n.job_id))
$$;

-- Senders: same as before (latest definitions: 20261214090000, 20261214183000,
-- 20261214203000), each new row now answered with push.

create or replace function messaging.notify_offers(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if not platform.can(notify_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can notify offers'
      using errcode = 'insufficient_privilege';
  end if;
  foreach tech in array dispatch.open_offer_tech_ids(notify_offers.business, notify_offers.job) loop
    saved := messaging.record(notify_offers.business, tech, 'job_offer', notify_offers.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

create or replace function messaging.alert_unanswered_offers(waited_minutes integer, max_rows integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pair record;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  for pair in
    select j.business_id, j.id as job_id, holder
      from jobs.jobs j
      join lateral (select max(o.sent_at) as newest from dispatch.job_offers o
                     where o.job_id = j.id) last_offer on true
      cross join lateral unnest(identity.permission_holder_ids(j.business_id, 'job.assign')) holder
     where j.status = 'offered' and j.deleted_at is null
       and last_offer.newest <= now() - make_interval(mins => alert_unanswered_offers.waited_minutes)
       and coalesce((select s.enabled from messaging.settings s
                      where s.business_id = j.business_id and s.user_id = holder
                        and s.category = 'job_not_taken'), true)
       and not exists (select 1 from messaging.notifications n
                        where n.job_id = j.id and n.user_id = holder
                          and n.category = 'job_not_taken')
     order by last_offer.newest, j.id, holder
     limit least(greatest(alert_unanswered_offers.max_rows, 0), 1000)
  loop
    saved := messaging.record(pair.business_id, pair.holder, 'job_not_taken', pair.job_id);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

create or replace function messaging.remind_scheduled_jobs(lead_minutes integer, max_rows integer)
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
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

-- {start, end} as HH:MM, or null.
create function messaging.quiet_hours_answer(starts time, ends time) returns jsonb
language sql immutable set search_path = '' as $$
  select case when quiet_hours_answer.starts is null then null
              else jsonb_build_object('start', to_char(quiet_hours_answer.starts, 'HH24:MI'),
                                      'end', to_char(quiet_hours_answer.ends, 'HH24:MI')) end
$$;

-- The caller's quiet hours in one business. Answers {outcome}: ok {quiet_hours} | not_found.
create function messaging.quiet_hours_of(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved messaging.quiet_hours;
begin
  if not (quiet_hours_of.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from messaging.quiet_hours q
   where q.business_id = quiet_hours_of.business and q.user_id = auth.uid();
  return jsonb_build_object('outcome', 'ok',
    'quiet_hours', messaging.quiet_hours_answer(saved.starts, saved.ends));
end
$$;

-- Sets (or clears, both null) the caller's quiet hours in one business. Start equal to end, or
-- one time without the other, fails (23514). Answers {outcome}: ok {quiet_hours} | not_found.
create function messaging.set_quiet_hours(business uuid, starts time, ends time) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.quiet_hours;
begin
  if not (set_quiet_hours.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  insert into messaging.quiet_hours (business_id, user_id, starts, ends)
  values (set_quiet_hours.business, auth.uid(), set_quiet_hours.starts, set_quiet_hours.ends)
  on conflict on constraint quiet_hours_one
    do update set starts = excluded.starts, ends = excluded.ends, updated_at = now()
  returning * into saved;
  return jsonb_build_object('outcome', 'ok',
    'quiet_hours', messaging.quiet_hours_answer(saved.starts, saved.ends));
end
$$;

-- The caller's availability in one business (no row = available). Needs job.accept. Answers
-- {outcome}: ok {available} | not_found.
create function dispatch.availability_of(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (availability_of.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(availability_of.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has availability'
      using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object('outcome', 'ok', 'available', coalesce((
    select a.available from dispatch.availability a
     where a.business_id = availability_of.business and a.tech_id = auth.uid()), true));
end
$$;

-- Turns new offers to the caller on or off in one business. Open offers stay. Needs
-- job.accept. Answers {outcome}: ok {available} | not_found.
create function dispatch.set_availability(business uuid, available boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (set_availability.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(set_availability.business, 'job.accept') then
    raise exception 'only someone who accepts jobs can change availability'
      using errcode = 'insufficient_privilege';
  end if;
  insert into dispatch.availability (business_id, tech_id, available)
  values (set_availability.business, auth.uid(), set_availability.available)
  on conflict on constraint availability_one
    do update set available = excluded.available, updated_at = now();
  return jsonb_build_object('outcome', 'ok', 'available', set_availability.available);
end
$$;

-- Same as 20261214002000, plus: everyone skips unavailable techs, and a picked unavailable tech
-- answers unavailable {tech_ids} (nothing is sent). Answers {outcome}: sent {job, offers} |
-- not_found | not_open | bad_techs {tech_ids} | unavailable {tech_ids} | no_techs.
create or replace function dispatch.send_offers(business uuid, job uuid, techs uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  unavailable uuid[];
  targets uuid[];
  bad jsonb;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(send_offers.business, send_offers.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;

  accepters := identity.accepter_ids(send_offers.business);
  -- A row of a tech who lost job.accept may stay; it is harmless, accepters filters them out.
  unavailable := array(select a.tech_id from dispatch.availability a
                        where a.business_id = send_offers.business and not a.available);
  if techs is null then
    targets := array(select t from unnest(accepters) t
                      where t <> auth.uid() and not (t = any (unavailable)));
  else
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where not (t = any (accepters));
    if bad is not null then
      return jsonb_build_object('outcome', 'bad_techs', 'tech_ids', bad);
    end if;
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where t = any (unavailable);
    if bad is not null then
      return jsonb_build_object('outcome', 'unavailable', 'tech_ids', bad);
    end if;
    targets := array(select distinct t from unnest(techs) t);
  end if;
  if cardinality(targets) = 0 then
    return jsonb_build_object('outcome', 'no_techs');
  end if;

  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    select send_offers.business, send_offers.job, t, auth.uid() from unnest(targets) t
    on conflict (job_id, tech_id) do nothing;
  return jsonb_build_object('outcome', 'sent', 'job', jobs.mark_offered(send_offers.job),
    'offers', dispatch.offers_of(send_offers.job));
end
$$;

revoke execute on function messaging.in_quiet_hours(time, time, time), jobs.is_urgent(uuid, uuid),
  messaging.should_push(uuid, uuid, uuid), messaging.sent_answer(messaging.notifications),
  messaging.quiet_hours_answer(time, time),
  messaging.quiet_hours_of(uuid), messaging.set_quiet_hours(uuid, time, time),
  dispatch.availability_of(uuid), dispatch.set_availability(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function messaging.quiet_hours_of(uuid), messaging.set_quiet_hours(uuid, time, time),
  dispatch.availability_of(uuid), dispatch.set_availability(uuid, boolean)
  to jovi_api;
