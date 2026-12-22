-- First business lock (B363): a person with no identity.users row had nothing to lock, so
-- create_business and delete_my_account at the same time ended in a unique key error. Both now
-- insert the row (on conflict do nothing), then lock it, so they run one after the other.
-- Spec: agent-os/specs/2026-12-22-1801-first-business-lock
-- Copies of 20261222160000 (create_business) and 20261222160100 (delete_my_account), changed only
-- at the B363 comments. create or replace keeps the grants (jovi_api only).

create or replace function identity.create_business(
  new_id uuid, new_name text, new_time_zone text, new_tech_percent smallint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved identity.businesses;
  person identity.users;
  verified_phone text;
  owner_role uuid;
  tech_role uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  -- Two taps with the same id wait here, so the second one answers existing, not a key error.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from identity.businesses b where b.id = new_id;
  if found then
    if saved.deleted_at is null and exists (
         select 1 from identity.memberships m
           join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
          where m.business_id = new_id and m.user_id = caller and r.key = 'owner'
            and m.deleted_at is null and r.deleted_at is null) then
      return jsonb_build_object('outcome', 'existing', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- At most 5 live businesses owned per person (see 20261214141000 for why the lock and read committed).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('create_business:caller:' || caller::text, 0));
  if (select count(*) from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
        join identity.businesses b on b.id = m.business_id
       where m.user_id = caller and r.key = 'owner'
         and m.deleted_at is null and r.deleted_at is null and b.deleted_at is null) >= 5 then
    return jsonb_build_object('outcome', 'business_limit_reached');
  end if;

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  -- B356: held until commit, so a delete of this person either comes first (we see deleted_at)
  -- or waits and then closes the business made here.
  select * into person from identity.users u where u.id = caller for share;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    -- B363: a create or delete that made the row first is waited for here, then read again.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
    select * into person from identity.users u where u.id = caller for share;
  end if;
  if person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;

  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (new_id, btrim(new_name), new_time_zone, new_tech_percent)
    returning * into saved;
  insert into identity.roles (business_id, key, name) values (new_id, 'owner', 'Owner')
    returning id into owner_role;
  insert into identity.roles (business_id, key, name) values (new_id, 'technician', 'Technician')
    returning id into tech_role;
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs and sees
  -- their own balance.
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k
      from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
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
