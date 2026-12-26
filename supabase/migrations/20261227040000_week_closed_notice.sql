-- B646: closing a tech's week tells the tech (week_closed), in the settlement's own transaction, so
-- there is never one without the other. F17: settings, quiet hours. Functions only.
-- Spec: agent-os/specs/2026-12-26-0840-week-closed-notice

-- One week_closed for the tech, and a NotificationSaved outbox row when it pushes now. A tech who left
-- the business (or was turned off) gets none. Answers how many were saved. Granted to no one: only
-- ledger.close_settlement calls it.
create function messaging.notify_week_closed(business uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if not exists (select 1 from identity.memberships m
                  where m.business_id = notify_week_closed.business
                    and m.user_id = notify_week_closed.tech
                    and m.active and m.deleted_at is null) then
    return 0;
  end if;
  saved := messaging.record(notify_week_closed.business, notify_week_closed.tech, 'week_closed', null);
  if saved.id is not null then
    made := jsonb_build_array(messaging.sent_answer(saved));
  end if;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

revoke execute on function messaging.notify_week_closed(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- As in 20261223110000, and a closed week notifies its tech. Same signature, so the grants stay.
create or replace function ledger.close_settlement(business uuid, tech uuid, seen_cents bigint default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  saved ledger.settlements;
  taken uuid[];
  total bigint;
begin
  if not platform.can(close_settlement.business, 'settlement.manage') then
    raise exception 'only someone who manages settlements can close a week'
      using errcode = 'insufficient_privilege';
  end if;
  perform ledger.lock_tech_week(close_settlement.business, close_settlement.tech);
  -- One read: the ids and the sum come from the same rows, after the lock.
  select array_agg(e.id), sum(e.cents)::bigint into taken, total
    from ledger.entries e
   where e.business_id = close_settlement.business and e.tech_id = close_settlement.tech
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id);
  if taken is null then
    return jsonb_build_object('outcome', 'nothing_to_settle');
  end if;
  if close_settlement.seen_cents is not null and close_settlement.seen_cents <> total then
    return jsonb_build_object('outcome', 'balance_changed');
  end if;
  insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count, closed_by)
  values (close_settlement.business, close_settlement.tech, total, cardinality(taken), auth.uid())
  returning * into saved;
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    select close_settlement.business, saved.id, t from unnest(taken) t;
  -- An owner who closes their own week needs no notice of it (as job_closed, B218).
  if close_settlement.tech is distinct from auth.uid() then
    perform messaging.notify_week_closed(close_settlement.business, close_settlement.tech);
  end if;
  return jsonb_build_object('outcome', 'closed', 'settlement', ledger.settlement_answer(saved));
end
$$;
