-- B412: a member erase takes the login (name, phone, username, email login, auth phone) only in the
-- person's last business. The list now says if it did, so a replay in a restored copy no longer
-- works it out from memberships as old as the copy.
-- Spec: agent-os/specs/2026-12-22-2105-restore-login-wiped

-- Null: erased before this change. Never filled in here (the list is append-only): erased.sh export
-- works it out from the user row.
alter table identity.erased_members add column login_wiped boolean;

-- Does the erase of this person here at this time take the login? The live erase and the replay ask
-- the same question. The list's own answer first: false keeps it, true takes it unless a membership
-- from after the erase is live (the login is then the person's new one). No answer (a live erase,
-- or a row from before B412): the last business rule. Granted to no one.
create function identity.wipes_login(business uuid, person uuid, at timestamptz, as_of timestamptz)
returns boolean
language sql stable set search_path = '' as $$
  select case (select l.login_wiped from identity.erased_members l
                where l.business_id = wipes_login.business and l.user_id = wipes_login.person
                  and l.erased_at = wipes_login.at)
    when false then false
    when true then not exists (
      select 1 from identity.memberships m
        join identity.businesses b on b.id = m.business_id and b.deleted_at is null
       where m.user_id = wipes_login.person and m.deleted_at is null
         and m.created_at > wipes_login.at)
    else identity.is_last_business(wipes_login.business, wipes_login.person, wipes_login.as_of)
  end
$$;

-- The login steps of a member erase, for erase_member_data and a replay whose business is not in
-- the copy. Granted to no one.
create function identity.erase_login(person uuid, at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update identity.users u
     set deleted_at = coalesce(u.deleted_at, erase_login.at), name = null, phone = null,
         username = null
   where u.id = erase_login.person;
  delete from identity.user_logins l where l.user_id = erase_login.person;
  -- The phone login and auth phone go too (the B36 trigger that did this is gone).
  update auth.users a set phone = null, phone_confirmed_at = null where a.id = erase_login.person;
  delete from auth.identities i where i.user_id = erase_login.person and i.provider = 'phone';
end
$$;

-- Same function as 20261222220000, except identity.wipes_login decides about the login and its
-- answer is saved.
create or replace function identity.erase_member_data(business uuid, person uuid, at timestamptz,
                                           as_of timestamptz default 'infinity')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  kept_phone text;
  wiped boolean;
begin
  -- The newest membership of the person here, live or ended.
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member_data.business and m.user_id = erase_member_data.person
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  select u.phone into kept_phone from identity.users u where u.id = erase_member_data.person;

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
   where i.business_id = erase_member_data.business and i.phone = kept_phone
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

-- Same function as 20261222220000, except identity.wipes_login decides about the login, and a row
-- with login_wiped true takes it also when the business is not in the copy or was joined again, or
-- when the copy has only the person's auth login (no user row, so no membership to protect it).
create or replace function identity.re_erase_member(business uuid, person uuid, at timestamptz) returns boolean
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
                 join identity.users u on u.id = re_erase_member.person and u.phone = i.phone
                where i.business_id = re_erase_member.business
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

-- Same function as 20261222160100, except a person without a user row in the copy is not skipped:
-- their auth login can still be there (each step writes only when something is left).
create or replace function identity.re_erase_account(person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  changed boolean;
  business uuid;
begin
  -- The B232 lock order: all of the person's memberships, by id.
  perform 1 from identity.memberships m where m.user_id = re_erase_account.person
    order by m.id for update;

  changed := identity.erase_account_data(re_erase_account.person, re_erase_account.at);
  for business in
    select distinct m.business_id from identity.memberships m
     where m.user_id = re_erase_account.person and m.deleted_at is null
     order by m.business_id
  loop
    perform identity.erase_member_data(business, re_erase_account.person, re_erase_account.at);
    changed := true;
  end loop;
  return changed;
end
$$;

revoke execute on function identity.wipes_login(uuid, uuid, timestamptz, timestamptz),
  identity.erase_login(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
