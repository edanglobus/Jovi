-- Turning a tech off sends their open jobs not yet started back to Unassigned; started jobs stay
-- (B256, owner decision 2026-12-18, as the B245 design confirm says).
-- Spec: agent-os/specs/2026-12-18-2100-tech-off-unassign

-- Door for identity, granted to no one: each accepted job of the tech in the business goes back
-- to new with no tech (accepted is the only status before On the way; a scheduled job is an
-- accepted job with a time). On the way and arrived jobs are started and stay. Same move as the
-- owner's take back (B234): jobs.take_back locks the row, the status trigger writes the event
-- with the caller as its user and bumps the board signal, and the tech's accepted offer reads
-- taken. Nobody is told: the tech is off. Answers how many jobs went back.
create function dispatch.unassign_not_started(business uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  one_job uuid;
  moved integer := 0;
begin
  for one_job in
    select j.id from jobs.jobs j
     where j.business_id = unassign_not_started.business and j.tech_id = unassign_not_started.tech
       and j.status = 'accepted' and j.deleted_at is null
     order by j.id
  loop
    -- Null: the tech started it (or it moved) since the select read it; it stays.
    if jobs.take_back(one_job, unassign_not_started.tech, array['accepted']) is not null then
      update dispatch.job_offers o set answer = 'taken', answered_at = now()
       where o.business_id = unassign_not_started.business and o.job_id = one_job
         and o.tech_id = unassign_not_started.tech and o.answer = 'accepted';
      moved := moved + 1;
    end if;
  end loop;
  return moved;
end
$$;

revoke execute on function dispatch.unassign_not_started(uuid, uuid)
  from public, anon, authenticated, service_role;

-- Same function as 20261215103100, except the tech's jobs not yet started go back to Unassigned
-- (dispatch.unassign_not_started) on every disabled answer, a retry included, after the
-- memberships are locked. Refused answers change no job.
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

    -- Supabase sessions belong to a person, not a business, so they end only when no other
    -- active business is left (same rule as platform.my_business_ids()). Checked after the
    -- update, so this business never counts. Refresh tokens of a session go with it
    -- (cascade); older ones without a session go by user. No identity.users.deleted_at join:
    -- the member select above already found the person not removed.
    if not exists (
      select 1 from identity.memberships m
        join identity.businesses b on b.id = m.business_id and b.deleted_at is null
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
         and r.deleted_at is null
       where m.user_id = disable_member.member and m.active and m.deleted_at is null) then
      delete from auth.sessions s where s.user_id = disable_member.member;
      delete from auth.refresh_tokens t where t.user_id = disable_member.member::text;
    end if;
  end if;

  perform dispatch.unassign_not_started(disable_member.business, disable_member.member);

  return jsonb_build_object('outcome', 'disabled', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id, 'active', false));
end
$$;

revoke execute on function identity.disable_member(uuid, uuid) from public, anon, authenticated;
grant execute on function identity.disable_member(uuid, uuid) to jovi_api;
