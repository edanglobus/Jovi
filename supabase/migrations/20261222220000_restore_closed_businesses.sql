-- B386: a business closed by its sole owner's Delete my account (B323) comes back open in a copy
-- restored from before it; the replay closes it again (Edan on #642). B398: the replay answers its
-- counts apart.
-- Spec: agent-os/specs/2026-12-22-1806-restore-closed-businesses

-- Closed businesses: an id and a time only, so it may sit in every backup forever. No foreign key
-- (a restored copy may be older than the row). Signal-like: no audit trigger, no soft delete.
create table identity.closed_businesses (
  business_id uuid primary key,
  closed_at timestamptz not null
);

-- No one reads it through the API: RLS on, no policy, no grant. Only definers and the database
-- owner (restore runbook) touch it.
alter table identity.closed_businesses enable row level security;
revoke all on identity.closed_businesses from public, anon, authenticated, service_role, jovi_api;

-- Append-only for every role, the owner too.
create function identity.refuse_closed_business_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'identity.closed_businesses is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on identity.closed_businesses
  for each row execute function identity.refuse_closed_business_change();
create trigger refuse_truncate before truncate on identity.closed_businesses
  for each statement execute function identity.refuse_closed_business_change();

-- Businesses closed before this change: a business.close audit row names them. Safe to run again.
create function identity.backfill_closed_businesses() returns void
language sql security definer set search_path = '' as $$
  insert into identity.closed_businesses (business_id, closed_at)
  select b.id, b.deleted_at from identity.businesses b
   where b.deleted_at is not null
     and exists (select 1 from audit.log a where a.action = 'business.close' and a.row_id = b.id)
  on conflict do nothing
$$;

-- The close steps of a Delete my account (B323), moved out of delete_my_account, so the delete and
-- the replay run the same ones. Every member loses access at once (my_business_ids skips a closed
-- business), and their sessions end when no other live business is left. No actor in a replay.
-- Granted to no one: the caller decides that it closes.
create function identity.close_business(business uuid, actor uuid, at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update identity.businesses b set deleted_at = close_business.at
   where b.id = close_business.business;
  -- Ids only (ADR 0011).
  perform audit.record(close_business.business, close_business.actor, 'business.close',
                       'identity.businesses', close_business.business, null, null, null);
  -- All memberships of each member, by id (the B232 lock order), before the session rule.
  perform 1 from identity.memberships m
   where m.user_id in (select o.user_id from identity.memberships o
                        where o.business_id = close_business.business)
   order by m.id for update;
  perform identity.end_sessions_if_no_business(o.user_id)
     from (select distinct m.user_id from identity.memberships m
            where m.business_id = close_business.business
              and m.user_id is distinct from close_business.actor) o;
  insert into identity.closed_businesses (business_id, closed_at)
  values (close_business.business, close_business.at)
  on conflict do nothing;
end
$$;

-- Same function as 20261222180100, except the close steps run through identity.close_business.
create or replace function identity.delete_my_account() returns jsonb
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

  -- Identity, everywhere: the row stays (money, jobs and audit point at it). Every invite to the
  -- phones read above first, as the B232 erase may have cleared the user's phone since.
  perform identity.erase_invites_to(caller, kept_phones, now_at);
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

-- The last business rule of a member erase, for the live erase and the replay: no other membership
-- not removed (active or turned off) in a live business, as it was at `as_of`; 'infinity' is today.
-- A membership made after `as_of` counts too: the copy is then from after the erase, and the name
-- and login are the person's new ones. Granted to no one.
create function identity.is_last_business(business uuid, person uuid, as_of timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select not exists (
    select 1 from identity.memberships m
      join identity.businesses b on b.id = m.business_id
       and (b.deleted_at is null or b.deleted_at > is_last_business.as_of)
     where m.user_id = is_last_business.person and m.business_id <> is_last_business.business
       and (m.deleted_at is null or m.deleted_at > is_last_business.as_of))
$$;

-- Same function as 20261222160100, except the last business rule and open invites are read as of
-- `as_of`. The live erase leaves it out: now() is the start of the transaction, so a change that
-- committed while it waited for a lock can be newer than `at` and must count.
drop function identity.erase_member_data(uuid, uuid, timestamptz);
create function identity.erase_member_data(business uuid, person uuid, at timestamptz,
                                           as_of timestamptz default 'infinity')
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

  -- Not the last business: the other one still knows the person, identity stays.
  if identity.is_last_business(erase_member_data.business, erase_member_data.person,
                               erase_member_data.as_of) then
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

  insert into identity.erased_members (business_id, user_id, erased_at)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at)
  on conflict do nothing;
end
$$;

-- Same function as 20261222160100, except last business and open invites are read as they were at
-- the time of the erase.
create or replace function identity.re_erase_member(business uuid, person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  last_business boolean;
begin
  if not exists (select 1 from identity.users u where u.id = re_erase_member.person)
     or not exists (select 1 from identity.businesses b where b.id = re_erase_member.business)
     or exists (select 1 from identity.memberships m
                 where m.business_id = re_erase_member.business
                   and m.user_id = re_erase_member.person and m.created_at > re_erase_member.at) then
    return false;
  end if;

  -- The B232 lock order: all of the person's memberships, by id.
  perform 1 from identity.memberships m where m.user_id = re_erase_member.person
    order by m.id for update;

  last_business := identity.is_last_business(re_erase_member.business, re_erase_member.person,
                                             re_erase_member.at);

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
    or last_business and (
      exists (select 1 from identity.users u
               where u.id = re_erase_member.person
                 and (u.deleted_at is null or u.name is not null or u.phone is not null
                      or u.username is not null))
      or exists (select 1 from identity.user_logins l where l.user_id = re_erase_member.person)
      or exists (select 1 from auth.users a
                  where a.id = re_erase_member.person
                    and (a.phone is not null or a.phone_confirmed_at is not null))
      or exists (select 1 from auth.identities i
                  where i.user_id = re_erase_member.person and i.provider = 'phone'))) then
    return false;
  end if;

  perform identity.erase_member_data(re_erase_member.business, re_erase_member.person,
                                     re_erase_member.at, re_erase_member.at);
  return true;
end
$$;

-- Door of identity for platform.re_erase_counts: one listed close again in a restored copy. The
-- list decides, whoever owns the business in the copy: only a real close is listed. Not in the copy
-- or already closed: nothing is written. True when it closed. Granted to no one.
create function identity.re_close_business(business uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from identity.businesses b
                  where b.id = re_close_business.business and b.deleted_at is null) then
    return false;
  end if;
  perform identity.close_business(re_close_business.business, null, re_close_business.at);
  return true;
end
$$;

-- The replay of 20261222160100, with listed closes, and each count apart: customers first, then
-- accounts (a member erase clears the phone they need), then closes and member erases together in
-- time order, a close first at the same time, like the live delete: the last business rule of a
-- member erase reads which businesses are open. Safe to run any number of times. Granted to no one:
-- the database owner runs it.
create function platform.re_erase_counts(
  out customers integer, out members integer, out accounts integer, out businesses integer)
language plpgsql security definer set search_path = '' as $$
declare
  customer platform.erased_customers;
  account identity.deleted_accounts;
  step record;
begin
  customers := 0;
  members := 0;
  accounts := 0;
  businesses := 0;
  for customer in select * from platform.erased_customers l order by l.erased_at, l.customer_id loop
    if customers.re_erase(customer.business_id, customer.customer_id, customer.erased_at) then
      customers := customers + 1;
    end if;
  end loop;
  for account in select * from identity.deleted_accounts l order by l.deleted_at, l.user_id loop
    if identity.re_erase_account(account.user_id, account.deleted_at) then
      accounts := accounts + 1;
    end if;
  end loop;
  -- A close has no person: null first puts it before the erases of the same time.
  for step in
    select c.closed_at as at, c.business_id, null::uuid as user_id from identity.closed_businesses c
    union all
    select l.erased_at, l.business_id, l.user_id from identity.erased_members l
    order by at, user_id nulls first, business_id
  loop
    if step.user_id is null then
      if identity.re_close_business(step.business_id, step.at) then
        businesses := businesses + 1;
      end if;
    elsif identity.re_erase_member(step.business_id, step.user_id, step.at) then
      members := members + 1;
    end if;
  end loop;
end
$$;

-- How many of all kinds together.
create or replace function platform.re_erase() returns integer
language sql security definer set search_path = '' as $$
  select c.customers + c.members + c.accounts + c.businesses from platform.re_erase_counts() c
$$;

select identity.backfill_closed_businesses();

revoke execute on function identity.refuse_closed_business_change(),
  identity.backfill_closed_businesses(), identity.close_business(uuid, uuid, timestamptz),
  identity.is_last_business(uuid, uuid, timestamptz),
  identity.erase_member_data(uuid, uuid, timestamptz, timestamptz),
  identity.re_close_business(uuid, timestamptz), platform.re_erase_counts()
  from public, anon, authenticated, service_role, jovi_api;
