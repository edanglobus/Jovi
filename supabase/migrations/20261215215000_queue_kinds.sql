-- B224: a queue kind's action lives in SQL, one row per kind, and platform.enqueue reads it, so a
-- caller can no longer pair a weak action with a strong kind. Spec:
-- agent-os/specs/2026-12-15-2110-queue-kinds-table

-- A global catalog (no business_id, like identity.permissions). The module that adds a kind adds
-- its row in its own migration. RLS on, no policy, no grant: only definer functions read it.
-- No audit trigger: rows change only through migrations.
create table platform.queue_kinds (
  -- Same name rule as platform.queue.kind.
  kind text primary key check (kind ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$'),
  action text not null references identity.permissions (key) on delete restrict
);
create index on platform.queue_kinds (action);
alter table platform.queue_kinds enable row level security;

-- The caller no longer names the action: no path is left where it can pass the wrong one.
drop function platform.enqueue(uuid, text, text, jsonb, timestamptz);

-- Adds one queue item in the caller's transaction, so it commits or rolls back with the change.
-- Only for a caller whose live role in the business holds the kind's action. A kind with no row
-- is refused like a missing right (fail closed, says nothing about which kinds exist).
create function platform.enqueue(business uuid, kind text, payload jsonb,
                                 run_at timestamptz default now())
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  needed text;
  saved uuid;
begin
  select k.action into needed from platform.queue_kinds k where k.kind = enqueue.kind;
  if needed is null or not platform.can(enqueue.business, needed) then
    raise exception 'the caller''s role does not hold the action for this queue item'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.queue (business_id, kind, payload, run_at)
  values (enqueue.business, enqueue.kind, enqueue.payload, coalesce(enqueue.run_at, now()))
  returning id into saved;
  return saved;
end
$$;

revoke execute on function platform.enqueue(uuid, text, jsonb, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function platform.enqueue(uuid, text, jsonb, timestamptz) to jovi_api;
