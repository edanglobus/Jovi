-- Owner onboarding (F18, B07): create a business with its owner, roles and trade pack job types.
-- Spec: agent-os/specs/2026-12-13-1900-owner-onboarding

-- The API's own database role (8.6: a limited DB user, not the service role key). It runs only
-- the functions granted to it, as the caller whose token claims it sets per transaction.
-- nologin here: infra gives it a login and password on each hosted database (ADR 0014).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'jovi_api') then
    create role jovi_api nologin noinherit;
  end if;
end
$$;
grant usage on schema identity to jovi_api;

-- Jobs module. Job types are data per business, loaded from a trade pack (product-spec 8.5).
create schema jobs;
grant usage on schema jobs to authenticated, service_role, jovi_api;
alter default privileges in schema jobs revoke execute on functions from public;

create table jobs.job_types (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  key text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  name text not null check (length(btrim(name)) > 0),
  icon text not null,
  duration_minutes smallint not null check (duration_minutes between 5 and 1440),
  price_min_cents integer check (price_min_cents >= 0),
  price_max_cents integer check (price_max_cents >= 0),
  -- Custom field definitions (zod fieldDefinitionSchema); values go in jobs.custom_fields.
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array'),
  sort smallint not null default 0,
  -- The pack it came from; null for a type the owner adds.
  trade_pack text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (price_min_cents is null or price_max_cents is null or price_min_cents <= price_max_cents)
);
create unique index job_types_business_key on jobs.job_types (business_id, key) where deleted_at is null;

create trigger set_updated_at before update on jobs.job_types
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.job_types
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_types', 'id', false),
  ('jobs.job_types', 'business_id', false),
  ('jobs.job_types', 'key', false),
  ('jobs.job_types', 'name', false),
  ('jobs.job_types', 'icon', false),
  ('jobs.job_types', 'duration_minutes', false),
  ('jobs.job_types', 'price_min_cents', false),
  ('jobs.job_types', 'price_max_cents', false),
  ('jobs.job_types', 'fields', false),
  ('jobs.job_types', 'sort', false),
  ('jobs.job_types', 'trade_pack', false),
  ('jobs.job_types', 'created_at', false),
  ('jobs.job_types', 'updated_at', false),
  ('jobs.job_types', 'deleted_at', false);

alter table jobs.job_types enable row level security;
grant select on jobs.job_types to authenticated;
grant select, insert, update, delete on jobs.job_types to service_role;
-- Everyone in the business sees its job types: techs need them on offers and jobs.
create policy job_types_read on jobs.job_types for select to authenticated
  using (business_id = any ((select platform.my_business_ids())::uuid[]) and deleted_at is null);

-- Creates a business owned by the caller (auth.uid()), with owner and technician roles, and the
-- caller's identity user from their verified auth phone. Sending an id again as its owner
-- answers the saved business and changes nothing (the device retries with the same id).
-- Answers {outcome, business}: created | existing | id_taken | phone_not_verified |
-- unknown_time_zone. A removed person gets phone_not_verified: they come back only by restore.
create function identity.create_business(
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
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs.
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

-- Adds a pack's job types to a business; keys the business already has are skipped, so a retry
-- adds nothing twice. Answers the business's live job types. Needs business.manage there.
create function jobs.load_trade_pack(business uuid, pack_key text, job_types jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(load_trade_pack.business, 'business.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the business can load a trade pack'
      using errcode = 'insufficient_privilege';
  end if;

  insert into jobs.job_types (business_id, key, name, icon, duration_minutes, price_min_cents,
                              price_max_cents, fields, sort, trade_pack)
  select load_trade_pack.business, t ->> 'key', t ->> 'name', t ->> 'icon',
         (t ->> 'duration_minutes')::smallint, (t ->> 'price_min_cents')::integer,
         (t ->> 'price_max_cents')::integer, coalesce(t -> 'fields', '[]'), (e.ord - 1)::smallint,
         load_trade_pack.pack_key
    from jsonb_array_elements(load_trade_pack.job_types) with ordinality as e(t, ord)
  on conflict (business_id, key) where deleted_at is null do nothing;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', jt.id, 'key', jt.key, 'name', jt.name, 'icon', jt.icon,
             'duration_minutes', jt.duration_minutes, 'price_min_cents', jt.price_min_cents,
             'price_max_cents', jt.price_max_cents, 'fields', jt.fields) order by jt.sort, jt.key), '[]')
      from jobs.job_types jt
     where jt.business_id = load_trade_pack.business and jt.deleted_at is null);
end
$$;

-- The API checks 1-80 chars; the database keeps the upper bound too.
alter table identity.businesses add constraint businesses_name_length check (length(name) <= 80);

revoke execute on function identity.create_business(uuid, text, text, smallint),
  jobs.load_trade_pack(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function identity.create_business(uuid, text, text, smallint),
  jobs.load_trade_pack(uuid, text, jsonb) to jovi_api;
