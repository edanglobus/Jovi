-- Cap businesses owned per person (B48, B07 security review): one account can't fill the
-- database with businesses. Spec: agent-os/specs/2026-12-14-1410-business-create-limit
-- Same function as 20261214060000, plus the cap after the "same id again" answer.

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

  -- At most 5 live businesses owned per person (reversible autopilot pick; plans may change it,
  -- B86; the contract text names it too). The lock on the caller makes two creates at once count
  -- one after the other; its own key prefix keeps it apart from the id lock above. Needs read
  -- committed (the API's default), so the count sees the other create once it commits.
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
    -- The same person creating two businesses at once: the first insert wins, both go on.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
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
