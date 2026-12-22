-- B327: the B232 erase (owner erase and Delete my account, B323) also blanks the person's feedback
-- text and device in that business. The row stays (support finds the sender by id; screen and
-- app version are not personal). 'Removed' passes the table checks. Default chosen while
-- needs-edan #624 is open. Spec: agent-os/specs/2026-12-22-0500-feedback

-- Same function as 20261222130000, plus the support.feedback step. This definer is the only
-- update path of support.feedback (no role has update on it).
create or replace function identity.erase_member_data(business uuid, person uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  kept_phone text;
begin
  -- The newest membership of the person here, live or ended.
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member_data.business and m.user_id = erase_member_data.person
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  select u.phone into kept_phone from identity.users u where u.id = erase_member_data.person;

  -- Last business: no other membership not removed (active or turned off) in a live business.
  -- Otherwise the other business still knows the person: identity stays.
  if not exists (
    select 1 from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
     where m.user_id = erase_member_data.person and m.business_id <> erase_member_data.business
       and m.deleted_at is null) then
    update identity.users u
       set deleted_at = coalesce(u.deleted_at, erase_member_data.at), name = null, phone = null,
           username = null
     where u.id = erase_member_data.person;
    delete from identity.user_logins l where l.user_id = erase_member_data.person;
    -- The phone login and auth phone go too (the B36 trigger that did this is gone).
    update auth.users a set phone = null, phone_confirmed_at = null
     where a.id = erase_member_data.person;
    delete from auth.identities i where i.user_id = erase_member_data.person and i.provider = 'phone';
  end if;

  if membership.deleted_at is null then
    update identity.memberships m set active = false, deleted_at = erase_member_data.at
     where m.id = membership.id;
  end if;
  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = erase_member_data.at
   where i.business_id = erase_member_data.business and i.phone = kept_phone
     and i.deleted_at is null and i.used_at is null;
  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(erase_member_data.business, erase_member_data.person);
  perform dispatch.unassign_not_started(erase_member_data.business, erase_member_data.person);
  perform identity.end_sessions_if_no_business(erase_member_data.person);

  perform jobs.erase_member_points(erase_member_data.business, erase_member_data.person);

  -- The person's other personal values here (audit.columns personal, rows that may change).
  update ledger.fix_requests f set note = null
   where f.business_id = erase_member_data.business and f.tech_id = erase_member_data.person
     and f.note is not null;
  delete from jobs.picked_places p
   where p.business_id = erase_member_data.business and p.user_id = erase_member_data.person;
  delete from messaging.quiet_hours q
   where q.business_id = erase_member_data.business and q.user_id = erase_member_data.person;
  -- B327: feedback text and device are personal. Kept rows stay findable by sender id.
  update support.feedback f set text = 'Removed', device = 'Removed'
   where f.business_id = erase_member_data.business and f.user_id = erase_member_data.person
     and (f.text <> 'Removed' or f.device <> 'Removed');

  insert into identity.erased_members (business_id, user_id, erased_at)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at);
end
$$;

revoke execute on function identity.erase_member_data(uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
