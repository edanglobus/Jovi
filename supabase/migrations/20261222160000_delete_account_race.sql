-- Delete my account race (B356): join_invite and create_business read the caller's
-- identity.users row `for share`, so they and delete_my_account (which takes it `for update`)
-- run one after the other. Spec: agent-os/specs/2026-12-22-1600-delete-account-race
-- Copies of 20261221030000 (join_invite) and 20261219183100 (create_business), changed only at
-- the B356 comments. Grants unchanged (jovi_api only).

create or replace function identity.join_invite(token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  invite identity.invites;
  person identity.users;
  saved identity.businesses;
  tech_role uuid;
  membership uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;

  -- Same lock as erase_member, disable_member and leave_business (all of the caller's
  -- memberships, by id), taken before the invite row as erase_member does.
  perform 1 from identity.memberships m where m.user_id = caller order by m.id for update;
  -- B356: the user row next, before the invite row, in delete_my_account's order (memberships,
  -- user, invites), so a delete either comes first (we see deleted_at) or waits for our membership.
  select * into person from identity.users u where u.id = caller for share;

  select * into invite from identity.invites i where i.token_hash = join_invite.token_hash
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from identity.businesses b where b.id = invite.business_id;
  if saved.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- No account (never signed up) or a removed person (comes back only by restore, B36).
  if person.id is null or person.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if invite.used_by is distinct from caller then
    if invite.used_at is not null or invite.deleted_at is not null or invite.expires_at <= now() then
      return jsonb_build_object('outcome', 'expired');
    end if;

    -- The invite's phone is a contact phone only (B132): it and the invite's name fill only
    -- what the person left empty; a person with one keeps theirs.
    if person.phone is null or person.name is null then
      update identity.users u
         set phone = coalesce(u.phone, invite.phone), name = coalesce(u.name, invite.name)
       where u.id = caller;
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
    -- One row that says who joined by which invite: ids and percent only, no phone or token.
    perform audit.record(invite.business_id, caller, 'identity.invites.join', 'identity.invites',
      invite.id, null,
      jsonb_build_object('used_by', caller, 'tech_percent', invite.tech_percent), null);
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

create or replace function identity.create_business(
  new_id uuid, new_name text, new_time_zone text, new_tech_percent smallint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved identity.businesses;
  person identity.users;
  verified_phone text;
  owner_role uuid;
  tech_role uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  -- Two taps with the same id wait here, so the second one answers existing, not a key error.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from identity.businesses b where b.id = new_id;
  if found then
    if saved.deleted_at is null and exists (
         select 1 from identity.memberships m
           join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
          where m.business_id = new_id and m.user_id = caller and r.key = 'owner'
            and m.deleted_at is null and r.deleted_at is null) then
      return jsonb_build_object('outcome', 'existing', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- At most 5 live businesses owned per person (see 20261214141000 for why the lock and read committed).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('create_business:caller:' || caller::text, 0));
  if (select count(*) from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
        join identity.businesses b on b.id = m.business_id
       where m.user_id = caller and r.key = 'owner'
         and m.deleted_at is null and r.deleted_at is null and b.deleted_at is null) >= 5 then
    return jsonb_build_object('outcome', 'business_limit_reached');
  end if;

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  -- B356: held until commit, so a delete of this person either comes first (we see deleted_at)
  -- or waits and then closes the business made here.
  select * into person from identity.users u where u.id = caller for share;
  if found and person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    -- The same person creating two businesses at once: the first insert wins, both go on.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
  end if;

  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (new_id, btrim(new_name), new_time_zone, new_tech_percent)
    returning * into saved;
  insert into identity.roles (business_id, key, name) values (new_id, 'owner', 'Owner')
    returning id into owner_role;
  insert into identity.roles (business_id, key, name) values (new_id, 'technician', 'Technician')
    returning id into tech_role;
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs and sees
  -- their own balance.
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k
      from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

revoke execute on function identity.join_invite(bytea),
  identity.create_business(uuid, text, text, smallint) from public, anon, authenticated, service_role;
grant execute on function identity.join_invite(bytea),
  identity.create_business(uuid, text, text, smallint) to jovi_api;
