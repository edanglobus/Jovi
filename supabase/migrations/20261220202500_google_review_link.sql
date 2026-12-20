-- The business's Google review link (B295): the owner picks the business with Places in
-- Business details; the review email (B127) links straight to its Place ID.
-- Spec: agent-os/specs/2026-12-20-2025-google-review-link
-- The name and address are display text only, saved with the Place ID so the drawer shows the
-- pick without a paid Place Details call. The email uses only the Place ID.
alter table identity.businesses
  add column google_place_name text
    check (length(btrim(google_place_name)) between 1 and 200),
  add column google_place_address text
    check (length(btrim(google_place_address)) between 1 and 300),
  -- not valid first: rows saved since B127 have a Place ID but no name yet.
  add constraint businesses_google_place_whole check (
    (google_place_id is null) = (google_place_name is null)
    and (google_place_address is null or google_place_id is not null)) not valid;

-- Keep their review link: the business's own name stands in as the display name until the
-- owner picks the place again. Then every row passes and the check is made valid.
update identity.businesses
   set google_place_name = left(btrim(name), 200)
 where google_place_id is not null and google_place_name is null;

alter table identity.businesses validate constraint businesses_google_place_whole;

-- The API's live business.manage check before a paid Places search (B29): raises 42501 when the
-- caller can't manage this business now, even if their token still says so.
create function identity.check_business_manage(business uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(check_business_manage.business, 'business.manage') then
    raise exception 'only someone who manages the business can search Google for it'
      using errcode = 'insufficient_privilege';
  end if;
end;
$$;

revoke execute on function identity.check_business_manage(uuid) from public, anon, authenticated;
grant execute on function identity.check_business_manage(uuid) to jovi_api;

-- A public business listing, like google_place_id: not personal.
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'google_place_name', false),
  ('identity.businesses', 'google_place_address', false);

-- The answer both details functions give, now with google_place {place_id, name, address} or null.
create or replace function identity.business_details_json(saved identity.businesses) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone,
    'address', case when saved.address_street is null then null else jsonb_build_object(
      'street', saved.address_street, 'unit', saved.address_unit, 'city', saved.address_city,
      'region', saved.address_region, 'postal_code', saved.address_postal_code,
      'country', saved.address_country) end,
    'google_place', case when saved.google_place_id is null then null else jsonb_build_object(
      'place_id', saved.google_place_id, 'name', saved.google_place_name,
      'address', saved.google_place_address) end)
$$;

drop function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean);

-- null name, phone, time zone, address or google place keeps it; clear_phone, clear_address and
-- clear_google_place set it to null (the new value is then ignored). new_address: {street, unit,
-- city, region, postal_code, country}; parts are trimmed and a blank unit is null.
-- new_google_place: {place_id, name, address}; trimmed, a blank address is null.
-- Answers {outcome: 'updated', business}, or {outcome: 'not_found' | 'unknown_time_zone' |
-- 'invalid_name' | 'invalid_address' | 'invalid_google_place'}. Same values again change
-- nothing, so the audit log gets no empty row.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean, new_google_place jsonb, clear_google_place boolean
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
  if clear_google_place then
    wanted.google_place_id := null;
    wanted.google_place_name := null;
    wanted.google_place_address := null;
  elsif new_google_place is not null then
    wanted.google_place_id := new_google_place ->> 'place_id';
    wanted.google_place_name := nullif(btrim(new_google_place ->> 'name'), '');
    wanted.google_place_address := nullif(btrim(new_google_place ->> 'address'), '');
    if wanted.google_place_id is null or wanted.google_place_id !~ '^[A-Za-z0-9_-]{1,255}$'
       or wanted.google_place_name is null or length(wanted.google_place_name) > 200
       or coalesce(length(wanted.google_place_address), 0) > 300 then
      return jsonb_build_object('outcome', 'invalid_google_place');
    end if;
  end if;

  if (wanted.name, wanted.phone, wanted.time_zone, wanted.address_street, wanted.address_unit,
      wanted.address_city, wanted.address_region, wanted.address_postal_code,
      wanted.address_country, wanted.google_place_id, wanted.google_place_name,
      wanted.google_place_address)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country, saved.google_place_id, saved.google_place_name,
      saved.google_place_address) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country,
           google_place_id = wanted.google_place_id,
           google_place_name = wanted.google_place_name,
           google_place_address = wanted.google_place_address
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean)
  to jovi_api;
