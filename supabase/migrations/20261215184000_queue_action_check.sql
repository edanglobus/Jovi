-- B200: platform.enqueue checks the kind's action live with platform.can() before it writes a
-- row (standards/security/permissions.md). The 4-argument form is dropped so no path skips the
-- check. Spec: agent-os/specs/2026-12-15-1735-queue-hardening
drop function platform.enqueue(uuid, text, jsonb, timestamptz);

-- Adds one queue item in the caller's transaction, so it commits or rolls back with the change.
-- Only for a caller whose live role in the business holds `action`. Answers the id.
create function platform.enqueue(business uuid, action text, kind text, payload jsonb,
                                 run_at timestamptz default now())
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  if not platform.can(enqueue.business, enqueue.action) then
    raise exception 'the caller''s role does not hold the action for this queue item'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.queue (business_id, kind, payload, run_at)
  values (enqueue.business, enqueue.kind, enqueue.payload, coalesce(enqueue.run_at, now()))
  returning id into saved;
  return saved;
end
$$;

revoke execute on function platform.enqueue(uuid, text, text, jsonb, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function platform.enqueue(uuid, text, text, jsonb, timestamptz) to jovi_api;
