-- Append-only audit log: who, what, when, before and after (product-spec 8.4, 8.6, 10).
-- Spec: agent-os/specs/2026-12-12-2315-audit-log
create schema audit;

-- No foreign keys on purpose: the log outlives the rows it describes, and logging must never
-- block a business write.
create table audit.log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  -- Null when no one is signed in, e.g. a scheduled job.
  actor_user_id uuid,
  -- Lower case dotted words: `identity.memberships.update`, `export.run`.
  action text not null check (action ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  table_name text not null,
  row_id uuid not null,
  before jsonb,
  after jsonb,
  device text,
  occurred_at timestamptz not null default now()
);
create index log_business_time on audit.log (business_id, occurred_at desc);
create index log_business_row on audit.log (business_id, row_id);

-- No one reads it yet; who sees the Activity screen is decided with that screen.
alter table audit.log enable row level security;
revoke all on audit.log from public, anon, authenticated, service_role;

-- Append-only even for the table owner and for a grant given by mistake.
create function audit.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit.log is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on audit.log
  for each row execute function audit.refuse_change();
create trigger refuse_truncate before truncate on audit.log
  for each statement execute function audit.refuse_change();

-- Writes one row per change on a business table. Attach it to every business table:
--   create trigger audit after insert or update or delete on <schema>.<table>
--     for each row execute function audit.capture_change();
create function audit.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit.log (business_id, actor_user_id, action, table_name, row_id, before, after)
  values (
    -- A business row is its own business. Any other table must have business_id, or this fails.
    case when (tg_table_schema, tg_table_name) = ('identity', 'businesses')
      then (changed ->> 'id')::uuid else (changed ->> 'business_id')::uuid end,
    platform.current_user_id(),
    format('%s.%s.%s', tg_table_schema, tg_table_name, lower(tg_op)),
    format('%s.%s', tg_table_schema, tg_table_name),
    (changed ->> 'id')::uuid,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end
$$;

-- For actions that change no row (export, import, new device login). Only the API's role calls
-- it, and it names the actor because its DB session may carry no token.
create function audit.record(
  business_id uuid,
  actor_user_id uuid,
  action text,
  table_name text,
  row_id uuid,
  before jsonb,
  after jsonb,
  device text
) returns uuid
language sql security definer set search_path = '' as $$
  insert into audit.log (business_id, actor_user_id, action, table_name, row_id, before, after, device)
  values (business_id, actor_user_id, action, table_name, row_id, before, after, device)
  returning id
$$;

revoke execute on all functions in schema audit from public;
alter default privileges in schema audit revoke execute on functions from public;
grant usage on schema audit to service_role;
revoke execute on function audit.record(uuid, uuid, text, text, uuid, jsonb, jsonb, text) from anon, authenticated;
grant execute on function audit.record(uuid, uuid, text, text, uuid, jsonb, jsonb, text) to service_role;

create trigger audit after insert or update or delete on identity.businesses
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.memberships
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.roles
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.role_permissions
  for each row execute function audit.capture_change();
