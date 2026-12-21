-- Past member balance (B320): each past member row adds balance_cents, their open balance here,
-- the same sum as ledger.balances. Read only: no new table, column or index.
-- Spec: agent-os/specs/2026-12-21-1427-web-past-member-balance

-- Cross-module door: open balance per tech in one business (entries not in a settlement), as
-- ledger.balances. Granted to no one; identity.past_members runs it as the owner.
create function ledger.tech_balances(business uuid) returns table (tech_id uuid, cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.tech_id, coalesce(sum(e.cents), 0)::bigint
    from ledger.entries e
   where e.business_id = tech_balances.business
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
   group by e.tech_id
$$;

revoke execute on function ledger.tech_balances(uuid) from public, anon, authenticated, service_role;

-- Same checks, rows, order and grants as 20261221003000_past_members.sql; only balance_cents is
-- new: null when the caller lacks balance.view_all. Erased rows carry it too (erase keeps money).
create or replace function identity.past_members(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
  sees_balances boolean;
begin
  if not platform.can(past_members.business, 'team.erase') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who erases team members can list past members'
      using errcode = 'insufficient_privilege';
  end if;
  sees_balances := platform.can(past_members.business, 'balance.view_all');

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
           'left_at', p.left_at, 'jobs', coalesce(c.jobs, 0), 'erased_at', p.erased_at,
           'balance_cents', case when sees_balances then coalesce(b.cents, 0) end)
           order by p.left_at desc, p.user_id), '[]'::jsonb)
    into answer
    from past p
    left join identity.users u on u.id = p.user_id
    left join jobs.tech_job_counts(past_members.business) c on c.tech_id = p.user_id
    left join ledger.tech_balances(past_members.business) b on b.tech_id = p.user_id;
  return answer;
end
$$;

revoke execute on function identity.past_members(uuid) from public, anon, authenticated, service_role;
grant execute on function identity.past_members(uuid) to jovi_api;
