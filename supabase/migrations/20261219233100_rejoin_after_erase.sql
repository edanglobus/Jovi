-- B284: a person erased in one business but live in another may be invited again and join. The
-- name shows again only with a membership made after their newest erase there, and the owner can
-- erase them again (a new identity.erased_members row).
-- Spec: agent-os/specs/2026-12-19-0937-rejoin-after-erase

-- Same function as 20261219230100, except an erase counts only until the person has a membership
-- made after it (live or ended, as any membership counts). Never erased: same answer as before.
create or replace function identity.member_name(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select u.name from identity.users u
   where u.id = member_name.person and u.deleted_at is null
     and exists (
       select 1 from identity.memberships m
        where m.business_id = member_name.business and m.user_id = member_name.person
          and m.created_at > coalesce(
            (select max(x.erased_at) from identity.erased_members x
              where x.business_id = member_name.business and x.user_id = member_name.person),
            '-infinity'))
$$;

-- Same function as 20261219230100, except the retry step: it is a retry only when the newest
-- erase is at or after the newest membership here and no membership here is live. After a rejoin
-- the full erase runs again and appends a new row.
create or replace function identity.erase_member(business uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  erased_at timestamptz;
  kept_phone text;
  now_at timestamptz := now();
begin
  if not platform.can(erase_member.business, 'team.erase') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who erases team members can erase one'
      using errcode = 'insufficient_privilege';
  end if;

  -- Someone not of this business is not_found before any lock, so the caller holds nothing of
  -- other businesses for them.
  if not exists (select 1 from identity.memberships m
                  where m.business_id = erase_member.business
                    and m.user_id = erase_member.member) then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  -- Same lock order as disable_member and leave_business (all of the person's memberships, by
  -- id): two owners erasing the same person in two businesses at once see each other's change
  -- (the last business rule needs the other memberships to hold still).
  perform 1 from identity.memberships m where m.user_id = erase_member.member
    order by m.id for update;

  -- The newest membership of the person here, live or ended (read after the lock).
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member.business and m.user_id = erase_member.member
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  -- A retry answers the newest erase and writes nothing. Not a retry when the person joined
  -- again after it, or still has a live membership here: now() is the transaction start, so a
  -- join that commits while an erase runs can hold a created_at before that erase.
  select max(x.erased_at) into erased_at from identity.erased_members x
   where x.business_id = erase_member.business and x.user_id = erase_member.member;
  if erased_at is not null and membership.deleted_at is not null and erased_at >= (
    select max(m.created_at) from identity.memberships m
     where m.business_id = erase_member.business and m.user_id = erase_member.member) then
    return jsonb_build_object('outcome', 'erased', 'member', jsonb_build_object(
      'business_id', erase_member.business, 'user_id', erase_member.member, 'erased_at', erased_at));
  end if;

  -- Checks what the person may do, never the role name.
  if erase_member.member = auth.uid() or exists (
    select 1 from identity.role_permissions rp
     where rp.business_id = membership.business_id and rp.role_id = membership.role_id
       and rp.permission_key = 'business.manage' and rp.deleted_at is null) then
    return jsonb_build_object('outcome', 'protected_member');
  end if;

  -- The owner takes started jobs back first, as customer erase refuses an open job.
  if exists (select 1 from jobs.jobs j
              where j.business_id = erase_member.business and j.tech_id = erase_member.member
                and j.status in ('on_the_way', 'arrived') and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'member_has_started_job');
  end if;

  select u.phone into kept_phone from identity.users u where u.id = erase_member.member;

  -- Last business: no other membership not removed (active or turned off) in a live business.
  -- Runs before the membership ends, so the B46 triggers write this business's audit row and
  -- end the sessions. Otherwise the other business still knows the person: identity stays.
  if not exists (
    select 1 from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
     where m.user_id = erase_member.member and m.business_id <> erase_member.business
       and m.deleted_at is null) then
    update identity.users u
       set deleted_at = coalesce(u.deleted_at, now_at), name = null, phone = null, username = null
     where u.id = erase_member.member;
    delete from identity.user_logins l where l.user_id = erase_member.member;
    -- The phone login and auth phone go too (the B36 trigger that did this is gone).
    update auth.users a set phone = null, phone_confirmed_at = null where a.id = erase_member.member;
    delete from auth.identities i where i.user_id = erase_member.member and i.provider = 'phone';
  end if;

  if membership.deleted_at is null then
    update identity.memberships m set active = false, deleted_at = now_at
     where m.id = membership.id;
  end if;
  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = now_at
   where i.business_id = erase_member.business and i.phone = kept_phone
     and i.deleted_at is null and i.used_at is null;
  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(erase_member.business, erase_member.member);
  perform dispatch.unassign_not_started(erase_member.business, erase_member.member);
  perform identity.end_sessions_if_no_business(erase_member.member);

  perform jobs.erase_member_points(erase_member.business, erase_member.member);

  -- The person's other personal values here (audit.columns personal, rows that may change).
  update ledger.fix_requests f set note = null
   where f.business_id = erase_member.business and f.tech_id = erase_member.member
     and f.note is not null;
  delete from jobs.picked_places p
   where p.business_id = erase_member.business and p.user_id = erase_member.member;
  delete from messaging.quiet_hours q
   where q.business_id = erase_member.business and q.user_id = erase_member.member;

  insert into identity.erased_members (business_id, user_id, erased_at)
  values (erase_member.business, erase_member.member, now_at);
  -- Ids only (ADR 0011); each change above wrote its own trigger rows.
  perform audit.record(erase_member.business, auth.uid(), 'team.erase', 'identity.erased_members',
                       erase_member.member, null, null, null);

  return jsonb_build_object('outcome', 'erased', 'member', jsonb_build_object(
    'business_id', erase_member.business, 'user_id', erase_member.member, 'erased_at', now_at));
end
$$;

revoke execute on function identity.erase_member(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function identity.erase_member(uuid, uuid) to jovi_api;

-- Same function as 20261213200500, except it first takes the per-person membership lock, so a join
-- and an erase of the same person never run side by side (see erase_member's retry step).
create or replace function identity.join_invite(token_hash bytea) returns jsonb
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

  -- Same lock as erase_member, disable_member and leave_business (all of the caller's
  -- memberships, by id), taken before the invite row as erase_member does: an erase running now
  -- waits for this join, or this join waits for it, and then sees its rows.
  perform 1 from identity.memberships m where m.user_id = caller order by m.id for update;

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
