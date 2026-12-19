-- B204: editing a taken job's time moves its reminder and checks overlap.
-- Spec: agent-os/specs/2026-12-19-0245-edit-time-reminder
-- Changes messaging.notifications (new column remind_for, check, index swap), the reminder
-- sweep (20261215020100), jobs.tech_busy_job_ids (20261214203000) and jobs.edit_job
-- (20261215214000, now with allow_overlap).

-- Reminder keyed on the time: one reminder per job, tech and job time, so a moved job reminds
-- again for its new time, and a move back to a reminded time does not.
alter table messaging.notifications add column remind_for timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.notifications', 'remind_for', false);

-- Reminders sent before this change remind of the job's current time (or its start for a "now"
-- job), so the sweep never reminds again of a time already reminded. Its own function so a test
-- can run it again. Granted to no one.
create function messaging.backfill_reminder_times() returns void
language sql set search_path = '' as $$
  update messaging.notifications n
     set remind_for = coalesce((select jobs.job_start(j.scheduled_at, j.created_at)
                                  from jobs.jobs j where j.id = n.job_id),
                               n.created_at)
   where n.category = 'job_reminder' and n.remind_for is null
$$;

revoke execute on function messaging.backfill_reminder_times()
  from public, anon, authenticated, service_role, jovi_api;

select messaging.backfill_reminder_times();

alter table messaging.notifications add constraint notifications_remind_for
  check ((category = 'job_reminder') = (remind_for is not null));

drop index messaging.notifications_one_reminder;
-- Two sweeps at once still remind once per time.
create unique index notifications_one_reminder_per_time
  on messaging.notifications (job_id, user_id, remind_for) where category = 'job_reminder';

-- Same as 20261215020100, except a reminder holds the time it reminds of: a job reminds once
-- per time. Writes the row itself (messaging.record has no time), with the same settings check
-- in the same statement.
create or replace function messaging.remind_scheduled_jobs(lead_minutes integer, max_rows integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  due record;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  for due in
    select j.business_id, j.id as job_id, j.tech_id, j.scheduled_at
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
                          and n.category = 'job_reminder' and n.remind_for = j.scheduled_at)
     order by j.scheduled_at, j.id
     limit least(greatest(remind_scheduled_jobs.max_rows, 0), 1000)
  loop
    saved := null;
    insert into messaging.notifications (business_id, user_id, category, job_id, remind_for)
      select due.business_id, due.tech_id, 'job_reminder', due.job_id, due.scheduled_at
       where coalesce((select s.enabled from messaging.settings s
                        where s.business_id = due.business_id and s.user_id = due.tech_id
                          and s.category = 'job_reminder'), true)
      on conflict do nothing
      returning * into saved;
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

-- One overlap rule. A tech's other taken jobs whose time meets the window [starts, starts +
-- minutes). Touching ends are not an overlap; done, canceled and deleted jobs never block. For
-- a job not saved yet with this window (edit). Not a definer, granted to no one.
create function jobs.tech_busy_job_ids_at(business uuid, tech uuid, job uuid, starts timestamptz,
                                          minutes integer) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(o.id order by jobs.job_start(o.scheduled_at, o.created_at), o.id), '{}')
    from jobs.jobs o
    join jobs.job_types ot on ot.business_id = o.business_id and ot.id = o.job_type_id
   where o.business_id = tech_busy_job_ids_at.business and o.tech_id = tech_busy_job_ids_at.tech
     and o.id <> tech_busy_job_ids_at.job and o.deleted_at is null
     and o.status in ('accepted', 'on_the_way', 'arrived')
     and jobs.job_start(o.scheduled_at, o.created_at)
         < tech_busy_job_ids_at.starts + make_interval(mins => tech_busy_job_ids_at.minutes)
     and jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => ot.duration_minutes)
         > tech_busy_job_ids_at.starts
$$;

-- Same signature and answers as 20261214203000: the saved job's own window.
create or replace function jobs.tech_busy_job_ids(business uuid, tech uuid, job uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce((
    select jobs.tech_busy_job_ids_at(tech_busy_job_ids.business, tech_busy_job_ids.tech,
                                     tech_busy_job_ids.job, jobs.job_start(j.scheduled_at, j.created_at),
                                     t.duration_minutes)
      from jobs.jobs j
      join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
     where j.id = tech_busy_job_ids.job and j.business_id = tech_busy_job_ids.business), '{}')
$$;

revoke execute on function jobs.tech_busy_job_ids_at(uuid, uuid, uuid, timestamptz, integer)
  from public, anon, authenticated, service_role, jovi_api;

-- Same as 20261215214000, plus allow_overlap: a taken job whose time or job type changes takes
-- its tech's time lock (same key as assign and accept), then answers tech_busy {busy_job_ids}
-- over another of its tech's jobs unless allow_overlap. Lock order: job row -> tech lock.
drop function jobs.edit_job(uuid, uuid, jsonb);
create function jobs.edit_job(business uuid, job uuid, changes jsonb,
                              allow_overlap boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
  minutes integer;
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

  if changes ? 'job_type_id'
     and wanted.job_type_id is distinct from current.job_type_id
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  -- A taken job's new window (time or job type length): same overlap rule as assign.
  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and (wanted.scheduled_at is distinct from current.scheduled_at
          or wanted.job_type_id is distinct from current.job_type_id) then
    perform dispatch.lock_tech_time(edit_job.business, current.tech_id);
    if not coalesce(edit_job.allow_overlap, false) then
      select t.duration_minutes into minutes from jobs.job_types t
       where t.business_id = edit_job.business and t.id = wanted.job_type_id;
      busy := jobs.tech_busy_job_ids_at(edit_job.business, current.tech_id, edit_job.job,
                                        jobs.job_start(wanted.scheduled_at, current.created_at),
                                        minutes);
      if cardinality(busy) > 0 then
        return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
      end if;
    end if;
  end if;

  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes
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

revoke execute on function jobs.edit_job(uuid, uuid, jsonb, boolean)
  from public, anon, authenticated, service_role;
grant execute on function jobs.edit_job(uuid, uuid, jsonb, boolean) to jovi_api;
