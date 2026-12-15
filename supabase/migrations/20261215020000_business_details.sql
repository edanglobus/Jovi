-- Read and change the business's name, phone, address and time zone (B113).
-- Spec: agent-os/specs/2026-12-14-2350-business-details
-- Both need business.manage in the business. A removed or unknown business answers not_found
-- (same for both, so it tells nothing); a live one without the action raises 42501. The API
-- checks the token first, so only a direct caller reaches the raise.

-- The postal address in parts (issue #171): receipts and the customer email footer (CAN-SPAM,
-- B125) show it. All parts set or none; the unit is optional.
alter table identity.businesses
  add column address_street text check (length(btrim(address_street)) between 1 and 200),
  add column address_unit text check (length(btrim(address_unit)) between 1 and 50),
  add column address_city text check (length(btrim(address_city)) between 1 and 100),
  add column address_region text check (length(btrim(address_region)) between 1 and 100),
  add column address_postal_code text
    check (length(btrim(address_postal_code)) between 1 and 20),
  add column address_country text check (address_country ~ '^[A-Z]{2}$'),
  add constraint businesses_address_whole check (
    num_nulls(address_street, address_city, address_region, address_postal_code,
              address_country) in (0, 5)
    and (address_unit is null or address_street is not null));

-- ADR 0011: an address is personal (the business's name and phone are too; an owner-operator's
-- address may be their home).
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'address_street', true),
  ('identity.businesses', 'address_unit', true),
  ('identity.businesses', 'address_city', true),
  ('identity.businesses', 'address_region', true),
  ('identity.businesses', 'address_postal_code', true),
  ('identity.businesses', 'address_country', true);

-- The answer both functions give: database names, the address as one object or null.
create function identity.business_details_json(saved identity.businesses) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone,
    'address', case when saved.address_street is null then null else jsonb_build_object(
      'street', saved.address_street, 'unit', saved.address_unit, 'city', saved.address_city,
      'region', saved.address_region, 'postal_code', saved.address_postal_code,
      'country', saved.address_country) end)
$$;

-- Answers {outcome: 'found', business} or {outcome: 'not_found'}.
create function identity.business_details(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved identity.businesses;
begin
  select * into saved from identity.businesses b
   where b.id = business_details.business and b.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(saved.id, 'business.manage') then
    raise exception 'only someone who manages the business can read its details'
      using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object('outcome', 'found', 'business', identity.business_details_json(saved));
end
$$;

-- null name, phone, time zone or address keeps it; clear_phone and clear_address set it to null
-- (the new value is then ignored). new_address: {street, unit, city, region, postal_code,
-- country}; parts are trimmed and a blank unit is null.
-- Answers {outcome: 'updated', business}, or {outcome: 'not_found' | 'unknown_time_zone' |
-- 'invalid_name' | 'invalid_address'}. Same values again change nothing, so the audit log gets
-- no empty row.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.businesses;
  wanted identity.businesses;
begin
  select * into saved from identity.businesses b
   where b.id = update_business.business and b.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(saved.id, 'business.manage') then
    raise exception 'only someone who manages the business can change its details'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks these too; here a direct caller gets an outcome, not a raw check error.
  if new_name is not null and length(btrim(new_name)) not between 1 and 80 then
    return jsonb_build_object('outcome', 'invalid_name');
  end if;
  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if new_time_zone is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  wanted := saved;
  wanted.name := coalesce(btrim(new_name), saved.name);
  wanted.phone := case when clear_phone then null else coalesce(new_phone, saved.phone) end;
  wanted.time_zone := coalesce(new_time_zone, saved.time_zone);
  if clear_address then
    wanted.address_street := null;
    wanted.address_unit := null;
    wanted.address_city := null;
    wanted.address_region := null;
    wanted.address_postal_code := null;
    wanted.address_country := null;
  elsif new_address is not null then
    wanted.address_street := nullif(btrim(new_address ->> 'street'), '');
    wanted.address_unit := nullif(btrim(new_address ->> 'unit'), '');
    wanted.address_city := nullif(btrim(new_address ->> 'city'), '');
    wanted.address_region := nullif(btrim(new_address ->> 'region'), '');
    wanted.address_postal_code := nullif(btrim(new_address ->> 'postal_code'), '');
    wanted.address_country := new_address ->> 'country';
    if num_nulls(wanted.address_street, wanted.address_city, wanted.address_region,
                 wanted.address_postal_code, wanted.address_country) > 0
       or length(wanted.address_street) > 200 or coalesce(length(wanted.address_unit), 0) > 50
       or length(wanted.address_city) > 100 or length(wanted.address_region) > 100
       or length(wanted.address_postal_code) > 20 or wanted.address_country !~ '^[A-Z]{2}$' then
      return jsonb_build_object('outcome', 'invalid_address');
    end if;
  end if;

  if (wanted.name, wanted.phone, wanted.time_zone, wanted.address_street, wanted.address_unit,
      wanted.address_city, wanted.address_region, wanted.address_postal_code,
      wanted.address_country)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function identity.business_details_json(identity.businesses),
  identity.business_details(uuid),
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function identity.business_details(uuid),
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean) to jovi_api;
