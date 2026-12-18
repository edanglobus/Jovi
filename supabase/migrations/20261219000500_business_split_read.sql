-- B254: read the business default tech percent. Spec: agent-os/specs/2026-12-18-2010-default-share-read
-- Read pair of identity.set_business_split. Writes nothing, so no audit row.
create function identity.business_split(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved identity.businesses;
begin
  if not platform.can(business_split.business, 'team.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the team can read the default percent'
      using errcode = 'insufficient_privilege';
  end if;

  select * into saved from identity.businesses b
   where b.id = business_split.business and b.deleted_at is null;
  -- can() already refuses a removed business; only a removal racing this call gets here.
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  return jsonb_build_object('outcome', 'found', 'split', jsonb_build_object(
    'business_id', saved.id, 'default_tech_percent', saved.default_tech_percent));
end
$$;

revoke execute on function identity.business_split(uuid) from public, anon, authenticated;
grant execute on function identity.business_split(uuid) to jovi_api;
