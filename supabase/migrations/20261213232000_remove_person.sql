-- Removing a person ends their sessions; changes to people are audited in each of their
-- businesses (B46). Spec: agent-os/specs/2026-12-13-2320-remove-person-sessions
-- identity.users has no business_id, so audit.capture_change can't log it: this trigger writes
-- one audit row per business the person belongs to (ADR 0011 masks the personal values).
-- It replaces the note in 20261212231500_audit_log.sql that the API logs identity.users changes:
-- the API must not record them again.

create function identity.audit_user_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  -- updated_at moves on every save; it alone is not a change worth a row.
  old_row jsonb := to_jsonb(old) - 'updated_at';
  new_row jsonb := to_jsonb(new) - 'updated_at';
  columns text[];
  business uuid;
begin
  select coalesce(array_agg(n.key order by n.key), '{}') into columns
    from jsonb_each(new_row) n
   where n.value is distinct from old_row -> n.key;
  if columns = '{}' then
    return null;
  end if;

  -- Every business that has the person on its team, active or disabled: their history is there.
  -- A removed membership gets nothing, so a remove-person flow sets users.deleted_at first.
  -- The actor is whoever is signed in; null when Supabase's own verify step changes the phone.
  for business in
    select distinct m.business_id from identity.memberships m
     where m.user_id = new.id and m.deleted_at is null
  loop
    perform audit.record(
      business, platform.current_user_id(), 'identity.users.update', 'identity.users', new.id,
      (select jsonb_object_agg(o.key, o.value) from jsonb_each(old_row) o where o.key = any(columns)),
      (select jsonb_object_agg(n.key, n.value) from jsonb_each(new_row) n where n.key = any(columns)),
      null);
  end loop;
  return null;
end
$$;

-- All of the person's sessions: Supabase sessions belong to no business. Refresh tokens of a
-- session go with it (cascade); older ones without a session go by user. Only the change to
-- removed does this, so a later edit of the removed row can't sign out a new login.
create function identity.end_removed_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions s where s.user_id = new.id;
  delete from auth.refresh_tokens t where t.user_id = new.id::text;
  return null;
end
$$;

revoke execute on function identity.audit_user_change() from public, anon, authenticated;
revoke execute on function identity.end_removed_sessions() from public, anon, authenticated;

create trigger audit after update on identity.users
  for each row execute function identity.audit_user_change();

create trigger end_removed_sessions after update of deleted_at on identity.users
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function identity.end_removed_sessions();
