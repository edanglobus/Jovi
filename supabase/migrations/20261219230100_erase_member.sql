-- B232: a tech's deletion request goes through the owner. In one business the owner erases the
-- person's GPS points and personal fields and ends their membership; money and ledger lines stay
-- and read as a removed person (no name). Identity fields go too when it was their last business.
-- Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request

-- Ids and a time only (no personal value), so it may sit in every backup. No foreign key: a
-- restored copy may be older than the rows. Signal-like: no audit trigger, no soft delete.
-- Marks the erase for the name readers and for a re-erase after a restore (issue #189).
create table identity.erased_members (
  business_id uuid not null,
  user_id uuid not null,
  erased_at timestamptz not null,
  primary key (business_id, user_id)
);

-- No one reads it through the API: RLS on, no policy, no grant. Only definers touch it.
alter table identity.erased_members enable row level security;
revoke all on identity.erased_members from public, anon, authenticated, service_role, jovi_api;

-- Append-only for every role, the owner too: an erase is never undone.
create function identity.refuse_erased_member_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'identity.erased_members is append-only: % is not allowed', tg_op;
end
$$;
revoke execute on function identity.refuse_erased_member_change() from public, anon, authenticated;
create trigger refuse_update_delete before update or delete on identity.erased_members
  for each row execute function identity.refuse_erased_member_change();
create trigger refuse_truncate before truncate on identity.erased_members
  for each statement execute function identity.refuse_erased_member_change();

-- Door of jobs for identity, granted to no one: clears the points of the person's events on the
-- business's jobs (soft-deleted jobs too). Business scoped on purpose: another business's events
-- are not this owner's to erase. The one change jobs.refuse_event_change allows. Answers how
-- many events lost a point.
create function jobs.erase_member_points(business uuid, person uuid) returns integer
language sql security definer set search_path = '' as $$
  with cleared as (
    update jobs.job_events e set lat = null, lng = null, accuracy_m = null
     where e.business_id = erase_member_points.business and e.user_id = erase_member_points.person
       and e.lat is not null
    returning 1)
  select count(*)::int from cleared
$$;
revoke execute on function jobs.erase_member_points(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Same function as 20261214172000, except a person erased in the business has no name there.
create or replace function identity.member_name(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select u.name from identity.users u
   where u.id = member_name.person and u.deleted_at is null
     and exists (select 1 from identity.memberships m
                  where m.business_id = member_name.business and m.user_id = member_name.person)
     and not exists (select 1 from identity.erased_members x
                      where x.business_id = member_name.business and x.user_id = member_name.person)
$$;

-- Same function as 20261215103400, except the tech name goes through identity.member_name, so a
-- person erased here but live in another business has no name here.
create or replace function ledger.fix_request_answer(f ledger.fix_requests) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'business_id', f.business_id, 'job_id', f.job_id,
    'job_number', (select j.number from jobs.jobs j where j.id = f.job_id),
    'job_type_name', jobs.type_name(f.business_id, f.job_id),
    'tech_id', f.tech_id,
    'tech_name', identity.member_name(f.business_id, f.tech_id),
    'reason', f.reason, 'note', f.note, 'created_at', f.created_at, 'answered_at', f.answered_at)
$$;

-- The owner erases one person of the business on the person's request.
-- Answers {outcome, member}: erased | protected_member | member_has_started_job | not_found.
-- Only erased names the member. Never says whether the person is in other businesses.
create function identity.erase_member(business uuid, member uuid) returns jsonb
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

  -- A retry answers the first erase and writes nothing.
  select x.erased_at into erased_at from identity.erased_members x
   where x.business_id = erase_member.business and x.user_id = erase_member.member;
  if found then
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
