-- The tax rate a new estimate starts with (B487), in basis points: 825 is 8.25%. null: none saved.
-- Only a new estimate's form reads it. Nothing in jobs or documents does, so saved ones never change.
-- Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate

-- Adding the column takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- 20261224100100 validates the check.
alter table identity.businesses
  add column tax_basis_points integer,
  add constraint businesses_tax_basis_points_check check (tax_basis_points between 0 and 10000) not valid;

-- Business settings: not personal.
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'tax_basis_points', false);

-- As 20261224030000, plus tax_basis_points. create or replace keeps the grants (none).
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
      'address', saved.google_place_address) end,
    'settle_up_weekday', saved.settle_up_weekday,
    'trade', saved.trade, 'works_alone', saved.works_alone,
    'tax_basis_points', saved.tax_basis_points)
$$;

-- Dropped and made again in this one transaction. The new values have defaults, so the API version
-- still running can go on calling it with 11 values.
drop function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean);

-- As 20261224030000, plus new_tax_basis_points (null keeps the rate) and clear_tax_basis_points.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean, new_google_place jsonb, clear_google_place boolean,
  new_settle_up_weekday smallint, new_works_alone boolean default null,
  new_tax_basis_points integer default null, clear_tax_basis_points boolean default false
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
  if new_tax_basis_points not between 0 and 10000 then
    return jsonb_build_object('outcome', 'invalid_tax_rate');
  end if;

  wanted := saved;
  wanted.name := coalesce(btrim(new_name), saved.name);
  wanted.phone := case when clear_phone then null else coalesce(new_phone, saved.phone) end;
  wanted.time_zone := coalesce(new_time_zone, saved.time_zone);
  wanted.settle_up_weekday := coalesce(new_settle_up_weekday, saved.settle_up_weekday);
  wanted.works_alone := coalesce(new_works_alone, saved.works_alone);
  wanted.tax_basis_points := case when clear_tax_basis_points then null
    else coalesce(new_tax_basis_points, saved.tax_basis_points) end;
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
      wanted.google_place_address, wanted.settle_up_weekday, wanted.works_alone,
      wanted.tax_basis_points)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country, saved.google_place_id, saved.google_place_name,
      saved.google_place_address, saved.settle_up_weekday, saved.works_alone,
      saved.tax_basis_points) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country,
           google_place_id = wanted.google_place_id,
           google_place_name = wanted.google_place_name,
           google_place_address = wanted.google_place_address,
           settle_up_weekday = wanted.settle_up_weekday,
           works_alone = wanted.works_alone,
           tax_basis_points = wanted.tax_basis_points
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean)
  to jovi_api;
