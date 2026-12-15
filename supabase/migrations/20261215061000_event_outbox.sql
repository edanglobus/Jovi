-- Event outbox (B76): events are written in the same transaction as the change, and the API
-- delivers them after commit with retries. Spec: agent-os/specs/2026-12-15-0450-event-outbox

-- One row per domain event. A signal-like table: ids and facts only, no personal data, no soft
-- delete, no audit trigger (every claim would write an audit row; audit-and-delete.md).
-- Delivered rows stay; a later pg_cron job deletes old ones.
create table platform.outbox (
  id uuid primary key default gen_random_uuid(),
  -- restrict, like monthly_goals: a business with events is never deleted from under them.
  business_id uuid not null references identity.businesses (id) on delete restrict,
  name text not null,
  -- Ids and facts only: 1 KB is far above any ids-only payload and stops a whole record.
  payload jsonb not null check (octet_length(payload::text) <= 1024),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  state text not null default 'waiting' check (state in ('waiting', 'delivered', 'failed')),
  attempts integer not null default 0,
  next_try_at timestamptz not null default now(),
  delivered_at timestamptz,
  -- Error class and message, cut to 500 chars; never a payload value.
  last_error text check (char_length(last_error) <= 500)
);
-- claim_events reads waiting rows in (created_at, id) order and stops at `max`: this index walks
-- them in that order, so the next_try_at filter only skips the few rows still in a lease or wait.
create index outbox_due on platform.outbox (created_at, id) where state = 'waiting';
create index on platform.outbox (business_id);

-- Only the API touches rows, through the functions below: RLS on, no policy, no grant to the app
-- or to jovi_api (rls.md, like platform.idempotency_keys).
alter table platform.outbox enable row level security;
grant select, insert, update, delete on platform.outbox to service_role;

-- Writes one event in the caller's transaction. Only for a business the caller is in, so the API
-- can't write events for another business. Answers the id.
create function platform.add_event(business uuid, event_name text, occurred timestamptz,
                                   payload jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  if not (add_event.business = any (platform.my_business_ids())) then
    raise exception 'only a member of the business can write its events'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (add_event.business, add_event.event_name, add_event.payload, add_event.occurred)
  returning id into saved;
  return saved;
end
$$;

-- Hands out up to `max` due rows, oldest first. Each gets one more attempt and a 60 second lease:
-- a deliverer that dies mid-row gives it back after a minute, and skip locked keeps two API
-- instances from taking the same row at once.
create function platform.claim_events(max integer)
returns setof platform.outbox
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select o.id from platform.outbox o
     where o.state = 'waiting' and o.next_try_at <= now()
     order by o.created_at, o.id
     limit claim_events.max
       for update skip locked
  ), claimed as (
    update platform.outbox o
       set attempts = o.attempts + 1, next_try_at = now() + interval '60 seconds'
      from picked
     where o.id = picked.id
    returning o.*
  )
  select * from claimed c order by c.created_at, c.id;
end
$$;

-- Every listener ran: the row is never claimed again. Only a waiting row: a row that already
-- gave up (failed) stays failed.
create function platform.event_delivered(id uuid)
returns void
language sql security definer set search_path = '' as $$
  update platform.outbox o set state = 'delivered', delivered_at = now(), last_error = null
   where o.id = event_delivered.id and o.state = 'waiting'
$$;

-- A listener threw: try again after 2^attempts seconds (at most 5 minutes); at 10 attempts the
-- row is failed and the API reports it. Only a waiting row: after a lease ran out another
-- deliverer may have delivered it, and a late failure must not send it again. Answers the new
-- state ('waiting' or 'failed'), or null when the row was not waiting; the API reports 'failed'.
create function platform.event_failed(id uuid, error text)
returns text
language sql security definer set search_path = '' as $$
  update platform.outbox o
     set last_error = left(event_failed.error, 500),
         state = case when o.attempts >= 10 then 'failed' else 'waiting' end,
         next_try_at = case when o.attempts >= 10 then o.next_try_at
                            else now() + make_interval(secs => least(2 ^ o.attempts, 300)) end
   where o.id = event_failed.id and o.state = 'waiting'
  returning o.state
$$;

revoke execute on function platform.add_event(uuid, text, timestamptz, jsonb),
  platform.claim_events(integer), platform.event_delivered(uuid),
  platform.event_failed(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function platform.add_event(uuid, text, timestamptz, jsonb),
  platform.claim_events(integer), platform.event_delivered(uuid),
  platform.event_failed(uuid, text)
  to jovi_api;
