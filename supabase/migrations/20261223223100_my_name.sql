-- B483: the caller's own name, for the login read (Today's greeting, the sidebar). No table change.
-- Spec: agent-os/specs/2026-12-23-0042-login-person-name

-- Only the caller's own row (auth.uid()); takes no user id, so nobody can ask for another person.
-- A definer: jovi_api has no table grant (ADR 0014).
create function identity.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select u.name from identity.users u where u.id = auth.uid() and u.deleted_at is null
$$;

revoke execute on function identity.my_name() from public, anon, authenticated, service_role;
grant execute on function identity.my_name() to jovi_api;
