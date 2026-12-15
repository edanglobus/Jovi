-- B197: a tech's ask for a fix notifies the people who can fix it (fix_requested), and the
-- correction that answers the ask notifies the tech (fix_answered). F17: settings, quiet hours.
-- Spec: agent-os/specs/2026-12-15-2200-fix-request-notices

-- Same list as notificationCategories in @jovi/shared, plus fix_requested (owner) and
-- fix_answered (tech).
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'job_taken', 'job_not_taken', 'job_handed_back', 'fix_requested',
    'job_closed', 'job_stuck', 'evening_summary')
$$;

-- One fix_requested for each job.change_amount_after_close holder except the asking tech, and a
-- NotificationSaved outbox row for each that pushes now, in the ask's transaction. Answers how
-- many were queued. Granted to no one: only ledger.ask_fix calls it.
create function messaging.notify_fix_requested(business uuid, job uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_fix_requested.business,
                                                         'job.change_amount_after_close') loop
    continue when holder = notify_fix_requested.tech;
    saved := messaging.record(notify_fix_requested.business, holder, 'fix_requested',
                              notify_fix_requested.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- One fix_answered for the tech whose ask was answered, pushed like above. A tech who left the
-- business (or was turned off) gets none. Granted to no one: only ledger.answer_fix_requests
-- calls it.
create function messaging.notify_fix_answered(business uuid, job uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if not exists (select 1 from identity.memberships m
                  where m.business_id = notify_fix_answered.business
                    and m.user_id = notify_fix_answered.tech
                    and m.active and m.deleted_at is null) then
    return 0;
  end if;
  saved := messaging.record(notify_fix_answered.business, notify_fix_answered.tech, 'fix_answered',
                            notify_fix_answered.job);
  if saved.id is not null then
    made := jsonb_build_array(messaging.sent_answer(saved));
  end if;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- As in 20261215103400, and each ask it answers notifies its tech. An answered ask is no longer
-- open, so a second correction notifies no one.
create or replace function ledger.answer_fix_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  answered ledger.fix_requests;
begin
  for answered in
    update ledger.fix_requests f
       set answered_at = now(), answered_entry_id = new.id
     where f.business_id = new.business_id and f.job_id = new.job_id and f.tech_id = new.tech_id
       and f.answered_at is null and f.deleted_at is null
    returning f.*
  loop
    perform messaging.notify_fix_answered(answered.business_id, answered.job_id, answered.tech_id);
  end loop;
  return null;
end
$$;

-- As in 20261215103400, and a new ask notifies the people who can fix it.
create or replace function ledger.ask_fix(business uuid, job uuid, reason text, note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := ledger.own_done_job(ask_fix.business, ask_fix.job);
  saved ledger.fix_requests;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note)
  values (ask_fix.business, ask_fix.job, auth.uid(), ask_fix.reason, ask_fix.note)
  on conflict (business_id, job_id, tech_id) where answered_at is null and deleted_at is null
  do nothing
  returning * into saved;
  if saved.id is null then
    return jsonb_build_object('outcome', 'fix_already_asked');
  end if;
  perform messaging.notify_fix_requested(ask_fix.business, ask_fix.job, auth.uid());
  return jsonb_build_object('outcome', 'asked', 'fix_request', ledger.fix_request_answer(saved));
end
$$;

revoke execute on function messaging.notify_fix_requested(uuid, uuid, uuid),
  messaging.notify_fix_answered(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
