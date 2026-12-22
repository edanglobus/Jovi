-- B441: Close week settles only the amount the person saw. When the live balance is another amount
-- the answer is 'balance_changed' and nothing is written. The third argument has a default, so the
-- running API's two-argument call keeps working. Dropped first: an overload would make that call
-- ambiguous. Same as 20261214070000 otherwise.
-- Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount

drop function ledger.close_settlement(uuid, uuid);
create function ledger.close_settlement(business uuid, tech uuid, seen_cents bigint default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  saved ledger.settlements;
  taken uuid[];
  total bigint;
begin
  if not platform.can(close_settlement.business, 'settlement.manage') then
    raise exception 'only someone who manages settlements can close a week'
      using errcode = 'insufficient_privilege';
  end if;
  perform ledger.lock_tech_week(close_settlement.business, close_settlement.tech);
  -- One read: the ids and the sum come from the same rows, after the lock.
  select array_agg(e.id), sum(e.cents)::bigint into taken, total
    from ledger.entries e
   where e.business_id = close_settlement.business and e.tech_id = close_settlement.tech
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id);
  if taken is null then
    return jsonb_build_object('outcome', 'nothing_to_settle');
  end if;
  if close_settlement.seen_cents is not null and close_settlement.seen_cents <> total then
    return jsonb_build_object('outcome', 'balance_changed');
  end if;
  insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count, closed_by)
  values (close_settlement.business, close_settlement.tech, total, cardinality(taken), auth.uid())
  returning * into saved;
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    select close_settlement.business, saved.id, t from unnest(taken) t;
  return jsonb_build_object('outcome', 'closed', 'settlement', ledger.settlement_answer(saved));
end
$$;

revoke execute on function ledger.close_settlement(uuid, uuid, bigint)
  from public, anon, authenticated, service_role;
grant execute on function ledger.close_settlement(uuid, uuid, bigint) to jovi_api;
