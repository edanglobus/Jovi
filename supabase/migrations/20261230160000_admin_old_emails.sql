-- The email about an admin change names its maker by id, with the address they had before, and that old
-- address is told too: a thief who changes an admin's login email first must not go unseen.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b853.md

set local lock_timeout = '5s';

-- The first address an admin's login had before it changed, for 30 days. Personal data with an end, so
-- no audit trigger and no soft delete. RLS on with no policy, no grant.
create table platform.admin_old_emails (
  user_id uuid primary key references platform.admins (user_id) on delete cascade,
  email text not null,
  changed_at timestamptz not null default now()
);
alter table platform.admin_old_emails enable row level security;
revoke all on platform.admin_old_emails from public, anon, authenticated, service_role, jovi_api;

-- The 30 days of every reader; delete_admin_old_emails has them too. No row: none is kept, or it is too old.
create function platform.admin_old_email(person uuid) returns table (email text, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.email, o.changed_at from platform.admin_old_emails o
   where o.user_id = admin_old_email.person and o.changed_at > now() - interval '30 days'
$$;

-- The first address stays: else a second change by a thief would put their own there. The update holds
-- the login's row, so two changes go one after the other.
create function platform.keep_admin_old_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept text := (select o.email from platform.admin_old_email(new.user_id) o);
begin
  if kept = new.email then
    delete from platform.admin_old_emails o where o.user_id = new.user_id;
  elsif kept is null then
    -- The lock: an admin row deleted at the same time must not fail the email change.
    insert into platform.admin_old_emails as o (user_id, email)
    select a.user_id, old.email from platform.admins a where a.user_id = new.user_id for key share
    on conflict (user_id) do update set email = excluded.email, changed_at = excluded.changed_at;
  end if;
  return null;
end
$$;
create trigger keep_admin_old_email after update on identity.user_logins
  for each row when (old.email is distinct from new.email)
  execute function platform.keep_admin_old_email();

-- Erasing a person deletes this row and leaves the admin row, so the cascade is not enough.
create function platform.drop_admin_old_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from platform.admin_old_emails o where o.user_id = old.user_id;
  return null;
end
$$;
create trigger drop_admin_old_email after delete on identity.user_logins
  for each row execute function platform.drop_admin_old_email();

-- Not security definer: the cron job runs it as the owner. Safe to repeat. It compares the row's own
-- column, not through admin_old_email: after a wait for an email change only that is checked again.
create function platform.delete_admin_old_emails() returns integer
language plpgsql set search_path = '' as $$
declare
  deleted integer;
begin
  delete from platform.admin_old_emails o
   where o.changed_at <= now() - interval '30 days';
  get diagnostics deleted = row_count;
  return deleted;
end
$$;

-- As before (B848), plus one event for the maker's old address, so a retry of one email never sends the
-- other. Ids only.
create or replace function billing.tell_admins(change uuid, business uuid, at timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  carrier uuid := coalesce(tell_admins.business, identity.oldest_business());
begin
  insert into platform.outbox (business_id, name, payload, occurred_at)
  select carrier, 'AdminChangeSaved',
         jsonb_build_object('changeId', tell_admins.change, 'adminId', a.id), tell_admins.at
    from platform.admin_ids() a (id)
   where carrier is not null
  union all
  select carrier, 'AdminChangeSaved',
         jsonb_build_object('changeId', c.id, 'adminId', c.changed_by, 'toOld', true), tell_admins.at
    from billing.admin_changes c
   where c.id = tell_admins.change and carrier is not null
     and exists (select 1 from platform.admin_old_email(c.changed_by));
end
$$;

-- As before (B681), plus who made the change by id, and the address they had until when (null: none).
create or replace function billing.admin_change_email(change uuid, admin uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the system reads an admin email' using errcode = 'insufficient_privilege';
  end if;
  return (
    select jsonb_build_object(
             'email', identity.admin_login_email(admin_change_email.admin),
             'by', identity.admin_login_email(c.changed_by), 'by_id', c.changed_by,
             'by_old_email', o.email, 'by_old_until', o.changed_at, 'at', c.changed_at,
             'business', identity.business_name(c.business_id),
             'what', c.what, 'before', c.before, 'after', c.after)
      from billing.admin_changes c
      left join lateral platform.admin_old_email(c.changed_by) o on true
     where c.id = admin_change_email.change
       and admin_change_email.admin in (select a.id from platform.admin_ids() a (id)));
end
$$;

revoke execute on function
  platform.admin_old_email(uuid), platform.keep_admin_old_email(), platform.drop_admin_old_email(),
  platform.delete_admin_old_emails()
  from public, anon, authenticated, service_role, jovi_api;

-- Daily at 04:37 UTC, away from the other nightly jobs. cron.schedule replaces a job of the same name.
select cron.schedule('delete-admin-old-emails', '37 4 * * *', 'select platform.delete_admin_old_emails()');
