-- Per-key list helper for big tables, and a size cap on the access token (B40).
-- Spec: agent-os/specs/2026-12-14-1845-record-checks

-- The businesses where the caller's role holds the action, same rules as platform.can, as one
-- list. A policy asks `business_id = any ((select ...)::uuid[])`: Postgres runs it once per
-- query (an initplan), not once per row like can(). Token claims never count (ADR 0010).
create function platform.my_business_ids_with(permission_key text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.business_id), '{}')
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
    join identity.role_permissions rp
      on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
   where m.user_id = auth.uid()
     and m.active
     and m.deleted_at is null
     and rp.permission_key = my_business_ids_with.permission_key
$$;
revoke execute on function platform.my_business_ids_with(text) from public, anon;
grant execute on function platform.my_business_ids_with(text) to authenticated, service_role;

-- Same rows as before, with the list in place of can() per row. The big tables only: the small
-- identity tables keep can().
alter policy jobs_read on jobs.jobs
  using (deleted_at is null
         and business_id = any ((select platform.my_business_ids_with('job.view_all'))::uuid[]));

alter policy job_events_read on jobs.job_events
  using (business_id = any ((select platform.my_business_ids_with('job.view_all'))::uuid[])
         and exists (select 1 from jobs.jobs j
                      where j.id = job_events.job_id and j.business_id = job_events.business_id
                        and j.deleted_at is null));

alter policy job_parts_read on jobs.job_parts
  using (business_id = any ((select platform.my_business_ids_with('job.view_all'))::uuid[])
         and exists (select 1 from jobs.jobs j
                      where j.id = job_parts.job_id and j.business_id = job_parts.business_id
                        and j.deleted_at is null));

alter policy entries_read on ledger.entries
  using (business_id = any ((select platform.my_business_ids_with('balance.view_all'))::uuid[])
         or (tech_id = (select auth.uid())
             and business_id = any ((select platform.my_business_ids())::uuid[])));

alter policy settlements_read on ledger.settlements
  using (business_id = any ((select platform.my_business_ids_with('balance.view_all'))::uuid[])
         or (tech_id = (select auth.uid())
             and business_id = any ((select platform.my_business_ids())::uuid[])));

alter policy customers_read on customers.customers
  using (deleted_at is null
         and business_id = any ((select platform.my_business_ids_with('customer.view'))::uuid[]));

alter policy job_offers_read on dispatch.job_offers
  using ((tech_id = (select auth.uid())
          and business_id = any ((select platform.my_business_ids())::uuid[]))
         or business_id = any ((select platform.my_business_ids_with('job.assign'))::uuid[]));

-- Token: at most 20 businesses (oldest membership first), so the token can't outgrow a header.
-- 20 x (id + up to 17 keys) is about 7 KB. The newest memberships are left out, not an error:
-- the API answers 404 for them (deny by default) and the person can still sign in.
create or replace function identity.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb) - 'businesses' - 'business_id' - 'permissions';
begin
  return jsonb_build_object('claims', claims || jsonb_build_object('businesses', coalesce((
    select jsonb_object_agg(t.business_id, t.keys)
      from (
        select m.business_id, coalesce((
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
         limit 20) t), '{}'::jsonb)));
end
$$;
