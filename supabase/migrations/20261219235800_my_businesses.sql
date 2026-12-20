-- B80: the caller's businesses with names, for the New job business picker. No table change.
-- Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker

-- The same live rule as platform.my_business_ids (active membership, live business, role and
-- user), with each name and whether the caller's role is owner. Only the caller's own rows
-- (auth.uid()); takes no user id. A definer: jovi_api has no table grant (ADR 0014).
create function identity.my_businesses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'owner', r.key = 'owner')
                            order by b.name, b.id), '[]'::jsonb)
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = auth.uid()
     and m.active
     and m.deleted_at is null
$$;

revoke execute on function identity.my_businesses() from public, anon, authenticated, service_role;
grant execute on function identity.my_businesses() to jovi_api;
