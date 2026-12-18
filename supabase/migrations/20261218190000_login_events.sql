-- Login log, not tied to a business (B229, Edan on issue #130): one row per session the API
-- mints. ADR 0015: user id and method only, no values (no phone, code, address or token).
-- Spec: agent-os/specs/2026-12-18-1645-login-events-log

-- No foreign key on purpose: the log outlives the person, like audit.log.
create table audit.login_events (
  id uuid primary key default gen_random_uuid(),
  -- The auth user the session was minted for.
  user_id uuid not null,
  -- How they proved who they are: `sms_code` today, password login adds its own word.
  method text not null check (method ~ '^[a-z][a-z_]*$'),
  occurred_at timestamptz not null default now()
);
create index login_events_user_time on audit.login_events (user_id, occurred_at desc);

-- No one reads it yet (Activity screen or support tool later); jovi_api writes only through
-- audit.record_login.
alter table audit.login_events enable row level security;
revoke all on audit.login_events from public, anon, authenticated, service_role;

-- Append-only for every role, the owner too.
create function audit.refuse_login_event_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit.login_events is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on audit.login_events
  for each row execute function audit.refuse_login_event_change();
create trigger refuse_truncate before truncate on audit.login_events
  for each statement execute function audit.refuse_login_event_change();

-- No caller check: there is none before the session exists. The API calls it only after its own
-- right-code check and a minted session. The database clock sets the time.
create function audit.record_login(user_id uuid, method text) returns void
language sql security definer set search_path = '' as $$
  insert into audit.login_events (user_id, method)
  values (record_login.user_id, record_login.method)
$$;

revoke execute on function audit.record_login(uuid, text) from public, anon, authenticated;
grant execute on function audit.record_login(uuid, text) to jovi_api;
