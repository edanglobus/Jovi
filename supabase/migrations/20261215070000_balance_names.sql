-- Each balance row names its tech, so the owner's Balances list needs no member list (B89).
-- Spec: agent-os/specs/2026-12-15-0630-owner-balances
-- Same checks, rows and grants as 20261214070000_settlement.sql; only tech_name is new. The name
-- is the one the board and calendar use (identity.member_name): null once the person is deleted.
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
                         'balance_cents', t.cents)
                       order by t.tech_id)
        from (select e.tech_id,
                     coalesce(sum(e.cents) filter (where not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)), 0)::bigint as cents
                from ledger.entries e
               where e.business_id = balances.business
               group by e.tech_id) t), '[]');
  end if;
  return jsonb_build_array(jsonb_build_object(
    'tech_id', auth.uid(),
    'tech_name', identity.member_name(balances.business, auth.uid()),
    'balance_cents', coalesce((select sum(e.cents)::bigint from ledger.entries e
                                where e.business_id = balances.business
                                  and e.tech_id = auth.uid() and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)), 0)));
end
$$;
