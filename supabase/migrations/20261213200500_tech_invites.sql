-- Tech invites (F18, 8.6, B08): an owner invites a tech by phone; the tech joins only with that
-- invite, tied to their verified phone, within 7 days. Spec: agent-os/specs/2026-12-13-2005-tech-invites

create table identity.invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  tech_percent smallint not null check (tech_percent between 0 and 100),
  -- SHA-256 of the link token. The token itself is never stored, so a read can't join anyone.
  token_hash bytea not null unique check (length(token_hash) = 32),
  expires_at timestamptz not null,
  invited_by uuid not null references identity.users (id),
  used_by uuid references identity.users (id),
  used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Set when a newer invite for the same phone replaces this one.
  deleted_at timestamptz,
  check ((used_by is null) = (used_at is null))
);
-- One open invite per phone per business: a new one replaces the old (create_invite).
create unique index invites_open_phone on identity.invites (business_id, phone)
  where deleted_at is null and used_at is null;

create trigger set_updated_at before update on identity.invites
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on identity.invites
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('identity.invites', 'id', false),
  ('identity.invites', 'business_id', false),
  ('identity.invites', 'phone', true),
  ('identity.invites', 'name', true),
  ('identity.invites', 'tech_percent', false),
  ('identity.invites', 'token_hash', true),
  ('identity.invites', 'expires_at', false),
  ('identity.invites', 'invited_by', false),
  ('identity.invites', 'used_by', false),
  ('identity.invites', 'used_at', false),
  ('identity.invites', 'created_at', false),
  ('identity.invites', 'updated_at', false),
  ('identity.invites', 'deleted_at', false);

-- RLS on with no policy and no grant: only the API reads invites, through the functions below.
alter table identity.invites enable row level security;
revoke all on identity.invites from authenticated, anon;
grant select, insert, update, delete on identity.invites to service_role;

-- Invites a phone into a business as a technician, for 7 days. Needs team.manage there. An open
-- invite for the same phone stops working. Answers {outcome, invite}: created | already_member.
create function identity.create_invite(
  business uuid, invited_phone text, invited_name text, percent smallint, token_hash bytea
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.invites;
begin
  if not platform.can(create_invite.business, 'team.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the team can invite'
      using errcode = 'insufficient_privilege';
  end if;
  -- Two invites for one phone at once wait here, so the open-invite index never answers 23505.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(create_invite.business::text || create_invite.invited_phone, 0));

  if exists (
       select 1 from identity.memberships m join identity.users u on u.id = m.user_id
        where m.business_id = create_invite.business and u.phone = create_invite.invited_phone
          and m.active and m.deleted_at is null and u.deleted_at is null) then
    return jsonb_build_object('outcome', 'already_member');
  end if;

  update identity.invites i set deleted_at = now()
   where i.business_id = create_invite.business and i.phone = create_invite.invited_phone
     and i.deleted_at is null and i.used_at is null;

  insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at,
                                invited_by)
  select create_invite.business, create_invite.invited_phone, btrim(create_invite.invited_name),
         coalesce(create_invite.percent, b.default_tech_percent), create_invite.token_hash,
         -- 7 days: INVITE_DAYS in packages/shared/src/contract/identity.ts.
         now() + interval '7 days', auth.uid()
    from identity.businesses b where b.id = create_invite.business and b.deleted_at is null
  returning * into saved;
  if saved.id is null then
    raise exception 'no such business' using errcode = 'insufficient_privilege';
  end if;

  return jsonb_build_object('outcome', 'created', 'invite', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'phone', saved.phone, 'name', saved.name,
    'tech_percent', saved.tech_percent, 'expires_at', saved.expires_at));
end
$$;

-- The caller joins with an invite made for their verified phone. Answers {outcome, business}:
-- joined | expired (older than 7 days or replaced) | not_found (no such token, another phone,
-- so also an invite someone else used, or no verified phone). Only joined names the business. The person who used
-- it gets joined again, so a device retry is safe.
create function identity.join_invite(token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  invite identity.invites;
  verified_phone text;
  person identity.users;
  saved identity.businesses;
  tech_role uuid;
  membership uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;

  select * into invite from identity.invites i where i.token_hash = join_invite.token_hash
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select identity.e164_of_auth_phone(a.phone) into verified_phone
    from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
  select * into saved from identity.businesses b where b.id = invite.business_id;
  if verified_phone is distinct from invite.phone or saved.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if invite.used_by is distinct from caller then
    if invite.used_at is not null or invite.deleted_at is not null or invite.expires_at <= now() then
      return jsonb_build_object('outcome', 'expired');
    end if;

    select * into person from identity.users u where u.id = caller;
    if found and person.deleted_at is not null then
      -- A removed person comes back only by restore (B36).
      return jsonb_build_object('outcome', 'not_found');
    end if;
    if not found then
      insert into identity.users (id, phone, name) values (caller, verified_phone, invite.name)
        on conflict (id) do nothing;
    end if;

    select r.id into tech_role from identity.roles r
     where r.business_id = invite.business_id and r.key = 'technician' and r.deleted_at is null;
    if tech_role is null then
      raise exception 'business % has no technician role', invite.business_id;
    end if;

    select m.id into membership from identity.memberships m
     where m.business_id = invite.business_id and m.user_id = caller and m.deleted_at is null;
    if membership is null then
      insert into identity.memberships (business_id, user_id, role_id, tech_percent)
        values (invite.business_id, caller, tech_role, invite.tech_percent);
    else
      -- A disabled member invited again comes back as what the invite says: a technician with
      -- its percent, never with an old higher role.
      update identity.memberships m
         set active = true, role_id = tech_role, tech_percent = invite.tech_percent
       where m.id = membership and not m.active;
    end if;

    update identity.invites i set used_by = caller, used_at = now() where i.id = invite.id;
  elsif not exists (
          select 1 from identity.memberships m
           where m.business_id = invite.business_id and m.user_id = caller and m.active
             and m.deleted_at is null) then
    -- A retry answers the business only while the person is still in it.
    return jsonb_build_object('outcome', 'not_found');
  end if;

  return jsonb_build_object('outcome', 'joined', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

revoke execute on function identity.create_invite(uuid, text, text, smallint, bytea),
  identity.join_invite(bytea) from public, anon, authenticated;
grant execute on function identity.create_invite(uuid, text, text, smallint, bytea),
  identity.join_invite(bytea) to jovi_api;
