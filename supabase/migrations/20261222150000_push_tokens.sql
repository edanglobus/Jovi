-- A person's push tokens (B73): the Expo tokens of their phones, for all their businesses.
-- Spec: agent-os/specs/2026-12-22-1500-real-push

-- No business_id on purpose: a phone is the person's, not a business's (like audit.login_events).
-- No soft delete and no audit: nothing to restore, the phone sends its token again on start.
create table messaging.push_tokens (
  id uuid primary key default platform.uuid_v7(),
  user_id uuid not null references identity.users (id) on delete restrict,
  -- Never logged. The contract checks the shape; the length check guards a direct call.
  token text not null unique check (length(token) between 1 and 250),
  created_at timestamptz not null default now(),
  -- The last time the phone sent it: the oldest goes past 10.
  updated_at timestamptz not null default now()
);
-- Serves the foreign key, tokens_of and the cap of 10.
create index push_tokens_user_updated on messaging.push_tokens (user_id, updated_at desc);

-- Only the definer functions below touch it.
alter table messaging.push_tokens enable row level security;
revoke all on messaging.push_tokens from public, anon, authenticated, service_role;

-- Saves the caller's token, or moves it to the caller (same phone, new log in), then keeps the
-- caller's 10 newest. A deleted account is refused: its tokens are gone and stay gone.
create function messaging.register_push_token(token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from identity.users u where u.id = caller and u.deleted_at is null) then
    raise exception 'account deleted' using errcode = 'insufficient_privilege';
  end if;
  insert into messaging.push_tokens (user_id, token)
  values (caller, register_push_token.token)
  on conflict on constraint push_tokens_token_key do update set user_id = excluded.user_id, updated_at = now();

  delete from messaging.push_tokens p
   where p.user_id = caller
     and p.id not in (select k.id from messaging.push_tokens k
                       where k.user_id = caller
                       order by k.updated_at desc, k.id desc
                       limit 10);
end
$$;

-- Deletes only the caller's row; another person's token or a gone one changes nothing.
create function messaging.remove_push_token(token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  delete from messaging.push_tokens p
   where p.token = remove_push_token.token and p.user_id = caller;
end
$$;

-- No caller: the API sends pushes as the system (db.asSystem); a caller's claims are refused.
-- None for a deleted account. Plan checked in supabase/tests/hot_query_plans.sql.
create function messaging.push_tokens_of(person uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(array_agg(p.token order by p.updated_at desc, p.id desc), '{}')
      from messaging.push_tokens p
      join identity.users u on u.id = p.user_id and u.deleted_at is null
     where p.user_id = push_tokens_of.person);
end
$$;

-- No caller (asSystem only): Expo said these phones are gone (DeviceNotRegistered).
create function messaging.forget_push_tokens(tokens text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  delete from messaging.push_tokens p where p.token = any (forget_push_tokens.tokens);
end
$$;

revoke execute on function messaging.register_push_token(text),
  messaging.remove_push_token(text), messaging.push_tokens_of(uuid),
  messaging.forget_push_tokens(text[]) from public, anon, authenticated;
grant execute on function messaging.register_push_token(text),
  messaging.remove_push_token(text), messaging.push_tokens_of(uuid),
  messaging.forget_push_tokens(text[]) to jovi_api;

-- Account deleted (B323): their phones stop getting pushes. No identity function changes.
create function messaging.forget_tokens_of_deleted_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from messaging.push_tokens p where p.user_id = new.id;
  return null;
end
$$;
revoke execute on function messaging.forget_tokens_of_deleted_user() from public, anon, authenticated;

create trigger forget_push_tokens after update of deleted_at on identity.users
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function messaging.forget_tokens_of_deleted_user();
