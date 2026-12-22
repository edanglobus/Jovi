-- B323: a person deletes their own account (Apple 5.1.1(v)). The login and personal data go
-- everywhere, the B232 erase runs in every business they were ever in, and a business they are
-- the sole owner of closes (soft deleted). Money, jobs and audit rows stay ("Removed person").
-- Spec: agent-os/specs/2026-12-22-0130-delete-my-account

-- The B232 / B284 erase steps of one person in one business, moved out of identity.erase_member
-- with no change of behavior, so delete_my_account runs the same steps. Granted to no one: the
-- caller checked the right and took the person's membership lock. Same order as before: the
-- identity step runs before the membership ends (the B46 triggers write this business's row).
create function identity.erase_member_data(business uuid, person uuid, at timestamptz)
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

  insert into identity.erased_members (business_id, user_id, erased_at)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at);
end
$$;

revoke execute on function identity.erase_member_data(uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- Same function as 20261220173100, except the erase steps run through the door
-- identity.erase_member_data. No change of behavior.
create or replace function identity.erase_member(business uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  erased_at timestamptz;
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

  perform identity.erase_member_data(erase_member.business, erase_member.member, now_at);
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

-- What deleting the person's account does, per business it touches, by name then id. Listed: each
-- live business with a live membership (active or turned off), and each live business the person
-- left where a job of theirs is still on the way or arrived (the delete refuses it, so the read
-- shows it: one rule for both). closes: they are active there with business.manage and no other
-- active member holds it (the B116 last_manager rule; a turned off owner is no co-owner).
-- balances: open balances that block, every tech's when it closes, else only their own (none in
-- a business they left). started_jobs: jobs on the way or arrived, every tech's when it closes
-- (a closed business would strand them; default while needs-edan #623 is open), else their own.
-- Answers {can_delete, businesses: [{business_id, name, closes, balances: [{tech_id,
-- tech_name, balance_cents}], started_jobs}]}. Granted to no one: the two definers below.
create function identity.account_deletion(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with live as (
    select b.id, b.name,
           bool_or(m.active and exists (
             select 1 from identity.role_permissions rp
              where rp.business_id = m.business_id and rp.role_id = m.role_id
                and rp.permission_key = 'business.manage' and rp.deleted_at is null)) as manages
      from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
     where m.user_id = account_deletion.person and m.deleted_at is null
     group by b.id, b.name
  ), listed as (
    select l.id, l.name, l.manages from live l
    union all
    select b.id, b.name, false
      from identity.businesses b
     where b.deleted_at is null
       and b.id in (select j.business_id from jobs.jobs j
                     where j.tech_id = account_deletion.person
                       and j.status in ('on_the_way', 'arrived') and j.deleted_at is null)
       and b.id not in (select l.id from live l)
  ), shown as (
    select l.id, l.name,
           l.manages and not exists (
             select 1 from identity.memberships m
               join identity.users u on u.id = m.user_id and u.deleted_at is null
               join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
                and r.deleted_at is null
               join identity.role_permissions rp on rp.business_id = m.business_id
                and rp.role_id = m.role_id and rp.permission_key = 'business.manage'
                and rp.deleted_at is null
              where m.business_id = l.id and m.user_id <> account_deletion.person
                and m.active and m.deleted_at is null) as closes,
           l.id in (select v.id from live v) as is_member
      from listed l
  ), answered as (
    select s.id, s.name, s.closes,
           coalesce((select jsonb_agg(jsonb_build_object(
                              'tech_id', t.tech_id,
                              'tech_name', identity.member_name(s.id, t.tech_id),
                              'balance_cents', t.cents) order by t.tech_id)
                       from ledger.tech_balances(s.id) t
                      where s.is_member and t.cents <> 0
                        and (s.closes or t.tech_id = account_deletion.person)),
                    '[]'::jsonb) as balances,
           (select count(*)::int from jobs.jobs j
             where j.business_id = s.id and (s.closes or j.tech_id = account_deletion.person)
               and j.status in ('on_the_way', 'arrived') and j.deleted_at is null) as started_jobs
      from shown s
  )
  select jsonb_build_object(
    'can_delete', coalesce(bool_and(a.balances = '[]'::jsonb and a.started_jobs = 0), true),
    'businesses', coalesce(jsonb_agg(jsonb_build_object(
                    'business_id', a.id, 'name', a.name, 'closes', a.closes,
                    'balances', a.balances, 'started_jobs', a.started_jobs)
                  order by a.name, a.id), '[]'::jsonb))
    from answered a
$$;

revoke execute on function identity.account_deletion(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- The caller's own account deletion read (getAccountDeletion). Only jovi_api runs it.
create function identity.my_account_deletion() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  return identity.account_deletion(auth.uid());
end
$$;

revoke execute on function identity.my_account_deletion()
  from public, anon, authenticated, service_role;
grant execute on function identity.my_account_deletion() to jovi_api;

-- The caller deletes their own account (deleteMyAccount), in one transaction.
-- Answers {outcome: 'deleted', deleted_at, closed_business_ids} | {outcome: 'open_balance'} |
-- {outcome: 'started_job'}. Refusals write nothing. A retry answers the first delete.
create function identity.delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  now_at timestamptz := now();
  person identity.users;
  reading jsonb;
  kept_phones text[];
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
    update identity.businesses b set deleted_at = now_at where b.id = business;
    -- Ids only (ADR 0011).
    perform audit.record(business, caller, 'business.close', 'identity.businesses', business,
                         null, null, null);
    -- Same lock order for each member before the session rule.
    perform 1 from identity.memberships m
     where m.user_id in (select o.user_id from identity.memberships o
                          where o.business_id = business and o.user_id <> caller)
     order by m.id for update;
    perform identity.end_sessions_if_no_business(o.user_id)
       from (select distinct m.user_id from identity.memberships m
              where m.business_id = business and m.user_id <> caller) o;
  end loop;

  -- Read before an erase step clears it: every invite to the person's phone is scrubbed below.
  -- A B232 erase may have cleared the user's phone already, so the invites they used count too.
  select coalesce(array_agg(distinct p.phone), '{}') into kept_phones
    from (select person.phone as phone
          union all
          select i.phone from identity.invites i where i.used_by = caller) p
   where p.phone is not null;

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

  -- Identity, everywhere. The row stays: money, jobs and audit point at it. Each step writes
  -- only when something is left, so a retry writes nothing.
  if person.id is null then
    insert into identity.users (id, deleted_at) values (caller, now_at);
  else
    update identity.users u
       set deleted_at = coalesce(u.deleted_at, now_at), name = null, phone = null, username = null
     where u.id = caller
       and (u.deleted_at is null or u.name is not null or u.phone is not null
            or u.username is not null);
  end if;
  -- Every invite to the person, any business and state (used, replaced, canceled, or open from
  -- a business they never joined): no name or phone stays and none stays open.
  update identity.invites i
     set name = null, phone = null,
         deleted_at = case when i.used_at is null then coalesce(i.deleted_at, now_at) else i.deleted_at end
   where (i.used_by = caller or i.phone = any (kept_phones))
     and (i.name is not null or i.phone is not null);
  delete from identity.user_logins l where l.user_id = caller;
  delete from identity.email_codes c where c.user_id = caller;
  update auth.users a set phone = null, phone_confirmed_at = null
   where a.id = caller and (a.phone is not null or a.phone_confirmed_at is not null);
  delete from auth.identities i where i.user_id = caller and i.provider = 'phone';
  delete from auth.sessions s where s.user_id = caller;
  delete from auth.refresh_tokens t where t.user_id = caller::text;
  delete from jobs.saved_filters f where f.user_id = caller;
  delete from messaging.settings s where s.user_id = caller;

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

revoke execute on function identity.delete_my_account()
  from public, anon, authenticated, service_role;
grant execute on function identity.delete_my_account() to jovi_api;

-- An invite to a deleted account keeps no name or phone; an open invite still needs both.
alter table identity.invites alter column name drop not null, alter column phone drop not null;
alter table identity.invites add constraint invites_open_has_contact check (
  used_at is not null or deleted_at is not null or (name is not null and phone is not null))
  not valid;

-- An account delete of a person with no business has no business_id (as the own-login changes
-- of B37). Validated in 20261222130100.
alter table audit.log drop constraint log_business_or_own_login;
alter table audit.log add constraint log_business_or_own_login check (
  business_id is not null
  or (action in ('identity.users.username_change', 'identity.user_logins.password_change',
                 'identity.user_logins.email_change', 'identity.user_logins.password_reset',
                 'account.delete')
      and actor_user_id = row_id and before is null and after is null
      and changed_columns = '{}')) not valid;
