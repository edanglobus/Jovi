-- B360: Expo push receipts. The API keeps each ok ticket of a push, pg_cron plans one
-- 'messaging.read_push_receipts' queue item per business every 15 minutes, and the API reads the
-- receipts, forgets gone tokens (DeviceNotRegistered) and settles the tickets (ADR 0018).
-- Spec: agent-os/specs/2026-12-22-1603-push-receipts

-- Signal-like: a ticket lives at most 24 hours (Expo clears receipts then). No audit, no soft
-- delete, no token text copied. The business comes from the notification, for the queue item.
create table messaging.push_tickets (
  id text primary key check (length(id) between 1 and 100), -- Expo's ticket id
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- A forgotten or removed token takes its tickets.
  token_id uuid not null references messaging.push_tokens (id) on delete cascade,
  sent_at timestamptz not null default now()
);
-- Serves the plan, due_push_tickets and settle_push_tickets.
create index push_tickets_business_sent on messaging.push_tickets (business_id, sent_at);
-- Serves the cascade from push_tokens.
create index push_tickets_token on messaging.push_tickets (token_id);

-- Only the functions below touch it.
alter table messaging.push_tickets enable row level security;
revoke all on messaging.push_tickets from public, anon, authenticated, service_role, jovi_api;

-- No caller (asSystem only): keeps the ok tickets of one push. tickets is [{ id, token }]. A token
-- not saved, or now saved for another person than the notification's, is skipped (a gone receipt
-- must never forget someone else's phone); a ticket id already kept changes nothing.
create function messaging.keep_push_tickets(notification uuid, tickets jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  insert into messaging.push_tickets (id, business_id, token_id)
  select t.id, n.business_id, p.id
    from jsonb_to_recordset(coalesce(keep_push_tickets.tickets, '[]')) as t(id text, token text)
    join messaging.notifications n on n.id = keep_push_tickets.notification
    join messaging.push_tokens p on p.token = t.token and p.user_id = n.user_id
   where length(t.id) between 1 and 100
  on conflict (id) do nothing;
end
$$;

-- No caller: the business's ticket ids sent 15 minutes ago or more (and less than 24 hours,
-- Expo cleared the older ones), oldest first, at most max.
create function messaging.due_push_tickets(business uuid, max integer) returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(array_agg(d.id order by d.sent_at, d.id), '{}')
      from (select t.id, t.sent_at
              from messaging.push_tickets t
             where t.business_id = due_push_tickets.business
               and t.sent_at <= now() - interval '15 minutes'
               and t.sent_at > now() - interval '24 hours'
             order by t.sent_at, t.id
             limit greatest(due_push_tickets.max, 0)) d);
end
$$;

-- No caller: done tickets go, gone tickets forget their token (its tickets go by cascade), and
-- tickets sent 24 hours ago or more go. Only the business's own tickets. Answers counts.
create function messaging.settle_push_tickets(business uuid, done text[], gone text[])
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  forgotten integer;
  expired integer;
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  delete from messaging.push_tickets t
   where t.business_id = settle_push_tickets.business
     and t.id = any (coalesce(settle_push_tickets.done, '{}'));

  delete from messaging.push_tokens p
   where p.id in (select t.token_id from messaging.push_tickets t
                   where t.business_id = settle_push_tickets.business
                     and t.id = any (coalesce(settle_push_tickets.gone, '{}')));
  get diagnostics forgotten = row_count;

  delete from messaging.push_tickets t
   where t.business_id = settle_push_tickets.business
     and t.sent_at <= now() - interval '24 hours';
  get diagnostics expired = row_count;

  return jsonb_build_object('forgotten', forgotten, 'expired', expired);
end
$$;

-- One waiting read item per business with a due ticket and no waiting item of that kind.
-- System work: no requester, no platform.queue_kinds row. Answers rows added. Not security
-- definer: only the owner (the cron job) runs it.
create function messaging.plan_push_receipt_reads() returns integer
language sql set search_path = '' as $$
  with added as (
    insert into platform.queue (business_id, kind, payload, run_at)
    select distinct t.business_id, 'messaging.read_push_receipts', '{}'::jsonb, now()
      from messaging.push_tickets t
     where t.sent_at <= now() - interval '15 minutes'
       and not exists (
         select 1 from platform.queue q
          where q.business_id = t.business_id and q.kind = 'messaging.read_push_receipts'
            and q.state = 'waiting')
    returning 1
  )
  select count(*)::integer from added
$$;

revoke execute on function messaging.keep_push_tickets(uuid, jsonb),
  messaging.due_push_tickets(uuid, integer), messaging.settle_push_tickets(uuid, text[], text[]),
  messaging.plan_push_receipt_reads()
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.keep_push_tickets(uuid, jsonb),
  messaging.due_push_tickets(uuid, integer), messaging.settle_push_tickets(uuid, text[], text[])
  to jovi_api;

-- Every 15 minutes at 4, 19, 34, 49 (free minutes). cron.schedule replaces a job of the same
-- name, so one job stays.
select cron.schedule(
  'plan-push-receipt-reads',
  '4-59/15 * * * *',
  'select messaging.plan_push_receipt_reads()'
);
