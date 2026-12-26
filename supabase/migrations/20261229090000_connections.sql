-- A business's, or one person's, own account at another app (Google Calendar, Quo, QuickBooks).
-- Spec: agent-os/specs/2026-12-26-2100-integration-base, ADR 0027

create schema connections;
grant usage on schema connections to jovi_api;
alter default privileges in schema connections revoke execute on functions from public;

create table connections.connections (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- Null: the whole business's account. Else this person's own.
  user_id uuid references identity.users (id) on delete restrict,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  status text not null default 'active' check (status in ('active', 'broken', 'disconnected')),
  -- The app's own id of the account.
  vendor_account_id text not null check (char_length(vendor_account_id) between 1 and 200),
  -- All businesses' messages of this app come to one address: the account can be live in one only.
  shared_address boolean not null,
  -- What the person knows it by, like an email or a phone number. Null once disconnected.
  account_label text check (char_length(account_label) between 1 and 200),
  settings jsonb not null default '{}' check (octet_length(settings::text) <= 16384),
  scopes text[] not null default '{}',
  -- AES-256-GCM, made and opened only in the API. Null once broken or disconnected.
  sealed_secret text check (char_length(sealed_secret) <= 16384),
  -- Goes up with each new secret, so a late write never replaces a newer one.
  secret_version integer not null default 1,
  expires_at timestamptz,
  renewing_until timestamptz,
  last_ok_at timestamptz,
  broken_reason text check (char_length(broken_reason) <= 60),
  connected_by uuid not null references identity.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'active') = (sealed_secret is not null))
);
-- One row per account for a business (or person), kept when it breaks, so it can be repaired.
create unique index connections_business_account on connections.connections
  (business_id, provider, vendor_account_id, user_id) nulls not distinct;
create unique index connections_shared_address on connections.connections (provider, vendor_account_id)
  where shared_address and status = 'active';
create index connections_user on connections.connections (user_id);
create index connections_connected_by on connections.connections (connected_by);
create trigger set_updated_at before update on connections.connections
  for each row execute function platform.set_updated_at();
create trigger audit after insert or delete on connections.connections
  for each row execute function audit.capture_change();
-- Not each renewal and use: they would fill the log with nothing a person did.
create trigger audit_change after update on connections.connections
  for each row when ((old.status, old.settings, old.connected_by) is distinct from
                     (new.status, new.settings, new.connected_by))
  execute function audit.capture_change();

-- One started sign in. Used once, by the person who started it.
create table connections.sign_ins (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  user_id uuid not null references identity.users (id) on delete restrict,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  state_hash bytea not null unique check (octet_length(state_hash) = 32),
  sealed_verifier text not null check (char_length(sealed_verifier) <= 1024),
  created_at timestamptz not null default now()
);
create index sign_ins_business on connections.sign_ins (business_id);
create index sign_ins_user on connections.sign_ins (user_id);
create index sign_ins_created on connections.sign_ins (created_at);
create trigger audit after insert or update or delete on connections.sign_ins
  for each row execute function audit.capture_change();

insert into audit.columns (table_name, column_name, personal) values
  ('connections.connections', 'id', false),
  ('connections.connections', 'business_id', false),
  ('connections.connections', 'user_id', false),
  ('connections.connections', 'provider', false),
  ('connections.connections', 'status', false),
  ('connections.connections', 'vendor_account_id', true),
  ('connections.connections', 'shared_address', false),
  ('connections.connections', 'account_label', true),
  ('connections.connections', 'settings', true),
  ('connections.connections', 'scopes', false),
  -- Not personal, but the log must never hold it.
  ('connections.connections', 'sealed_secret', true),
  ('connections.connections', 'secret_version', false),
  ('connections.connections', 'expires_at', false),
  ('connections.connections', 'renewing_until', false),
  ('connections.connections', 'last_ok_at', false),
  ('connections.connections', 'broken_reason', false),
  ('connections.connections', 'connected_by', false),
  ('connections.connections', 'created_at', false),
  ('connections.connections', 'updated_at', false),
  ('connections.sign_ins', 'id', false),
  ('connections.sign_ins', 'business_id', false),
  ('connections.sign_ins', 'user_id', false),
  ('connections.sign_ins', 'provider', false),
  ('connections.sign_ins', 'state_hash', true),
  ('connections.sign_ins', 'sealed_verifier', true),
  ('connections.sign_ins', 'created_at', false);

-- No policy and no grant: people get their connections only through the functions below.
alter table connections.connections enable row level security;
alter table connections.sign_ins enable row level security;
revoke all on connections.connections, connections.sign_ins
  from public, anon, authenticated, service_role, jovi_api;

-- May the caller change this kind of connection now: the business's own needs business.manage, a
-- personal one an active membership.
create function connections.may_change(business uuid, personal boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and case when may_change.personal
    then coalesce(may_change.business = any (platform.my_business_ids()), false)
    else platform.can(may_change.business, 'business.manage') end
$$;

-- What the caller may see of a connection. Never the secret.
create function connections.answer(c connections.connections) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'provider', c.provider, 'status', c.status,
    'accountLabel', c.account_label, 'settings', c.settings, 'connectedAt', c.created_at,
    'lastOkAt', c.last_ok_at)
$$;

-- The caller's own connections, and the business's with business.manage (`manages`). Null: not in the
-- business.
create function connections.list(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when connections.may_change(list.business, true) then jsonb_build_object(
    'manages', platform.can(list.business, 'business.manage'),
    'connections', (
      select coalesce(jsonb_agg(connections.answer(c) order by c.created_at, c.id), '[]')
        from connections.connections c
       where c.business_id = list.business and c.status <> 'disconnected'
         and (c.user_id = auth.uid()
              or (c.user_id is null and platform.can(list.business, 'business.manage'))))) end
$$;

-- Null when the caller may connect this app, else the outcome that says why not. `feature`: the
-- paid feature it needs, null when none.
create function connections.refusal(business uuid, personal boolean, feature text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not connections.may_change(refusal.business, refusal.personal) then 'not_found'
    when refusal.feature is not null and not (billing.features_on(refusal.business) ? refusal.feature)
      then 'feature_off' end
$$;

create function connections.start_sign_in(business uuid, provider text, personal boolean, feature text,
                                          state_hash bytea, sealed_verifier text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  refused text := connections.refusal(start_sign_in.business, start_sign_in.personal, start_sign_in.feature);
begin
  if refused is not null then
    return refused;
  end if;
  insert into connections.sign_ins (business_id, user_id, provider, state_hash, sealed_verifier)
  values (start_sign_in.business, auth.uid(), start_sign_in.provider, start_sign_in.state_hash,
          start_sign_in.sealed_verifier);
  return 'started';
end
$$;

-- Takes the sign in, so a second finish finds nothing. Another person's, or one over 10 minutes old, is
-- not there.
create function connections.take_sign_in(business uuid, provider text, personal boolean, feature text,
                                         state_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  refused text := connections.refusal(take_sign_in.business, take_sign_in.personal, take_sign_in.feature);
  verifier text;
begin
  if refused is not null then
    return jsonb_build_object('outcome', refused);
  end if;
  delete from connections.sign_ins s
   where s.state_hash = take_sign_in.state_hash and s.user_id = auth.uid()
     and s.business_id = take_sign_in.business and s.provider = take_sign_in.provider
     and s.created_at > now() - interval '10 minutes'
  returning s.sealed_verifier into verifier;
  if verifier is null then
    return jsonb_build_object('outcome', 'connect_expired');
  end if;
  return jsonb_build_object('outcome', 'taken', 'sealedVerifier', verifier);
end
$$;

-- Door of identity: holds the business and the person's membership until the commit, so someone who is
-- leaving, or a closing business, is over before the rights are read, or waits and sees the new row.
-- The business first, as identity.close_business does.
create function identity.hold_member(business uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from identity.businesses b where b.id = hold_member.business for share;
  perform 1 from identity.memberships m
   where m.business_id = hold_member.business and m.user_id = hold_member.person for share;
end
$$;
revoke execute on function identity.hold_member(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Saves a working account: a new row, or the same account's row repaired. `ConnectionReady` tells the
-- app's module to send what already exists.
create function connections.save(business uuid, provider text, personal boolean, feature text,
                                 account jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
-- `on conflict` takes no table name, so `provider` there must mean the column.
#variable_conflict use_column
declare
  refused text;
  saved connections.connections;
begin
  perform identity.hold_member(save.business, auth.uid());
  -- Its own statement, so it reads what was committed while we waited.
  refused := connections.refusal(save.business, save.personal, save.feature);
  if refused is not null then
    return jsonb_build_object('outcome', refused);
  end if;
  begin
    insert into connections.connections as c
      (business_id, user_id, provider, vendor_account_id, shared_address, account_label, scopes,
       sealed_secret, expires_at, last_ok_at, connected_by)
    values (save.business, case when save.personal then auth.uid() end, save.provider,
            save.account ->> 'vendorAccountId', (save.account ->> 'sharedAddress')::boolean,
            save.account ->> 'label',
            array(select jsonb_array_elements_text(save.account -> 'scopes')),
            save.account ->> 'sealedSecret', (save.account ->> 'expiresAt')::timestamptz, now(), auth.uid())
    on conflict (business_id, provider, vendor_account_id, user_id) do update
      set status = 'active', shared_address = excluded.shared_address,
          account_label = excluded.account_label, scopes = excluded.scopes,
          sealed_secret = excluded.sealed_secret, secret_version = c.secret_version + 1,
          expires_at = excluded.expires_at, renewing_until = null, last_ok_at = now(),
          broken_reason = null, connected_by = excluded.connected_by
      where c.status <> 'active'
    returning * into saved;
  exception when unique_violation then
    -- Live in another business, and its messages come to one shared address.
    return jsonb_build_object('outcome', 'already_connected');
  end;
  if saved.id is null then
    return jsonb_build_object('outcome', 'already_connected');
  end if;
  perform platform.add_event(saved.business_id, 'ConnectionReady', now(),
    jsonb_build_object('connectionId', saved.id, 'provider', saved.provider));
  return jsonb_build_object('outcome', 'saved', 'connection', connections.answer(saved));
end
$$;

-- The caller's row, locked. Null when it isn't theirs to change: the right is in the `where`, so a
-- refused caller locks nothing (B553).
create function connections.mine(business uuid, connection uuid) returns connections.connections
language plpgsql security definer set search_path = '' as $$
declare
  found_row connections.connections;
begin
  select * into found_row from connections.connections c
   where c.id = mine.connection and c.business_id = mine.business and c.status <> 'disconnected'
     and (c.user_id is null or c.user_id = auth.uid())
     and case when c.user_id is null
           then (select connections.may_change(mine.business, false))
           else (select connections.may_change(mine.business, true)) end
     for update;
  return found_row;
end
$$;

create function connections.provider_of(business uuid, connection uuid) returns text
language sql security definer set search_path = '' as $$
  select (connections.mine(provider_of.business, provider_of.connection)).provider
$$;

create function connections.save_settings(business uuid, connection uuid, settings jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved connections.connections := connections.mine(save_settings.business, save_settings.connection);
begin
  if saved.id is null then
    return null;
  end if;
  update connections.connections c set settings = save_settings.settings where c.id = saved.id
  returning * into saved;
  return connections.answer(saved);
end
$$;

-- Ends rows: no secret, name or account id stays (it can be an email). The row stays for the history;
-- connecting again makes a new one.
create function connections.clear(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update connections.connections c
     set status = 'disconnected', sealed_secret = null, account_label = null, settings = '{}',
         vendor_account_id = 'ended:' || c.id,
         secret_version = c.secret_version + 1, expires_at = null, renewing_until = null
   where c.id = any (clear.ids) and c.status <> 'disconnected'
$$;

-- Answers the secret it deleted, so the API can ask the app to end the access. Null: not theirs.
create function connections.disconnect(business uuid, connection uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ended connections.connections := connections.mine(disconnect.business, disconnect.connection);
begin
  if ended.id is null then
    return null;
  end if;
  perform connections.clear(array[ended.id]);
  return jsonb_build_object('provider', ended.provider, 'sealedSecret', ended.sealed_secret,
    'owner', connections.owner_of(ended));
end
$$;

-- What the seal is tied to: copied to another row, a secret does not open.
create function connections.owner_of(c connections.connections) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('businessId', c.business_id, 'userId', c.user_id, 'provider', c.provider,
                            'vendorAccountId', c.vendor_account_id)
$$;

-- Background work only: with a caller it is refused.
create function connections.need_no_caller() returns void
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only background work reads a connection''s secret'
      using errcode = 'insufficient_privilege';
  end if;
end
$$;

create function connections.open(connection uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c connections.connections;
begin
  perform connections.need_no_caller();
  select * into c from connections.connections o where o.id = open.connection;
  if c.id is null then
    return null;
  end if;
  return jsonb_build_object('id', c.id, 'status', c.status, 'owner', connections.owner_of(c),
    'settings', c.settings, 'sealedSecret', c.sealed_secret, 'secretVersion', c.secret_version,
    'expiresAt', c.expires_at);
end
$$;

-- One renewal at a time: true for the one who may renew now. The hold ends by itself after a crash.
create function connections.claim_renewal(connection uuid, version integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.need_no_caller();
  update connections.connections c set renewing_until = now() + interval '30 seconds'
   where c.id = claim_renewal.connection and c.secret_version = claim_renewal.version
     and c.status = 'active' and (c.renewing_until is null or c.renewing_until < now());
  return found;
end
$$;

create function connections.save_renewal(connection uuid, version integer, sealed_secret text,
                                         expires_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.need_no_caller();
  update connections.connections c
     set sealed_secret = save_renewal.sealed_secret, expires_at = save_renewal.expires_at,
         secret_version = c.secret_version + 1, renewing_until = null, last_ok_at = now()
   where c.id = save_renewal.connection and c.secret_version = save_renewal.version
     and c.status = 'active';
  return found;
end
$$;

-- The same secret sealed with a newer key. Not a new version, and never during a renewal, so whoever
-- renews or uses it now is not disturbed.
create function connections.reseal(connection uuid, old_sealed text, new_sealed text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.need_no_caller();
  update connections.connections c set sealed_secret = reseal.new_sealed
   where c.id = reseal.connection and c.sealed_secret = reseal.old_sealed
     and (c.renewing_until is null or c.renewing_until < now());
end
$$;

create function connections.stop_renewal(connection uuid, version integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.need_no_caller();
  update connections.connections c set renewing_until = null
   where c.id = stop_renewal.connection and c.secret_version = stop_renewal.version;
end
$$;

-- The app says the access is gone. Once per secret: a late answer about an older one changes nothing.
create function connections.mark_broken(connection uuid, version integer, reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  broken connections.connections;
begin
  perform connections.need_no_caller();
  update connections.connections c
     set status = 'broken', broken_reason = mark_broken.reason, sealed_secret = null,
         expires_at = null, renewing_until = null
   where c.id = mark_broken.connection and c.secret_version = mark_broken.version
     and c.status = 'active'
  returning * into broken;
  if broken.id is null then
    return false;
  end if;
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (broken.business_id, 'ConnectionBroken',
          jsonb_build_object('connectionId', broken.id, 'provider', broken.provider), now());
  return true;
end
$$;

-- For the settings screen. At most one write an hour.
create function connections.mark_ok(connection uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.need_no_caller();
  update connections.connections c set last_ok_at = now()
   where c.id = mark_ok.connection and c.status = 'active'
     and (c.last_ok_at is null or c.last_ok_at < now() - interval '1 hour');
end
$$;

-- Doors of identity: whoever leaves, is turned off or closes the business takes the secrets along.
create function connections.forget_person(business uuid, person uuid) returns void
language sql security definer set search_path = '' as $$
  select connections.clear(array(select c.id from connections.connections c
    where c.business_id = forget_person.business and c.user_id = forget_person.person
      and c.status <> 'disconnected'));
  delete from connections.sign_ins s
   where s.business_id = forget_person.business and s.user_id = forget_person.person;
$$;

create function connections.forget_business(business uuid) returns void
language sql security definer set search_path = '' as $$
  select connections.clear(array(select c.id from connections.connections c
    where c.business_id = forget_business.business and c.status <> 'disconnected'));
  delete from connections.sign_ins s where s.business_id = forget_business.business;
$$;

-- Triggers, not calls in each function: leaving, turning off, erasing and deleting an account all end here.
create function identity.forget_member_connections() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.forget_person(new.business_id, new.user_id);
  return null;
end
$$;
create trigger forget_member_connections after update of active, deleted_at on identity.memberships
  for each row when ((old.active and not new.active) or (old.deleted_at is null and new.deleted_at is not null))
  execute function identity.forget_member_connections();

create function identity.forget_business_connections() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform connections.forget_business(new.id);
  return null;
end
$$;
create trigger forget_business_connections after update of deleted_at on identity.businesses
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function identity.forget_business_connections();

create function connections.delete_old_sign_ins() returns void
language sql security definer set search_path = '' as $$
  delete from connections.sign_ins s where s.created_at < now() - interval '1 day'
$$;
select cron.schedule('delete-old-sign-ins', '41 4 * * *', 'select connections.delete_old_sign_ins()');

revoke execute on all functions in schema connections
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function identity.forget_member_connections(), identity.forget_business_connections()
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  connections.list(uuid), connections.refusal(uuid, boolean, text), connections.start_sign_in(uuid, text, boolean, text, bytea, text),
  connections.take_sign_in(uuid, text, boolean, text, bytea),
  connections.save(uuid, text, boolean, text, jsonb), connections.provider_of(uuid, uuid),
  connections.save_settings(uuid, uuid, jsonb), connections.disconnect(uuid, uuid),
  connections.open(uuid), connections.claim_renewal(uuid, integer),
  connections.save_renewal(uuid, integer, text, timestamptz), connections.stop_renewal(uuid, integer),
  connections.reseal(uuid, text, text),
  connections.mark_broken(uuid, integer, text), connections.mark_ok(uuid)
  to jovi_api;
