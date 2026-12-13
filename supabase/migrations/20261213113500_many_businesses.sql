-- A person can be in many businesses; every check uses the record's business (ADR 0010, B34).
-- Spec: agent-os/specs/2026-12-13-1135-many-businesses

-- Businesses where the caller has an active membership, in a live business, with a live role
-- and a live user row. Read live, so a disabled membership drops that business at once.
-- Security definer: memberships' own policy calls this, and a policy that reads its own table
-- recurses. It returns only the caller's own businesses (auth.uid()) and takes no user id.
create function platform.my_business_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.business_id), '{}')
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = auth.uid()
     and m.active
     and m.deleted_at is null
$$;

-- True when the caller's role in that business holds the action. Token claims never count.
create function platform.can(business uuid, permission_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
      join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.role_permissions rp
        on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
     where m.user_id = auth.uid()
       and m.business_id = can.business
       and m.active
       and m.deleted_at is null
       and rp.permission_key = can.permission_key)
$$;

revoke execute on function platform.my_business_ids(), platform.can(uuid, text) from public, anon;
grant execute on function platform.my_business_ids(), platform.can(uuid, text)
  to authenticated, service_role;

-- Policies: a row passes when its business is one of the caller's (membership only); action
-- rules ask can() in the row's business.
drop policy businesses_read on identity.businesses;
create policy businesses_read on identity.businesses for select to authenticated
  using (id = any ((select platform.my_business_ids())::uuid[]) and deleted_at is null);

drop policy roles_read on identity.roles;
create policy roles_read on identity.roles for select to authenticated
  using (business_id = any ((select platform.my_business_ids())::uuid[]) and deleted_at is null);

drop policy role_permissions_read on identity.role_permissions;
create policy role_permissions_read on identity.role_permissions for select to authenticated
  using (business_id = any ((select platform.my_business_ids())::uuid[]) and deleted_at is null);

-- can() depends on the row, so it runs per row (no select wrapper). Fine for identity's small
-- tables; big tables need a per-key list helper run once (B40).
-- A tech sees only their own membership; whoever manages the team there sees all (8.6).
drop policy memberships_read on identity.memberships;
create policy memberships_read on identity.memberships for select to authenticated
  using (
    business_id = any ((select platform.my_business_ids())::uuid[])
    and deleted_at is null
    and (user_id = (select platform.current_user_id()) or platform.can(business_id, 'team.manage'))
  );

-- Through memberships_read: someone is visible when a membership of theirs is. A disabled
-- membership still shows the person to managers (their past jobs need the name, as in B03);
-- only a removed one hides them.
drop policy users_read on identity.users;
create policy users_read on identity.users for select to authenticated
  using (
    deleted_at is null
    and (
      id = (select platform.current_user_id())
      or exists (
        select 1 from identity.memberships m
        where m.user_id = users.id
          and m.deleted_at is null
          and platform.can(m.business_id, 'team.manage')
      )
    )
  );

-- The session business and token permissions are gone, so no policy can lean on them.
drop function platform.current_business_id();
drop function platform.has_permission(text);

-- Token: every active membership in a live business, with that role's actions. The API checks
-- actions with it (8.6); RLS does not trust it. Claims come only from memberships, never from
-- user_metadata, which the person can edit.
create or replace function identity.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb) - 'businesses' - 'business_id' - 'permissions';
begin
  return jsonb_build_object('claims', claims || jsonb_build_object('businesses', coalesce((
    select jsonb_object_agg(m.business_id, coalesce((
             select jsonb_agg(rp.permission_key order by rp.permission_key)
               from identity.role_permissions rp
              where rp.business_id = m.business_id
                and rp.role_id = m.role_id
                and rp.deleted_at is null), '[]'::jsonb))
      from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
      join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
      join identity.users u on u.id = m.user_id and u.deleted_at is null
     where m.user_id = (event ->> 'user_id')::uuid
       and m.active
       and m.deleted_at is null), '{}'::jsonb)));
end
$$;
