-- B597: the saved tax rate for who prices jobs, so a tech's new estimate starts with it too.
-- Spec: agent-os/specs/2026-12-24-0643-phone-estimates. No table change.

-- Answers {outcome: 'found', tax_basis_points} or {outcome: 'not_found'}: the same for no such
-- business, a removed one and one the caller is not in. Needs job.close, checked live. The rest of
-- the business's details stay behind business.manage.
create function identity.business_tax_rate(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(business_tax_rate.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(business_tax_rate.business, 'job.close') then
    raise exception 'only someone who closes jobs can read the tax rate'
      using errcode = 'insufficient_privilege';
  end if;
  return (select jsonb_build_object('outcome', 'found', 'tax_basis_points', b.tax_basis_points)
            from identity.businesses b where b.id = business_tax_rate.business);
end
$$;

revoke execute on function identity.business_tax_rate(uuid)
  from public, anon, authenticated, service_role;
grant execute on function identity.business_tax_rate(uuid) to jovi_api;
