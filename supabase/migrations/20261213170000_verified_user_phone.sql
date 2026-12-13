-- The phone on identity.users is the phone the person proved by SMS (B36).
-- Spec: agent-os/specs/2026-12-13-1700-verified-user-phone
-- Invites find people by phone (B08), so no row may claim a number its person never verified,
-- and removing a person frees the number in Supabase Auth too.

-- Supabase keeps auth phones without the plus ("15551234567"); an empty string is no phone.
create function identity.e164_of_auth_phone(phone text) returns text
language sql immutable set search_path = '' as $$
  select '+' || ltrim(nullif(phone, ''), '+')
$$;
revoke execute on function identity.e164_of_auth_phone(text) from public, anon, authenticated;

-- After, not before: the unique index (B33) answers first, so a taken number stays a 23505.
-- Runs on insert, phone change and restore; other updates of a live row skip it.
create function identity.check_user_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is null
     and (tg_op = 'INSERT' or new.phone is distinct from old.phone or new.id is distinct from old.id
          or old.deleted_at is not null)
     and not exists (
       select 1 from auth.users a
        where a.id = new.id
          and a.phone_confirmed_at is not null
          and identity.e164_of_auth_phone(a.phone) = new.phone)
  then
    raise exception 'phone must be the verified login phone' using errcode = 'check_violation';
  end if;
  return null;
end
$$;

-- A removed person frees the number in Supabase Auth, which keeps auth phones unique too, and
-- their phone login (its identity row keeps the number). Restoring them needs a new SMS check.
create function identity.clear_auth_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users set phone = null, phone_confirmed_at = null where id = new.id;
  delete from auth.identities where user_id = new.id and provider = 'phone';
  return null;
end
$$;

-- A newly verified login phone becomes the person's phone. Removed rows keep theirs (history).
-- An error here fails Supabase's own verify on purpose: never let the two phones drift apart.
create function identity.follow_auth_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update identity.users u
     set phone = identity.e164_of_auth_phone(new.phone)
   where u.id = new.id
     and u.deleted_at is null
     and u.phone is distinct from identity.e164_of_auth_phone(new.phone);
  return null;
end
$$;

revoke execute on function identity.check_user_phone() from public, anon, authenticated;
revoke execute on function identity.clear_auth_phone() from public, anon, authenticated;
revoke execute on function identity.follow_auth_phone() from public, anon, authenticated;

create trigger check_user_phone after insert or update on identity.users
  for each row execute function identity.check_user_phone();

create trigger clear_auth_phone after update of deleted_at on identity.users
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function identity.clear_auth_phone();

-- On hosted Supabase this trigger sits on Auth's own table; it only reads the new row.
create trigger follow_auth_phone after insert or update of phone, phone_confirmed_at on auth.users
  for each row when (new.phone_confirmed_at is not null and nullif(new.phone, '') is not null)
  execute function identity.follow_auth_phone();
