-- Disable a tech: the membership turns off and every session of the person ends (B29).
-- Spec: agent-os/specs/2026-12-13-2205-disable-tech
-- History stays (8.6): the row, its percent and the person's jobs are kept. Live RLS
-- (my_business_ids, can) closes the business to the old access token at once.

-- Answers {outcome, member}: disabled | not_technician | not_found. Only disabled names the member.
create function identity.disable_member(business uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  role_key text;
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

  select r.key into role_key from identity.roles r
   where r.business_id = membership.business_id and r.id = membership.role_id;
  -- Owners can't lock out themselves or a co-owner here.
  if role_key is distinct from 'technician' then
    return jsonb_build_object('outcome', 'not_technician');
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

revoke execute on function identity.disable_member(uuid, uuid) from public, anon, authenticated;
grant execute on function identity.disable_member(uuid, uuid) to jovi_api;
