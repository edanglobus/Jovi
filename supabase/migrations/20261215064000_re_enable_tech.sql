-- Re-enable a disabled tech, and disable by permission instead of the role name (B111).
-- Spec: agent-os/specs/2026-12-15-0600-re-enable-tech
-- Both refuse anyone whose role holds business.manage (any role name) and the caller themselves,
-- so an owner can't lock out a co-owner and a business never loses its last manager.

-- Answers {outcome, member}: enabled | protected_member | not_found. Only enabled names the member.
-- Keeps the role and percent the person had (8.6 keeps history). Sessions are not touched: live
-- RLS opens the business at once, the next token lists it.
create function identity.enable_member(business uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
begin
  if not platform.can(enable_member.business, 'team.manage') then
    -- Same answer for another business, a member without the action and a disabled caller.
    raise exception 'only someone who manages the team can re-enable a tech'
      using errcode = 'insufficient_privilege';
  end if;

  -- By person, not phone: a phone changed while disabled doesn't matter.
  select m.* into membership from identity.memberships m
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.business_id = enable_member.business and m.user_id = enable_member.member
     and m.deleted_at is null
     for update of m;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if membership.user_id = auth.uid() or exists (
    select 1 from identity.role_permissions rp
     where rp.business_id = membership.business_id and rp.role_id = membership.role_id
       and rp.permission_key = 'business.manage' and rp.deleted_at is null) then
    return jsonb_build_object('outcome', 'protected_member');
  end if;

  -- Already active: no update, so no audit row.
  if not membership.active then
    update identity.memberships m set active = true where m.id = membership.id;
  end if;

  return jsonb_build_object('outcome', 'enabled', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id, 'active', true));
end
$$;

revoke execute on function identity.enable_member(uuid, uuid) from public, anon, authenticated;
grant execute on function identity.enable_member(uuid, uuid) to jovi_api;

-- From 20261213220500_disable_tech.sql; only the role-name check changed. Session lines stay
-- as they are until B117.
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

    -- All of the person's sessions, in every business: Supabase sessions belong to no business.
    -- They sign in again by SMS and keep the businesses they are still active in. Refresh
    -- tokens of a session go with it (cascade); older ones without a session go by user.
    delete from auth.sessions s where s.user_id = disable_member.member;
    delete from auth.refresh_tokens t where t.user_id = disable_member.member::text;
  end if;

  return jsonb_build_object('outcome', 'disabled', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id, 'active', false));
end
$$;
