-- B173: large job-list exports on the queue. The API queues one with analytics.start_jobs_export
-- (row + 'analytics.export_jobs' queue item, ids only), the queue handler builds the file as the
-- requester and ends it with analytics.finish_export (ready + one export_ready notice) or
-- analytics.fail_export; the requester reads it with analytics.read_export, and Storage RLS on
-- the `exports` bucket asks analytics.may_read_export.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue

-- The requester must still hold export.run when the worker claims the item (B225).
insert into platform.queue_kinds (kind, action) values ('analytics.export_jobs', 'export.run');

-- Same list as notificationCategories in @jovi/shared (20261218233000 plus export_ready).
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'evening_summary', 'new_device_login',
    'export_ready')
$$;

-- An export row as the API reads it: never its filters. Granted to no one.
create function analytics.export_answer(e analytics.exports) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'business_id', e.business_id,
                            'requested_by', e.requested_by, 'kind', e.kind, 'state', e.state,
                            'jobs', e.jobs, 'created_at', e.created_at, 'ready_at', e.ready_at,
                            'storage_path', e.storage_path)
$$;

-- Saves a building export for the caller and queues its item, in one transaction. 42501 unless
-- the caller holds export.run in the business now. The same id, person, business and filters
-- again answers the same row and queues nothing; another body answers taken. A person may have
-- 3 exports building in a business at once (EXPORT_MAX_BUILDING; one stuck past 60 minutes,
-- EXPORT_GIVE_UP_MINUTES, no longer counts).
create function analytics.start_jobs_export(business uuid, export uuid, filters jsonb, jobs integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing analytics.exports;
  saved analytics.exports;
begin
  if me is null or not platform.can(start_jobs_export.business, 'export.run') then
    raise exception 'only someone who holds export.run in the business queues an export'
      using errcode = 'insufficient_privilege';
  end if;
  if start_jobs_export.jobs is null or start_jobs_export.jobs < 0
     or start_jobs_export.filters is null then
    raise exception 'jobs must be a count and filters set' using errcode = 'invalid_parameter_value';
  end if;
  -- One person's queueing in one business runs one at a time, so the count below holds.
  perform pg_advisory_xact_lock(hashtextextended(
    'analytics.start_jobs_export:' || start_jobs_export.business::text || ':' || me::text, 0));

  select * into existing from analytics.exports e where e.id = start_jobs_export.export;
  if existing.id is not null then
    -- Filters are cleared once it ends; the same person and business then still retry safely.
    if existing.business_id = start_jobs_export.business and existing.requested_by = me
       and existing.kind = 'jobs' and existing.deleted_at is null
       and (existing.filters is null or existing.filters = start_jobs_export.filters) then
      return jsonb_build_object('outcome', 'started', 'export', analytics.export_answer(existing));
    end if;
    -- taken says only that this random uuid exists, never whose it is or what it holds.
    return jsonb_build_object('outcome', 'taken');
  end if;

  if (select count(*) from analytics.exports e
       where e.business_id = start_jobs_export.business and e.requested_by = me
         and e.state = 'building' and e.deleted_at is null
         -- 60 minutes: EXPORT_GIVE_UP_MINUTES, 3: EXPORT_MAX_BUILDING (@jovi/shared).
         and e.created_at > now() - interval '60 minutes') >= 3 then
    return jsonb_build_object('outcome', 'too_many');
  end if;

  insert into analytics.exports (id, business_id, requested_by, kind, filters, jobs)
  values (start_jobs_export.export, start_jobs_export.business, me, 'jobs',
          start_jobs_export.filters, start_jobs_export.jobs)
  on conflict (id) do nothing
  returning * into saved;
  if saved.id is null then
    -- Another person took the id between the read and the insert.
    return jsonb_build_object('outcome', 'taken');
  end if;
  perform platform.enqueue(start_jobs_export.business, 'analytics.export_jobs',
                           jsonb_build_object('exportId', saved.id), null);
  return jsonb_build_object('outcome', 'started', 'export', analytics.export_answer(saved));
end
$$;

-- Run by the queue worker with no caller: jovi_api calls it from db.asSystem only (rls.md).
-- What the handler needs to build the file as the requester.
create function analytics.export_to_build(business uuid, export uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('outcome', 'ok', 'state', e.state, 'requested_by', e.requested_by,
                               'filters', e.filters, 'jobs', e.jobs)
       from analytics.exports e
      where e.business_id = export_to_build.business and e.id = export_to_build.export
        and e.deleted_at is null),
    jsonb_build_object('outcome', 'not_found'))
$$;

-- One export_ready center row to the requester and, outside their quiet hours, its
-- NotificationSaved outbox row. No switch: they asked for it. Granted to no one: only
-- analytics.finish_export calls it.
create function messaging.notify_export_ready(business uuid, recipient uuid, export uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  insert into messaging.notifications (business_id, user_id, category, export_id)
  values (notify_export_ready.business, notify_export_ready.recipient, 'export_ready',
          notify_export_ready.export)
  returning * into saved;
  return messaging.queue_pushes(jsonb_build_object('notifications',
    jsonb_build_array(messaging.sent_answer(saved))));
end
$$;

-- Run by the queue worker with no caller, after the file is saved. A building export becomes
-- ready (path <business>/<export>.xlsx, filters cleared) and its requester gets one notice, in
-- one transaction. Again: the same answer, nothing new. A late retry past the give-up time
-- (60 minutes, EXPORT_GIVE_UP_MINUTES; the API already shows it failed, LE27) fails it instead,
-- with no notice: its file is never readable (may_read_export needs ready) and the nightly
-- clean-up removes it.
create function analytics.finish_export(business uuid, export uuid, size_bytes integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved analytics.exports;
begin
  update analytics.exports e
     set state = 'failed', failed_at = now(), filters = null
   where e.business_id = finish_export.business and e.id = finish_export.export
     and e.state = 'building' and e.deleted_at is null
     and e.created_at <= now() - interval '60 minutes'
  returning * into saved;
  if saved.id is null then
    update analytics.exports e
       set state = 'ready', ready_at = now(), size_bytes = finish_export.size_bytes,
           filters = null, storage_path = e.business_id::text || '/' || e.id::text || '.xlsx'
     where e.business_id = finish_export.business and e.id = finish_export.export
       and e.state = 'building' and e.deleted_at is null
    returning * into saved;
    if saved.id is not null then
      perform messaging.notify_export_ready(saved.business_id, saved.requested_by, saved.id);
    end if;
  end if;
  if saved.id is null then
    select * into saved from analytics.exports e
     where e.business_id = finish_export.business and e.id = finish_export.export
       and e.deleted_at is null;
    if saved.id is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  end if;
  return jsonb_build_object('outcome', saved.state, 'export', analytics.export_answer(saved));
end
$$;

-- The queued export's one export.run audit row (LE14), as the requester, before the file is
-- saved. Keyed on the export id: a queue retry (Storage down, finish failing) finds the row and
-- writes no second one. 42501 unless the caller asked for this building export and holds
-- export.run in the business now. Only the count is kept (ADR 0011).
create function audit.record_queued_jobs_export(business uuid, export uuid, jobs integer)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  kept uuid;
begin
  if auth.uid() is null or not platform.can(record_queued_jobs_export.business, 'export.run')
     or not exists (
       select 1 from analytics.exports e
        where e.business_id = record_queued_jobs_export.business
          and e.id = record_queued_jobs_export.export
          and e.requested_by = auth.uid() and e.state = 'building' and e.deleted_at is null) then
    raise exception 'only the requester who holds export.run records a queued export'
      using errcode = 'insufficient_privilege';
  end if;
  if record_queued_jobs_export.jobs is null or record_queued_jobs_export.jobs < 0 then
    raise exception 'jobs must be a count' using errcode = 'invalid_parameter_value';
  end if;
  -- Two runs of one item at once still keep one row.
  perform pg_advisory_xact_lock(hashtextextended(
    'audit.record_queued_jobs_export:' || record_queued_jobs_export.export::text, 0));
  select l.id into kept from audit.log l
   where l.business_id = record_queued_jobs_export.business
     and l.row_id = record_queued_jobs_export.export and l.action = 'export.run'
   limit 1;
  if kept is not null then
    return kept;
  end if;
  return audit.record(record_queued_jobs_export.business, auth.uid(), 'export.run',
    'analytics.exports', record_queued_jobs_export.export, null,
    jsonb_build_object('jobs', record_queued_jobs_export.jobs), null);
end
$$;

-- Run by the queue worker with no caller: the list grew past EXPORT_MAX_JOBS since it was
-- queued. A building export becomes failed and its filters are cleared. Safe to repeat.
create function analytics.fail_export(business uuid, export uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved analytics.exports;
begin
  update analytics.exports e
     set state = 'failed', failed_at = now(), filters = null
   where e.business_id = fail_export.business and e.id = fail_export.export
     and e.state = 'building' and e.deleted_at is null;
  select * into saved from analytics.exports e
   where e.business_id = fail_export.business and e.id = fail_export.export
     and e.deleted_at is null;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', saved.state, 'export', analytics.export_answer(saved));
end
$$;

-- The caller's own export, while they hold export.run in the business now; else not_found
-- (someone else's export reads as missing). The API works out failed and expired.
create function analytics.read_export(business uuid, export uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('outcome', 'ok', 'export', analytics.export_answer(e))
       from analytics.exports e
      where e.business_id = read_export.business and e.id = read_export.export
        and e.requested_by = auth.uid() and e.deleted_at is null
        and platform.can(e.business_id, 'export.run')),
    jsonb_build_object('outcome', 'not_found'))
$$;

-- Storage RLS asks this about the caller's read of an `exports` object: their own ready export,
-- inside 7 days (EXPORT_KEEP_DAYS), while they hold export.run. Only a boolean.
create function analytics.may_read_export(bucket text, name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select may_read_export.bucket = 'exports' and exists (
    select 1 from analytics.exports e
     where e.storage_path = may_read_export.name
       and e.requested_by = auth.uid()
       and e.state = 'ready' and e.deleted_at is null
       -- 7 days: EXPORT_KEEP_DAYS in @jovi/shared.
       and e.ready_at > now() - interval '7 days'
       and platform.can(e.business_id, 'export.run'))
$$;

-- Same function as 20261218160218, except an export_ready row also has export_id.
create or replace function messaging.notifications_page(business uuid, before_at timestamptz,
                                                        before_id uuid, max_rows integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p)
                     || jsonb_build_object(
                          'business_name', identity.business_name(p.business_id),
                          'job_title', case when p.job_id is not null
                                            then jobs.title_seen_by_caller(p.business_id, p.job_id) end,
                          'job_number', c.seen -> 'number',
                          'amount_cents', c.seen -> 'amount_cents')
                     -- Only on rows about an export, so every other row answers as before.
                     || case when p.export_id is not null
                             then jsonb_build_object('export_id', p.export_id) else '{}' end
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p
      cross join lateral (
        select case when p.category = 'job_closed' and p.job_id is not null
                    then jobs.closed_notice_seen_by_caller(p.business_id, p.job_id) end as seen) c),
    '[]'));
end
$$;

revoke execute on function analytics.export_answer(analytics.exports),
  analytics.start_jobs_export(uuid, uuid, jsonb, integer), analytics.export_to_build(uuid, uuid),
  analytics.finish_export(uuid, uuid, integer), analytics.fail_export(uuid, uuid),
  analytics.read_export(uuid, uuid), analytics.may_read_export(text, text),
  messaging.notify_export_ready(uuid, uuid, uuid),
  audit.record_queued_jobs_export(uuid, uuid, integer)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function analytics.start_jobs_export(uuid, uuid, jsonb, integer),
  analytics.export_to_build(uuid, uuid), analytics.finish_export(uuid, uuid, integer),
  analytics.fail_export(uuid, uuid), analytics.read_export(uuid, uuid),
  audit.record_queued_jobs_export(uuid, uuid, integer)
  to jovi_api;
grant execute on function analytics.may_read_export(text, text) to authenticated;

-- Storage RLS for `exports` (B170 left it with no policy): read only. No insert, update or
-- delete policy: the API saves with the secret key, B174 deletes.
create policy exports_read on storage.objects for select to authenticated
  using (bucket_id = 'exports' and analytics.may_read_export(bucket_id, name));
