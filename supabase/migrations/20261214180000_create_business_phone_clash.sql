-- A phone another live person already holds answers phone_taken (409), not a raw key error (500).
-- Spec: agent-os/specs/2026-12-14-1800-db-call-limits (B51, PR 40 AI review)
-- Same function as 20261214141000. The check comes before the insert; the handler covers two
-- people racing for one number, so the unique index (users_phone_live) never reaches the caller.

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

  select * into person from identity.users u where u.id = caller;
  if found and person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    if exists (select 1 from identity.users u
                where u.phone = verified_phone and u.deleted_at is null and u.id <> caller) then
      return jsonb_build_object('outcome', 'phone_taken');
    end if;
    begin
      -- The same person creating two businesses at once: the first insert wins, both go on.
      insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
    exception when unique_violation then
      -- Someone else took the number between the check and the insert (only the phone index
      -- can raise this: the id clash is covered by on conflict).
      return jsonb_build_object('outcome', 'phone_taken');
    end;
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
