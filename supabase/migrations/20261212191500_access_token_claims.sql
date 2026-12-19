-- Puts business_id and permissions into each access token (product-spec 8.6: permissions in JWT
-- claims). Supabase Auth calls this hook when it issues or refreshes a token.
-- Spec: agent-os/specs/2026-12-12-1915-auth-middleware

-- Claims come only from one active membership in a live business, never from user_metadata,
-- which the person can edit. With none or several (issue #19) the token gets no business, so
-- RLS and the API refuse every business action.
create function identity.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb) - 'business_id' - 'permissions';
  found_business uuid;
  found_role uuid;
  live_count int;
begin
  select count(*), min(m.business_id::text)::uuid, min(m.role_id::text)::uuid
    into live_count, found_business, found_role
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = (event ->> 'user_id')::uuid
     and m.active
     and m.deleted_at is null;

  if live_count = 1 then
    claims := claims || jsonb_build_object(
      'business_id', found_business,
      'permissions', coalesce((
        select jsonb_agg(rp.permission_key order by rp.permission_key)
          from identity.role_permissions rp
         where rp.business_id = found_business
           and rp.role_id = found_role
           and rp.deleted_at is null), '[]'::jsonb));
  end if;

  return jsonb_build_object('claims', claims);
end
$$;

-- Only Supabase Auth may run it (Supabase's advice for auth hooks).
revoke execute on function identity.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant usage on schema identity to supabase_auth_admin;
grant execute on function identity.custom_access_token_hook(jsonb) to supabase_auth_admin;
