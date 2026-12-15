-- Read and change the business's name, phone and time zone (B113).
-- Spec: agent-os/specs/2026-12-14-2350-business-details
-- Both need business.manage in the business. A removed or unknown business answers not_found
-- (same for both, so it tells nothing); a live one without the action raises 42501. The API
-- checks the token first, so only a direct caller reaches the raise.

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
  return jsonb_build_object('outcome', 'found', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone));
end
$$;

-- null name or time zone keeps it; clear_phone sets the phone to null (new_phone is then ignored).
-- Answers {outcome: 'updated', business}, {outcome: 'not_found'} or {outcome: 'unknown_time_zone'}.
-- Same values again change nothing, so the audit log gets no empty row.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.businesses;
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

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if new_time_zone is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  update identity.businesses b
     set name = coalesce(btrim(new_name), b.name),
         phone = case when clear_phone then null else coalesce(new_phone, b.phone) end,
         time_zone = coalesce(new_time_zone, b.time_zone)
   where b.id = saved.id
     and (b.name, b.phone, b.time_zone) is distinct from (
       coalesce(btrim(new_name), b.name),
       case when clear_phone then null else coalesce(new_phone, b.phone) end,
       coalesce(new_time_zone, b.time_zone))
  returning * into saved;
  if not found then
    select * into saved from identity.businesses b where b.id = update_business.business;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone));
end
$$;

revoke execute on function identity.business_details(uuid),
  identity.update_business(uuid, text, text, boolean, text) from public, anon, authenticated;
grant execute on function identity.business_details(uuid),
  identity.update_business(uuid, text, text, boolean, text) to jovi_api;
