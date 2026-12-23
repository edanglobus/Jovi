-- Each balance row also says how many jobs are behind it since the last settle-up, and when that
-- was (B381), the same two facts as ledger.open_balances (Today, B375).
-- Spec: agent-os/specs/2026-12-23-1433-phone-money-v4
-- Same checks, rows and grants as 20261215070000_balance_names.sql; only jobs and settled_at are new.
create or replace function ledger.balances(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(balances.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read them'
      using errcode = 'insufficient_privilege';
  end if;
  if platform.can(balances.business, 'balance.view_all') then
    return coalesce((
      select jsonb_agg(jsonb_build_object(
                         'tech_id', t.tech_id,
                         'tech_name', identity.member_name(balances.business, t.tech_id),
                         'balance_cents', t.cents,
                         'jobs', t.jobs,
                         'settled_at', (select max(s.closed_at) from ledger.settlements s
                                         where s.business_id = balances.business
                                           and s.tech_id = t.tech_id))
                       order by t.tech_id)
        from (select e.tech_id,
                     coalesce(sum(e.cents) filter (where e.open), 0)::bigint as cents,
                     count(distinct e.job_id) filter (where e.open) as jobs
                from (select l.tech_id, l.job_id, l.cents,
                             not exists (select 1 from ledger.settlement_entries se
                                          where se.business_id = balances.business
                                            and se.entry_id = l.id) as open
                        from ledger.entries l
                       where l.business_id = balances.business) e
               group by e.tech_id) t), '[]');
  end if;
  return (
    select jsonb_build_array(jsonb_build_object(
             'tech_id', auth.uid(),
             'tech_name', identity.member_name(balances.business, auth.uid()),
             'balance_cents', coalesce(sum(e.cents), 0)::bigint,
             'jobs', count(distinct e.job_id),
             'settled_at', (select max(s.closed_at) from ledger.settlements s
                             where s.business_id = balances.business
                               and s.tech_id = auth.uid())))
      from ledger.entries e
     where e.business_id = balances.business
       and e.tech_id = auth.uid()
       and not exists (select 1 from ledger.settlement_entries se
                        where se.business_id = balances.business and se.entry_id = e.id));
end
$$;
