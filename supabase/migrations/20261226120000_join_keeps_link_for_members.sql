-- An owner who tries their own invite link no longer uses it up: someone already active in the
-- business gets the same answer, and the link stays good for the tech.
-- Spec: agent-os/specs/2026-12-25-1950-invite-link-opens
-- Copy of 20261222160000 (join_invite), changed only at the "already on the team" comment.
-- Grants stay as they are (jovi_api only).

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

    -- Already on the team, like an owner who tries the link: nothing to add, so it is not used.
    if exists (select 1 from identity.memberships m
                where m.business_id = invite.business_id and m.user_id = caller and m.active
                  and m.deleted_at is null) then
      return jsonb_build_object('outcome', 'joined', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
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
