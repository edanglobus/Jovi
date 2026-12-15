-- Who is unavailable in one business, for the owner's board and send picker (B149).
-- Spec: agent-os/specs/2026-12-15-0800-unavailable-mark
-- Answers {outcome: ok, tech_ids} (sorted) or {outcome: not_found} for a business the caller is
-- not in. Needs job.view_all (42501). Only active members who can still accept are listed.
create function dispatch.unavailable_techs(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  accepters uuid[];
begin
  if not (unavailable_techs.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(unavailable_techs.business, 'job.view_all') then
    raise exception 'only someone who sees all jobs can see who is unavailable'
      using errcode = 'insufficient_privilege';
  end if;
  accepters := identity.accepter_ids(unavailable_techs.business);
  return jsonb_build_object('outcome', 'ok', 'tech_ids', coalesce(
    (select jsonb_agg(a.tech_id order by a.tech_id)
       from dispatch.availability a
      where a.business_id = unavailable_techs.business and not a.available
        and a.tech_id = any (accepters)),
    '[]'::jsonb));
end
$$;

revoke execute on function dispatch.unavailable_techs(uuid) from public, anon, authenticated, service_role;
grant execute on function dispatch.unavailable_techs(uuid) to jovi_api;
