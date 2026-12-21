-- Past members (B305): the techs who left a business on their own, so the owner can erase their
-- data there on request. Read only: no new table, column or index.
-- Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase

-- Cross-module door: jobs per tech in one business, any status, not deleted. Granted to no one;
-- identity.past_members runs it as the owner.
create function jobs.tech_job_counts(business uuid) returns table (tech_id uuid, jobs int)
language sql stable security definer set search_path = '' as $$
  select j.tech_id, count(*)::int
    from jobs.jobs j
   where j.business_id = tech_job_counts.business and j.tech_id is not null
     and j.deleted_at is null
   group by j.tech_id
$$;

revoke execute on function jobs.tech_job_counts(uuid) from public, anon, authenticated, service_role;

-- Answers a jsonb array, newest left first. A person is listed when their newest membership here
-- ended by leaving (not by an erase: erase_member ends a live membership at its own erased_at)
-- and its role does not manage the business (the erase refuses them). erased_at counts only
-- when it is at or after that membership began (B284: a rejoin makes a new person here).
create function identity.past_members(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(past_members.business, 'team.erase') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who erases team members can list past members'
      using errcode = 'insufficient_privilege';
  end if;

  with newest as (
    select distinct on (m.user_id) m.user_id, m.role_id, m.created_at, m.deleted_at
      from identity.memberships m
     where m.business_id = past_members.business
     order by m.user_id, m.created_at desc, m.id desc
  ), past as (
    select n.user_id, n.deleted_at as left_at,
           (select max(x.erased_at) from identity.erased_members x
             where x.business_id = past_members.business and x.user_id = n.user_id
               and x.erased_at >= n.created_at) as erased_at
      from newest n
     where n.deleted_at is not null
       and not exists (select 1 from identity.erased_members x
                        where x.business_id = past_members.business and x.user_id = n.user_id
                          and x.erased_at = n.deleted_at)
       and not exists (select 1 from identity.role_permissions rp
                        where rp.business_id = past_members.business and rp.role_id = n.role_id
                          and rp.permission_key = 'business.manage' and rp.deleted_at is null)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', p.user_id,
           'name', identity.member_name(past_members.business, p.user_id),
           'phone', case when p.erased_at is null then u.phone end,
           'left_at', p.left_at, 'jobs', coalesce(c.jobs, 0), 'erased_at', p.erased_at)
           order by p.left_at desc, p.user_id), '[]'::jsonb)
    into answer
    from past p
    left join identity.users u on u.id = p.user_id
    left join jobs.tech_job_counts(past_members.business) c on c.tech_id = p.user_id;
  return answer;
end
$$;

revoke execute on function identity.past_members(uuid) from public, anon, authenticated, service_role;
grant execute on function identity.past_members(uuid) to jovi_api;
