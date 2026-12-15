-- Token business cap signal (B92). agent-os/specs/2026-12-14-2200-business-cap-signal
-- Same hook as record_checks, plus businesses_truncated: true when the person has more than 20
-- memberships that would go in the token. At or under the cap the claim is absent, so normal
-- tokens do not grow. Incoming businesses_truncated is dropped first: only memberships set it.
create or replace function identity.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb)
    - 'businesses' - 'business_id' - 'permissions' - 'businesses_truncated';
  rows_found int;
  businesses jsonb;
begin
  -- Read one row past the cap to know whether any were left out; build from the first 20.
  select count(*)::int,
         coalesce(jsonb_object_agg(t.business_id, t.keys) filter (where t.n <= 20), '{}'::jsonb)
    into rows_found, businesses
    from (
      select m.business_id,
             row_number() over (order by m.created_at, m.business_id) as n,
             coalesce((
               select jsonb_agg(rp.permission_key order by rp.permission_key)
                 from identity.role_permissions rp
                where rp.business_id = m.business_id
                  and rp.role_id = m.role_id
                  and rp.deleted_at is null), '[]'::jsonb) as keys
        from identity.memberships m
        join identity.businesses b on b.id = m.business_id and b.deleted_at is null
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
        join identity.users u on u.id = m.user_id and u.deleted_at is null
       where m.user_id = (event ->> 'user_id')::uuid
         and m.active
         and m.deleted_at is null
       order by m.created_at, m.business_id
       limit 21) t;

  claims := claims || jsonb_build_object('businesses', businesses);
  if rows_found > 20 then
    claims := claims || '{"businesses_truncated": true}'::jsonb;
  end if;
  return jsonb_build_object('claims', claims);
end
$$;
