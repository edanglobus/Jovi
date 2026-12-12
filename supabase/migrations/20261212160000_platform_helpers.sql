-- Helpers every module's RLS policies and tables use. Spec: agent-os/specs/2026-12-12-1540-db-baseline
create schema platform;
grant usage on schema platform to authenticated, service_role;

-- The signed-in user, from the token's sub claim.
create function platform.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select auth.uid()
$$;

-- The business the token was issued for. Null when the claim is missing, so policies deny.
create function platform.current_business_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'business_id', '')::uuid
$$;

-- True when the token's permissions claim lists the key. Code checks actions, not roles (8.6).
create function platform.has_permission(permission_key text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'permissions' ? permission_key, false)
$$;

create function platform.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;

revoke execute on all functions in schema platform from public;
grant execute on function platform.current_user_id(), platform.current_business_id(),
  platform.has_permission(text) to authenticated, service_role;
