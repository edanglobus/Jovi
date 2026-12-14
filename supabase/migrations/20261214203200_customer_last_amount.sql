-- The customer chip shows the last done job's amount (B83).
-- Spec: agent-os/specs/2026-12-14-2032-customer-last-amount

-- Jobs' door to its own table: the amount of the customer's last done job in the business, or
-- null. Read live, so a corrected amount (B17) shows at once. Only customers.find_by_phone calls
-- it, after its own permission check, so no role may run it.
create function jobs.last_done_amount(business uuid, customer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select j.amount_cents
    from jobs.jobs j
   where j.business_id = last_done_amount.business
     and j.customer_id = last_done_amount.customer
     and j.status = 'done'
     and j.deleted_at is null
   order by j.closed_at desc nulls last, j.id desc
   limit 1
$$;
revoke execute on function jobs.last_done_amount(uuid, uuid) from public, anon, authenticated;

-- Serves last_done_amount: one index step per lookup, matching its filter and order.
create index jobs_customer_last_done on jobs.jobs
  (business_id, customer_id, closed_at desc nulls last, id desc)
  where status = 'done' and deleted_at is null;

-- Same checks and answer as before, plus last_job_amount_cents. Job amounts are guarded by
-- job.view_all, so a member with customer.view alone gets null. Grants are kept by replace.
create or replace function customers.find_by_phone(business uuid, customer_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(find_by_phone.business, 'customer.view') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who sees customers can look one up'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.business_id = find_by_phone.business and c.phone = find_by_phone.customer_phone
     and c.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved)
    || jsonb_build_object('last_job_amount_cents',
                          case when platform.can(saved.business_id, 'job.view_all')
                               then jobs.last_done_amount(saved.business_id, saved.id) end);
end
$$;
