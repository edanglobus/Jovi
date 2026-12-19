-- A signed in person ends their own membership in one business (B116). Accepted jobs go back to
-- Unassigned, waiting offers close as taken, the balance stays for the owner to settle, sessions
-- end only when no other active business is left (B117), and the last manager is refused.
-- Spec: agent-os/specs/2026-12-19-0215-tech-leaves-business

-- Door for identity, granted to no one: the B117 rule moved out of identity.disable_member.
-- Supabase sessions belong to a person, not a business, so they end only when no active
-- membership in a live business with a live role is left (same rule as
-- platform.my_business_ids()). Refresh tokens of a session go with it (cascade); older ones
-- without a session go by user. Answers whether they ended. The caller locks the person's
-- memberships first.
create function identity.end_sessions_if_no_business(person uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
      join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
       and r.deleted_at is null
     where m.user_id = end_sessions_if_no_business.person and m.active and m.deleted_at is null) then
    return false;
  end if;
  delete from auth.sessions s where s.user_id = end_sessions_if_no_business.person;
  delete from auth.refresh_tokens t where t.user_id = end_sessions_if_no_business.person::text;
  return true;
end
$$;

revoke execute on function identity.end_sessions_if_no_business(uuid)
  from public, anon, authenticated, service_role;

-- Same function as 20261219060000, except the session rule runs through the door
-- identity.end_sessions_if_no_business. No change of behavior.
-- Answers {outcome, member}: disabled | protected_member | not_found. Only disabled names the member.
create or replace function identity.disable_member(business uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
begin
  if not platform.can(disable_member.business, 'team.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the team can disable a tech'
      using errcode = 'insufficient_privilege';
  end if;

  -- Two owners disabling the same person in two businesses at once would each still see the
  -- other membership as active, so neither would end the sessions. Locking all the person's
  -- memberships first, in id order (no deadlock), makes the second call wait and then see the
  -- first one's change.
  perform 1 from identity.memberships m where m.user_id = disable_member.member
    order by m.id for update;

  select m.* into membership from identity.memberships m
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.business_id = disable_member.business and m.user_id = disable_member.member
     and m.deleted_at is null
     for update of m;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  -- Checks what the person may do, never the role name. No one locks out themselves or a
  -- co-owner here.
  if membership.user_id = auth.uid() or exists (
    select 1 from identity.role_permissions rp
     where rp.business_id = membership.business_id and rp.role_id = membership.role_id
       and rp.permission_key = 'business.manage' and rp.deleted_at is null) then
    return jsonb_build_object('outcome', 'protected_member');
  end if;

  -- Only the change ends sessions. A retry on someone already disabled does nothing, so a past
  -- employer can't keep signing the person out of a business they joined since.
  if membership.active then
    update identity.memberships m set active = false where m.id = membership.id;

    -- An open invite would let them join back on their own (join turns a disabled row on).
    update identity.invites i set deleted_at = now()
      from identity.users u
     where u.id = disable_member.member and i.business_id = disable_member.business
       and i.phone = u.phone and i.deleted_at is null and i.used_at is null;

    -- Checked after the update, so this business never counts.
    perform identity.end_sessions_if_no_business(disable_member.member);
  end if;

  perform dispatch.close_open_offers(disable_member.business, disable_member.member);
  perform dispatch.unassign_not_started(disable_member.business, disable_member.member);

  return jsonb_build_object('outcome', 'disabled', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id, 'active', false));
end
$$;

revoke execute on function identity.disable_member(uuid, uuid) from public, anon, authenticated;
grant execute on function identity.disable_member(uuid, uuid) to jovi_api;

-- The caller (auth.uid()) ends their own membership in the business: soft deleted, so the
-- owner's turn on and team list no longer see it; a new invite makes a new membership.
-- Answers {outcome, member}: left | last_manager | not_found. Only left names the member.
create function identity.leave_business(business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  membership identity.memberships;
  left_member jsonb;
begin
  if person is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  left_member := jsonb_build_object('business_id', leave_business.business, 'user_id', person,
                                    'active', false);

  -- Two co-managers leaving at once would each still see the other as a manager; the second
  -- waits here and then sees the first one gone.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('identity.leave_business:' || leave_business.business, 0));
  -- Same lock order as disable_member, so the session check sees any change running with it.
  perform 1 from identity.memberships m where m.user_id = person order by m.id for update;

  select m.* into membership from identity.memberships m
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.business_id = leave_business.business and m.user_id = person and m.deleted_at is null;
  if not found then
    -- A retry after leaving answers the same and changes nothing.
    if exists (select 1 from identity.memberships m
                where m.business_id = leave_business.business and m.user_id = person
                  and m.deleted_at is not null) then
      return jsonb_build_object('outcome', 'left', 'member', left_member);
    end if;
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Turned off: the owner already closed the business to them.
  if not membership.active then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  -- A business is never left with no one who can run it. Checks the action, not the role name.
  if exists (
    select 1 from identity.role_permissions rp
     where rp.business_id = membership.business_id and rp.role_id = membership.role_id
       and rp.permission_key = 'business.manage' and rp.deleted_at is null)
  and not exists (
    select 1 from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
       and r.deleted_at is null
      join identity.role_permissions rp on rp.business_id = m.business_id and rp.role_id = m.role_id
       and rp.permission_key = 'business.manage' and rp.deleted_at is null
     where m.business_id = membership.business_id and m.user_id <> person
       and m.active and m.deleted_at is null) then
    return jsonb_build_object('outcome', 'last_manager');
  end if;

  update identity.memberships m set active = false, deleted_at = now() where m.id = membership.id;

  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = now()
    from identity.users u
   where u.id = person and i.business_id = leave_business.business
     and i.phone = u.phone and i.deleted_at is null and i.used_at is null;

  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(leave_business.business, person);
  perform dispatch.unassign_not_started(leave_business.business, person);
  perform identity.end_sessions_if_no_business(person);

  return jsonb_build_object('outcome', 'left', 'member', left_member);
end
$$;

revoke execute on function identity.leave_business(uuid) from public, anon, authenticated, service_role;
grant execute on function identity.leave_business(uuid) to jovi_api;
