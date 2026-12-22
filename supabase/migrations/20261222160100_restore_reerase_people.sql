-- B357: a restore from before an owner erase (B232) or a Delete my account (B323) brings the
-- person's data back; the replay erases it again, like B230 does for customers (Edan on #189).
-- Spec: agent-os/specs/2026-12-22-1601-restore-reerase-people

-- Deleted accounts: an id and a time only, so it may sit in every backup forever. No business_id
-- (a deleted account may have had none) and no foreign key (a restored copy may be older than the
-- row). Signal-like: no audit trigger, no soft delete.
create table identity.deleted_accounts (
  user_id uuid primary key,
  deleted_at timestamptz not null
);

-- No one reads it through the API: RLS on, no policy, no grant. Only definers and the database
-- owner (restore runbook) touch it.
alter table identity.deleted_accounts enable row level security;
revoke all on identity.deleted_accounts from public, anon, authenticated, service_role, jovi_api;

-- Append-only for every role, the owner too: a delete is never undone.
create function identity.refuse_deleted_account_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'identity.deleted_accounts is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on identity.deleted_accounts
  for each row execute function identity.refuse_deleted_account_change();
create trigger refuse_truncate before truncate on identity.deleted_accounts
  for each statement execute function identity.refuse_deleted_account_change();

-- Accounts deleted before this change: the row is deleted and an account.delete audit row names
-- it. Safe to run again.
create function identity.backfill_deleted_accounts() returns void
language sql security definer set search_path = '' as $$
  insert into identity.deleted_accounts (user_id, deleted_at)
  select u.id, u.deleted_at from identity.users u
   where u.deleted_at is not null
     and exists (select 1 from audit.log a where a.action = 'account.delete' and a.row_id = u.id)
  on conflict do nothing
$$;

-- Every invite to the person (used by them or sent to one of their phones), any business and
-- state: no name or phone stays and none stays open. True when one still held something.
create function identity.erase_invites_to(person uuid, phones text[], at timestamptz)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update identity.invites i
     set name = null, phone = null,
         deleted_at = case when i.used_at is null then coalesce(i.deleted_at, erase_invites_to.at)
                           else i.deleted_at end
   where (i.used_by = erase_invites_to.person or i.phone = any (erase_invites_to.phones))
     and (i.name is not null or i.phone is not null);
  return found;
end
$$;

-- The identity-wide steps of a Delete my account (B323), moved out of delete_my_account, so the
-- delete and the replay run the same steps. One change of behavior: it also deletes the person's
-- push tokens (the B73 trigger only does that when deleted_at is first set). Each step writes only when
-- something is left. No row: nothing changes. True when something personal was left. Granted to
-- no one: the caller holds the person's locks.
create function identity.erase_account_data(person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  phones text[];
  changed boolean := false;
  step integer;
begin
  -- Read before the user row loses its phone.
  select coalesce(array_agg(distinct p.phone), '{}') into phones
    from (select u.phone from identity.users u where u.id = erase_account_data.person
          union all
          select i.phone from identity.invites i where i.used_by = erase_account_data.person) p
   where p.phone is not null;

  update identity.users u
     set deleted_at = coalesce(u.deleted_at, erase_account_data.at), name = null, phone = null,
         username = null
   where u.id = erase_account_data.person
     and (u.deleted_at is null or u.name is not null or u.phone is not null
          or u.username is not null);
  changed := found;
  changed := identity.erase_invites_to(erase_account_data.person, phones, erase_account_data.at)
             or changed;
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

-- Same function as 20261222133000, except a replay of the same erase adds no second list row.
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
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at)
  on conflict do nothing;
end
$$;

-- Same function as 20261222130000, except the identity steps run through
-- identity.erase_account_data and the account is listed in identity.deleted_accounts.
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

  -- Identity, everywhere: the row stays (money, jobs and audit point at it). Every invite to the
  -- phones read above first, as the B232 erase may have cleared the user's phone since.
  if person.id is null then
    insert into identity.users (id, deleted_at) values (caller, now_at);
  end if;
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

-- Door of identity for platform.re_erase: one listed member erase again in a restored copy. No
-- permission check (only the database owner runs it) and no started-job refusal (the erase was
-- already done). Skipped when the person joined the business again after the erase (B284: new
-- data given on purpose). Writes nothing when the copy is already clean. True when it erased.
-- Granted to no one.
create function identity.re_erase_member(business uuid, person uuid, at timestamptz) returns boolean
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

  -- The same last business rule as erase_member_data.
  last_business := not exists (
    select 1 from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
     where m.user_id = re_erase_member.person and m.business_id <> re_erase_member.business
       and m.deleted_at is null);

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
                                     re_erase_member.at);
  return true;
end
$$;

-- Door of identity for platform.re_erase: one listed deleted account again in a restored copy:
-- the identity-wide steps, then the B232 steps in each business where the copy still has a live
-- membership. No refusal (the delete was already done). No row: nothing changes. True when
-- something personal was left. Granted to no one.
create function identity.re_erase_account(person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  changed boolean;
  business uuid;
begin
  if not exists (select 1 from identity.users u where u.id = re_erase_account.person) then
    return false;
  end if;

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

-- Same function as 20261219020000, and listed member erases and deleted accounts are erased
-- again too: customers first, then accounts, then member erases in time order (a person's
-- identity goes at their last business, like the live erase). Accounts go before members: a
-- delete lists a member erase in each business, and that erase clears the user's phone, which
-- the account step needs to find open invites to it from businesses the person never joined.
-- Answers how many still held personal data. Safe to run any number of times. Granted to no
-- one: the database owner runs it.
create or replace function platform.re_erase() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  customer platform.erased_customers;
  member identity.erased_members;
  account identity.deleted_accounts;
  erased_again integer := 0;
begin
  for customer in select * from platform.erased_customers l order by l.erased_at, l.customer_id loop
    if customers.re_erase(customer.business_id, customer.customer_id, customer.erased_at) then
      erased_again := erased_again + 1;
    end if;
  end loop;
  for account in select * from identity.deleted_accounts l order by l.deleted_at, l.user_id loop
    if identity.re_erase_account(account.user_id, account.deleted_at) then
      erased_again := erased_again + 1;
    end if;
  end loop;
  for member in
    select * from identity.erased_members l order by l.erased_at, l.business_id, l.user_id
  loop
    if identity.re_erase_member(member.business_id, member.user_id, member.erased_at) then
      erased_again := erased_again + 1;
    end if;
  end loop;
  return erased_again;
end
$$;

select identity.backfill_deleted_accounts();

revoke execute on function identity.refuse_deleted_account_change(),
  identity.backfill_deleted_accounts(), identity.erase_invites_to(uuid, text[], timestamptz),
  identity.erase_account_data(uuid, timestamptz), identity.re_erase_member(uuid, uuid, timestamptz),
  identity.re_erase_account(uuid, timestamptz), platform.re_erase()
  from public, anon, authenticated, service_role, jovi_api;
