-- An email an office person typed doesn't read as a tech's once they left (B699). Functions only.
-- Spec: agent-os/specs/2026-12-26-1500-job-panel-refused

-- The role of the person's newest membership here, live or ended, has the action. For display only,
-- never a permission check: that is platform.person_can. Granted to no one.
create function identity.last_role_can(business uuid, person uuid, permission_key text)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1
      from (select m.role_id from identity.memberships m
             where m.business_id = last_role_can.business and m.user_id = last_role_can.person
             order by m.deleted_at is null desc, m.created_at desc, m.id desc
             limit 1) newest
      join identity.role_permissions rp
        on rp.business_id = last_role_can.business and rp.role_id = newest.role_id
       and rp.deleted_at is null
     where rp.permission_key = last_role_can.permission_key)
$$;

revoke execute on function identity.last_role_can(uuid, uuid, text)
  from public, anon, authenticated, jovi_api, service_role;

-- As 20261226140000, but it asks what their last role here could do, not what they can do now: who
-- left the office can do nothing. Grants kept by create or replace.
create or replace function customers.email_added_by(saved customers.customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('name', identity.member_name(saved.business_id, typed.by))
    from (select coalesce(jobs.email_filled_by(saved.business_id, saved.id, last.occurred_at),
                          last.actor_user_id) as by
            from (select l.actor_user_id, l.occurred_at from audit.log l
                   where l.business_id = saved.business_id and l.row_id = saved.id
                     and l.table_name = 'customers.customers' and 'email' = any (l.changed_columns)
                   order by l.occurred_at desc
                   limit 1) last) typed
   where saved.email is not null and typed.by is not null
     and not identity.last_role_can(saved.business_id, typed.by, 'job.create')
$$;
