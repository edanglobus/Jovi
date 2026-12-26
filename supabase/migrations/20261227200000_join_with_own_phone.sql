-- An invite may go to another phone than the one the tech works with. So the invite's phone never
-- becomes the tech's: they give or confirm their own when they join.
-- Spec: agent-os/specs/2026-12-26-1615-phone-any-country
-- Expand only: the one-argument join_invite stays for the version already running.

-- Copy of 20261226120000 (join_invite), changed at the lock on the user and at "the invite's phone".
create function identity.join_invite(token_hash bytea, own_phone text) returns jsonb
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
  -- Not `for share`: the row may change below, and two joins at once would wait on each other.
  select * into person from identity.users u where u.id = caller for no key update;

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

    -- Already on the team, like an owner who tries the link: nothing to add, so it is not used.
    if exists (select 1 from identity.memberships m
                where m.business_id = invite.business_id and m.user_id = caller and m.active
                  and m.deleted_at is null) then
      return jsonb_build_object('outcome', 'joined', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
    end if;

    -- The invite's phone is only where the link went: it may be another person's or a private one.
    -- The person's own is what they gave now; none given keeps what they have.
    if own_phone is distinct from person.phone and own_phone is not null then
      -- Ending a membership closes the invites to the person's phone, and the old one is lost here.
      update identity.invites i set deleted_at = now()
       where i.phone = person.phone and i.id <> invite.id
         and i.deleted_at is null and i.used_at is null
         and (i.business_id = invite.business_id
              or i.business_id in (select m.business_id from identity.memberships m
                                    where m.user_id = caller and m.active and m.deleted_at is null));
    end if;
    if own_phone is not null or person.name is null then
      update identity.users u
         set phone = coalesce(own_phone, u.phone), name = coalesce(u.name, invite.name)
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

-- For the version already running: no phone is given.
create or replace function identity.join_invite(token_hash bytea) returns jsonb
language sql security definer set search_path = '' as $$
  select identity.join_invite(join_invite.token_hash, null)
$$;

-- The caller's own phone, to confirm when they join. Reads auth.uid() only.
create function identity.my_phone() returns text
language sql stable security definer set search_path = '' as $$
  select u.phone from identity.users u where u.id = auth.uid() and u.deleted_at is null
$$;

revoke execute on function identity.join_invite(bytea, text), identity.my_phone()
  from public, anon, authenticated, service_role;
grant execute on function identity.join_invite(bytea, text), identity.my_phone() to jovi_api;

-- A person whose membership ends must not join back on their own with a second link. The functions
-- that end one close invites to the person's phone and login email. An invite can go to another
-- phone or email, so the ones to where the invite they joined with went close too.
create function identity.close_invites_to_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update identity.invites i set deleted_at = now()
   where i.business_id = new.business_id and i.deleted_at is null and i.used_at is null
     and exists (
       select 1 from identity.invites joined
        where joined.business_id = new.business_id and joined.used_by = new.user_id
          and (joined.phone = i.phone or joined.email = i.email));
  return null;
end
$$;
revoke all on function identity.close_invites_to_member()
  from public, anon, authenticated, service_role;

create trigger close_invites_to_member after update on identity.memberships
  for each row
  when (old.active and old.deleted_at is null and (not new.active or new.deleted_at is not null))
  execute function identity.close_invites_to_member();
