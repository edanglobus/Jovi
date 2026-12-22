-- Invite a tech by text, WhatsApp or email (B477).
-- Spec: agent-os/specs/2026-12-22-2345-invite-channels
-- Expand only, so the version already running keeps working: the five and three argument
-- create_invite and resend_invite stay and answer as before. One limit: a rollback after email
-- invites were made can't list or resend those (their phone is null) until it rolls forward.

-- An invite has one contact. The channel is how the owner sends it; null on older invites and
-- when an older app makes one.
alter table identity.invites
  add column email text,
  add column channel text;
insert into audit.columns (table_name, column_name, personal) values
  ('identity.invites', 'email', true),
  ('identity.invites', 'channel', false);

-- Same rule as identity.user_logins.email. Validated in 20261223090200.
alter table identity.invites
  add constraint invites_email_check
    check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+$') not valid,
  add constraint invites_channel_check check (channel in ('text', 'whatsapp', 'email')) not valid,
  drop constraint invites_open_has_contact,
  add constraint invites_open_has_contact check (
    used_at is not null or deleted_at is not null
    or (name is not null and num_nonnulls(phone, email) = 1
        and (channel is null or (channel = 'email') = (email is not null)))) not valid;

-- What every answer that holds one invite says.
create function identity.invite_answer(invite identity.invites) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', invite.id, 'business_id', invite.business_id, 'phone', invite.phone,
    'email', invite.email, 'channel', invite.channel, 'name', invite.name,
    'tech_percent', invite.tech_percent, 'expires_at', invite.expires_at)
$$;

-- One business and one contact at a time, so two sends never race the open-invite indexes.
-- Phones start with "+" and emails hold "@", so their keys never meet. In key order: a resend
-- to another contact locks two.
create function identity.lock_invite_contacts(business uuid, contacts text[]) returns void
language plpgsql set search_path = '' as $$
declare
  lock_key bigint;
begin
  for lock_key in
    select distinct pg_catalog.hashtextextended(lock_invite_contacts.business::text || c.contact, 0)
      from unnest(lock_invite_contacts.contacts) as c (contact)
     where c.contact is not null
     order by 1
  loop
    perform pg_catalog.pg_advisory_xact_lock(lock_key);
  end loop;
end
$$;

-- An active member of this business by contact phone or login email. Never looks in another one.
create function identity.is_member_contact(business uuid, contact_phone text, contact_email text)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      left join identity.user_logins l on l.user_id = u.id
     where m.business_id = is_member_contact.business and m.active and m.deleted_at is null
       and (u.phone = is_member_contact.contact_phone or l.email = is_member_contact.contact_email))
$$;

create function identity.create_invite(
  business uuid, channel text, invited_phone text, invited_email text, invited_name text,
  percent smallint, token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.invites;
  business_name text;
begin
  if not platform.can(create_invite.business, 'team.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the team can invite'
      using errcode = 'insufficient_privilege';
  end if;
  perform identity.lock_invite_contacts(
    create_invite.business, array[create_invite.invited_phone, create_invite.invited_email]);

  if identity.is_member_contact(
       create_invite.business, create_invite.invited_phone, create_invite.invited_email) then
    return jsonb_build_object('outcome', 'already_member');
  end if;

  update identity.invites i set deleted_at = now()
   where i.business_id = create_invite.business
     and (i.phone = create_invite.invited_phone or i.email = create_invite.invited_email)
     and i.deleted_at is null and i.used_at is null;

  insert into identity.invites (business_id, phone, email, channel, name, tech_percent, token_hash,
                                expires_at, invited_by)
  select create_invite.business, create_invite.invited_phone, create_invite.invited_email,
         create_invite.channel, btrim(create_invite.invited_name),
         coalesce(create_invite.percent, b.default_tech_percent), create_invite.token_hash,
         -- 7 days: INVITE_DAYS in packages/shared/src/contract/identity.ts.
         now() + interval '7 days', auth.uid()
    from identity.businesses b where b.id = create_invite.business and b.deleted_at is null
  returning * into saved;
  if saved.id is null then
    raise exception 'no such business' using errcode = 'insufficient_privilege';
  end if;

  select b.name into business_name from identity.businesses b where b.id = saved.business_id;
  return jsonb_build_object('outcome', 'created', 'invite', identity.invite_answer(saved),
                            'business_name', business_name);
end
$$;

-- For the version already running (B477): a phone and no channel.
create or replace function identity.create_invite(
  business uuid, invited_phone text, invited_name text, percent smallint, token_hash bytea)
returns jsonb
language sql security definer set search_path = '' as $$
  select identity.create_invite(
    create_invite.business, null, create_invite.invited_phone, null, create_invite.invited_name,
    create_invite.percent, create_invite.token_hash)
$$;

-- No new contact: the same phone or email and channel as before.
create function identity.resend_invite(
  business uuid, invite uuid, channel text, new_phone text, new_email text, token_hash bytea)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old identity.invites;
  saved identity.invites;
  to_phone text;
  to_email text;
  business_name text;
begin
  if not platform.can(resend_invite.business, 'team.manage') then
    raise exception 'only someone who manages the team can resend an invite'
      using errcode = 'insufficient_privilege';
  end if;

  select i.* into old from identity.invites i
   where i.id = resend_invite.invite and i.business_id = resend_invite.business;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- The old contact too, so two resends that swap contacts wait in turn, never on each other.
  perform identity.lock_invite_contacts(
    resend_invite.business,
    array[old.phone, old.email, resend_invite.new_phone, resend_invite.new_email]);
  select i.* into old from identity.invites i where i.id = old.id for update;

  if old.used_at is not null then
    return jsonb_build_object('outcome', 'used');
  end if;
  if old.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if num_nonnulls(resend_invite.new_phone, resend_invite.new_email) = 0 then
    to_phone := old.phone;
    to_email := old.email;
  else
    to_phone := resend_invite.new_phone;
    to_email := resend_invite.new_email;
  end if;
  if identity.is_member_contact(resend_invite.business, to_phone, to_email) then
    return jsonb_build_object('outcome', 'already_member');
  end if;

  -- The invite itself, and any other open one to the new contact.
  update identity.invites i set deleted_at = now()
   where i.business_id = resend_invite.business and i.deleted_at is null and i.used_at is null
     and (i.id = old.id or i.phone = to_phone or i.email = to_email);

  insert into identity.invites (business_id, phone, email, channel, name, tech_percent, token_hash,
                                expires_at, invited_by)
  values (old.business_id, to_phone, to_email, coalesce(resend_invite.channel, old.channel),
          old.name, old.tech_percent, resend_invite.token_hash,
          -- 7 days: INVITE_DAYS in packages/shared/src/contract/identity.ts.
          now() + interval '7 days', auth.uid())
  returning * into saved;

  select b.name into business_name from identity.businesses b where b.id = saved.business_id;
  return jsonb_build_object('outcome', 'resent', 'invite', identity.invite_answer(saved),
                            'business_name', business_name);
end
$$;

-- For the version already running (B477). No email invite exists until the new one runs.
create or replace function identity.resend_invite(business uuid, invite uuid, token_hash bytea)
returns jsonb
language sql security definer set search_path = '' as $$
  select identity.resend_invite(
    resend_invite.business, resend_invite.invite, null, null, null, resend_invite.token_hash)
$$;

-- Adds email and channel.
create or replace function identity.pending_invites(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(pending_invites.business, 'team.manage') then
    raise exception 'only someone who manages the team can read its invites'
      using errcode = 'insufficient_privilege';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'name', i.name, 'phone', i.phone, 'email', i.email, 'channel', i.channel,
           'tech_percent', i.tech_percent, 'sent_at', i.created_at, 'expires_at', i.expires_at,
           'expired', i.expires_at <= now())
           order by i.created_at desc, i.id), '[]'::jsonb)
    into answer
    from identity.invites i
   where i.business_id = pending_invites.business and i.deleted_at is null and i.used_at is null;
  return answer;
end
$$;

-- Adds expires_at: the join page says until when the link works (B478).
create or replace function identity.preview_invite(token_hash bytea) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', b.name, 'invited_name', i.name,
                            'expires_at', i.expires_at)
    from identity.invites i
    join identity.businesses b on b.id = i.business_id and b.deleted_at is null
   where i.token_hash = preview_invite.token_hash and i.used_at is null
     and i.deleted_at is null and i.expires_at > now()
$$;

revoke execute on function
  identity.invite_answer(identity.invites), identity.lock_invite_contacts(uuid, text[]),
  identity.is_member_contact(uuid, text, text),
  identity.create_invite(uuid, text, text, text, text, smallint, bytea),
  identity.resend_invite(uuid, uuid, text, text, text, bytea)
  from public, anon, authenticated, service_role;
grant execute on function
  identity.create_invite(uuid, text, text, text, text, smallint, bytea),
  identity.resend_invite(uuid, uuid, text, text, text, bytea) to jovi_api;

-- From here: every function that closes or clears invites by the person's phone does the same by
-- email. Bodies are otherwise the ones already in the database.

-- An invite to the person's login email closes too.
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
      from identity.users u left join identity.user_logins l on l.user_id = u.id
     where u.id = disable_member.member and i.business_id = disable_member.business
       and (i.phone = u.phone or i.email = l.email) and i.deleted_at is null and i.used_at is null;

    -- Checked after the update, so this business never counts.
    perform identity.end_sessions_if_no_business(disable_member.member);
  end if;

  perform dispatch.close_open_offers(disable_member.business, disable_member.member);
  perform dispatch.unassign_not_started(disable_member.business, disable_member.member);

  return jsonb_build_object('outcome', 'disabled', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id, 'active', false));
end
$$;

create or replace function identity.leave_business(business uuid) returns jsonb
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
    from identity.users u left join identity.user_logins l on l.user_id = u.id
   where u.id = person and i.business_id = leave_business.business
     and (i.phone = u.phone or i.email = l.email) and i.deleted_at is null and i.used_at is null;

  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(leave_business.business, person);
  perform dispatch.unassign_not_started(leave_business.business, person);
  perform identity.end_sessions_if_no_business(person);

  return jsonb_build_object('outcome', 'left', 'member', left_member);
end
$$;

create or replace function identity.erase_member_data(
  business uuid, person uuid, at timestamptz, as_of timestamptz default 'infinity') returns void
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  kept_phone text;
  kept_email text;
  wiped boolean;
begin
  -- The newest membership of the person here, live or ended.
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member_data.business and m.user_id = erase_member_data.person
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  -- Read before the login may go below.
  select u.phone, l.email into kept_phone, kept_email
    from identity.users u left join identity.user_logins l on l.user_id = u.id
   where u.id = erase_member_data.person;

  -- The answer goes on the list, so a replay in an older or newer copy decides the same (B412).
  wiped := identity.wipes_login(erase_member_data.business, erase_member_data.person,
                                erase_member_data.at, erase_member_data.as_of);
  if wiped then
    perform identity.erase_login(erase_member_data.person, erase_member_data.at);
  end if;

  if membership.deleted_at is null then
    update identity.memberships m set active = false, deleted_at = erase_member_data.at
     where m.id = membership.id;
  end if;
  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = erase_member_data.at
   where i.business_id = erase_member_data.business
     and (i.phone = kept_phone or i.email = kept_email)
     and i.created_at <= erase_member_data.as_of and i.deleted_at is null and i.used_at is null;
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

  insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at, wiped)
  on conflict do nothing;
end
$$;

create or replace function identity.re_erase_member(
  business uuid, person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  here boolean;
  login_left boolean;
begin
  -- The B232 lock order: all of the person's memberships, by id.
  perform 1 from identity.memberships m where m.user_id = re_erase_member.person
    order by m.id for update;

  login_left := identity.wipes_login(re_erase_member.business, re_erase_member.person,
                                     re_erase_member.at, re_erase_member.at)
    and (
      exists (select 1 from identity.users u
               where u.id = re_erase_member.person
                 and (u.deleted_at is null or u.name is not null or u.phone is not null
                      or u.username is not null))
      or exists (select 1 from identity.user_logins l where l.user_id = re_erase_member.person)
      or exists (select 1 from auth.users a
                  where a.id = re_erase_member.person
                    and (a.phone is not null or a.phone_confirmed_at is not null))
      or exists (select 1 from auth.identities i
                  where i.user_id = re_erase_member.person and i.provider = 'phone'));

  here := exists (select 1 from identity.users u where u.id = re_erase_member.person)
    and exists (select 1 from identity.businesses b where b.id = re_erase_member.business)
    and not exists (select 1 from identity.memberships m
                     where m.business_id = re_erase_member.business
                       and m.user_id = re_erase_member.person
                       and m.created_at > re_erase_member.at);
  if not here then
    -- Nothing to erase in the business: only a login the list says is gone.
    if not login_left or not exists (
      select 1 from identity.erased_members l
       where l.business_id = re_erase_member.business and l.user_id = re_erase_member.person
         and l.erased_at = re_erase_member.at and l.login_wiped) then
      return false;
    end if;
    perform identity.erase_login(re_erase_member.person, re_erase_member.at);
    perform identity.end_sessions_if_no_business(re_erase_member.person);
    return true;
  end if;

  if not (
    exists (select 1 from identity.memberships m
             where m.business_id = re_erase_member.business and m.user_id = re_erase_member.person
               and m.deleted_at is null)
    or exists (select 1 from jobs.job_events e
                where e.business_id = re_erase_member.business and e.user_id = re_erase_member.person
                  and e.lat is not null)
    or exists (select 1 from ledger.fix_requests f
                where f.business_id = re_erase_member.business and f.tech_id = re_erase_member.person
                  and f.note is not null)
    or exists (select 1 from jobs.picked_places p
                where p.business_id = re_erase_member.business and p.user_id = re_erase_member.person)
    or exists (select 1 from messaging.quiet_hours q
                where q.business_id = re_erase_member.business and q.user_id = re_erase_member.person)
    or exists (select 1 from support.feedback f
                where f.business_id = re_erase_member.business and f.user_id = re_erase_member.person
                  and (f.text <> 'Removed' or f.device <> 'Removed'))
    or exists (select 1 from identity.invites i
                 join identity.users u on u.id = re_erase_member.person
                 left join identity.user_logins l on l.user_id = u.id
                where i.business_id = re_erase_member.business
                  and (i.phone = u.phone or i.email = l.email)
                  and i.created_at <= re_erase_member.at
                  and i.deleted_at is null and i.used_at is null)
    or login_left) then
    return false;
  end if;

  perform identity.erase_member_data(re_erase_member.business, re_erase_member.person,
                                     re_erase_member.at, re_erase_member.at);
  return true;
end
$$;

-- Also clears the invited email. The three-argument one is dropped below: only the two functions
-- after it called it, never the API.
create or replace function identity.erase_invites_to(
  person uuid, phones text[], emails text[], at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update identity.invites i
     set name = null, phone = null, email = null,
         deleted_at = case when i.used_at is null then coalesce(i.deleted_at, erase_invites_to.at)
                           else i.deleted_at end
   where (i.used_by = erase_invites_to.person or i.phone = any (erase_invites_to.phones)
          or i.email = any (erase_invites_to.emails))
     and (i.name is not null or i.phone is not null or i.email is not null);
  return found;
end
$$;
revoke all on function identity.erase_invites_to(uuid, text[], text[], timestamptz)
  from public, anon, authenticated, service_role;

create or replace function identity.erase_account_data(
  person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  phones text[];
  emails text[];
  changed boolean := false;
  step integer;
begin
  -- Read before the user row loses its phone and the login row goes.
  select coalesce(array_agg(distinct p.phone), '{}') into phones
    from (select u.phone from identity.users u where u.id = erase_account_data.person
          union all
          select i.phone from identity.invites i where i.used_by = erase_account_data.person) p
   where p.phone is not null;
  select coalesce(array_agg(distinct e.email), '{}') into emails
    from (select l.email from identity.user_logins l where l.user_id = erase_account_data.person
          union all
          select i.email from identity.invites i where i.used_by = erase_account_data.person) e
   where e.email is not null;

  update identity.users u
     set deleted_at = coalesce(u.deleted_at, erase_account_data.at), name = null, phone = null,
         username = null
   where u.id = erase_account_data.person
     and (u.deleted_at is null or u.name is not null or u.phone is not null
          or u.username is not null);
  changed := found;
  changed := identity.erase_invites_to(erase_account_data.person, phones, emails,
                                       erase_account_data.at) or changed;
  delete from identity.user_logins l where l.user_id = erase_account_data.person;
  changed := changed or found;
  delete from identity.email_codes c where c.user_id = erase_account_data.person;
  changed := changed or found;
  update auth.users a set phone = null, phone_confirmed_at = null
   where a.id = erase_account_data.person
     and (a.phone is not null or a.phone_confirmed_at is not null);
  changed := changed or found;
  delete from auth.identities i where i.user_id = erase_account_data.person and i.provider = 'phone';
  changed := changed or found;
  delete from auth.sessions s where s.user_id = erase_account_data.person;
  changed := changed or found;
  delete from auth.refresh_tokens t where t.user_id = erase_account_data.person::text;
  changed := changed or found;
  delete from jobs.saved_filters f where f.user_id = erase_account_data.person;
  changed := changed or found;
  delete from messaging.settings s where s.user_id = erase_account_data.person;
  changed := changed or found;
  -- The B73 trigger does this when deleted_at is first set; a copy may hold tokens of a row
  -- already deleted.
  delete from messaging.push_tokens p where p.user_id = erase_account_data.person;
  get diagnostics step = row_count;
  return changed or step > 0;
end
$$;

create or replace function identity.delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  now_at timestamptz := now();
  person identity.users;
  reading jsonb;
  kept_phones text[];
  kept_emails text[];
  closed uuid[] := '{}';
  business uuid;
  erased_count integer := 0;
  already boolean;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;

  -- leave_business's per business lock, in id order, so two co-owners deleting at once can't
  -- both see the other as the manager who keeps the business open.
  perform pg_catalog.pg_advisory_xact_lock(
            pg_catalog.hashtextextended('identity.leave_business:' || l.business_id, 0))
     from (select distinct m.business_id from identity.memberships m
            where m.user_id = caller and m.deleted_at is null order by m.business_id) l;
  -- The B232 / B116 lock order: all of the person's memberships, by id.
  perform 1 from identity.memberships m where m.user_id = caller order by m.id for update;

  -- B363: a login with no user row yet gets one first, so there is always a row to lock. A first
  -- create_business (or another delete) that is making it now is waited for here.
  insert into identity.users (id) values (caller) on conflict (id) do nothing;
  select u.* into person from identity.users u where u.id = caller for update;
  -- Already deleted (a retry, or the B232 erase in their last business): no checks and nothing
  -- closes, but the cleanup below still runs; each step writes nothing when already clean.
  already := person.deleted_at is not null;

  -- Jobs that could start or close while this runs (and so add a started job or a ledger line
  -- after the read): the caller's own, and every such job in a business they manage.
  perform 1 from jobs.jobs j
   where j.deleted_at is null and j.status in ('accepted', 'on_the_way', 'arrived')
     and (j.tech_id = caller or j.business_id in (
           select m.business_id from identity.memberships m
             join identity.role_permissions rp on rp.business_id = m.business_id
              and rp.role_id = m.role_id and rp.permission_key = 'business.manage'
              and rp.deleted_at is null
            where m.user_id = caller and m.active and m.deleted_at is null))
   order by j.id for update of j;

  -- Checks, nothing written on refusal. One rule with the read: a business blocks when it
  -- shows a started job or a balance there.
  if not already then
    reading := identity.account_deletion(caller);
    if exists (select 1 from jsonb_array_elements(reading -> 'businesses') b
                where (b ->> 'started_jobs')::int > 0) then
      return jsonb_build_object('outcome', 'started_job');
    end if;
    if exists (select 1 from jsonb_array_elements(reading -> 'businesses') b
                where b -> 'balances' <> '[]'::jsonb) then
      return jsonb_build_object('outcome', 'open_balance');
    end if;
  end if;

  -- Each business the caller is the sole owner of closes: every member loses access at once
  -- (my_business_ids skips a closed business), and their sessions end when no other live
  -- business is left.
  select coalesce(array_agg((b ->> 'business_id')::uuid order by b ->> 'business_id'), '{}')
    into closed
    from jsonb_array_elements(coalesce(reading -> 'businesses', '[]')) b
   where (b ->> 'closes')::boolean;
  foreach business in array closed loop
    perform identity.close_business(business, caller, now_at);
  end loop;

  -- Read before an erase step clears it: every invite to the person's phone or email is
  -- scrubbed below.
  -- A B232 erase may have cleared the user's phone already, so the invites they used count too.
  select coalesce(array_agg(distinct p.phone), '{}') into kept_phones
    from (select person.phone as phone
          union all
          select i.phone from identity.invites i where i.used_by = caller) p
   where p.phone is not null;
  select coalesce(array_agg(distinct e.email), '{}') into kept_emails
    from (select l.email from identity.user_logins l where l.user_id = caller
          union all
          select i.email from identity.invites i where i.used_by = caller) e
   where e.email is not null;

  -- The B232 erase in each business the person was ever in, unless an erase there already came
  -- at or after their last membership there ended (the owner erased them, B232). Already
  -- deleted: only businesses they left, never one with a started job of theirs (B232 refuses it).
  for business in
    select m.business_id from identity.memberships m
     where m.user_id = caller
     group by m.business_id
    having (bool_or(m.deleted_at is null) and not already
            or coalesce((select max(x.erased_at) from identity.erased_members x
                          where x.business_id = m.business_id and x.user_id = caller), '-infinity')
               < max(m.deleted_at) and not bool_or(m.deleted_at is null))
       and not exists (select 1 from jobs.jobs j
                        where j.business_id = m.business_id and j.tech_id = caller
                          and j.status in ('on_the_way', 'arrived') and j.deleted_at is null)
     order by m.business_id
  loop
    perform identity.erase_member_data(business, caller, now_at);
    -- The person as actor, ids only (ADR 0011).
    perform audit.record(business, caller, 'account.delete', 'identity.erased_members', caller,
                         null, null, null);
    erased_count := erased_count + 1;
  end loop;

  -- Identity, everywhere: the row stays (money, jobs and audit point at it). Every invite to the
  -- phones and emails read above first, as the B232 erase may have cleared them since.
  perform identity.erase_invites_to(caller, kept_phones, kept_emails, now_at);
  perform identity.erase_account_data(caller, now_at);
  -- B357: listed for a re-erase after a restore. A retry keeps the first time.
  insert into identity.deleted_accounts (user_id, deleted_at)
  values (caller, coalesce(person.deleted_at, now_at))
  on conflict do nothing;

  if already then
    return jsonb_build_object('outcome', 'deleted', 'deleted_at', person.deleted_at,
                              'closed_business_ids', '[]'::jsonb);
  end if;

  if erased_count = 0 then
    -- No business to write it in: the own-login kind of row (actor = row, no values).
    perform audit.record(null, caller, 'account.delete', 'identity.users', caller,
                         null, null, null);
  end if;

  return jsonb_build_object('outcome', 'deleted', 'deleted_at', now_at,
                            'closed_business_ids', to_jsonb(closed));
end
$$;

drop function identity.erase_invites_to(uuid, text[], timestamptz);
