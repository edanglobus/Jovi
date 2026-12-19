-- B230: erased customers are erased again after any restore (Edan on issue #189). A list of
-- erased customer ids (no personal data) and a re-erase step the restore runbook runs.
-- Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore

-- Ids and a time only, so it may sit in every backup forever. No foreign key: a restored copy
-- may be older than the customer row. Signal-like: no audit trigger, no soft delete.
create table platform.erased_customers (
  business_id uuid not null,
  customer_id uuid not null,
  erased_at timestamptz not null,
  primary key (business_id, customer_id)
);

-- No one reads it through the API: RLS on, no policy, no grant. Only definer functions and the
-- database owner (restore runbook) touch it.
alter table platform.erased_customers enable row level security;
revoke all on platform.erased_customers from public, anon, authenticated, service_role, jovi_api;

-- Append-only for every role, the owner too: an erase is never undone.
create function platform.refuse_erased_customer_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'platform.erased_customers is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on platform.erased_customers
  for each row execute function platform.refuse_erased_customer_change();
create trigger refuse_truncate before truncate on platform.erased_customers
  for each statement execute function platform.refuse_erased_customer_change();

-- Adds one erased customer; a second erase keeps the first time. Granted to no one.
create function platform.remember_erased(business uuid, customer uuid, at timestamptz) returns void
language sql security definer set search_path = '' as $$
  insert into platform.erased_customers (business_id, customer_id, erased_at)
  values (remember_erased.business, remember_erased.customer, remember_erased.at)
  on conflict do nothing
$$;

-- Customers erased before this change: phone gone and deleted_at set. Safe to run again.
create function platform.backfill_erased_customers() returns void
language sql security definer set search_path = '' as $$
  insert into platform.erased_customers (business_id, customer_id, erased_at)
  select c.business_id, c.id, c.deleted_at from customers.customers c
   where c.phone is null and c.deleted_at is not null
  on conflict do nothing
$$;

-- Same as 20261215181000, and the erase is listed in the same transaction.
create or replace function customers.erase(business uuid, customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  customer_row customers.customers;
begin
  if not platform.can(erase.business, 'customer.erase') then
    raise exception 'only someone who erases customers can erase one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into customer_row from customers.customers c
   where c.id = erase.customer and c.business_id = erase.business
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if customer_row.phone is null then
    return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                              'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
  end if;
  if jobs.customer_has_open_job(erase.business, erase.customer) then
    return jsonb_build_object('outcome', 'has_open_job');
  end if;

  update customers.customers c
     set phone = null, name = null, last_address = null, email = null,
         deleted_at = coalesce(c.deleted_at, now())
   where c.id = erase.customer and c.business_id = erase.business
  returning * into customer_row;
  perform platform.remember_erased(erase.business, erase.customer, now());
  perform jobs.erase_customer_details(erase.business, erase.customer);
  perform platform.forget_answers(erase.business,
                                  jobs.customer_job_ids(erase.business, erase.customer) || erase.customer);
  return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                            'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
end
$$;

-- Door of customers for platform.re_erase: erases a listed customer again in a restored copy.
-- No permission check (only the database owner runs it) and no open-job refusal (the erase was
-- already done). Answers true when the customer row still held personal data. A personal column
-- added later must join both this and customers.erase. Granted to no one.
create function customers.re_erase(business uuid, customer uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  changed boolean;
begin
  perform 1 from customers.customers c
   where c.id = re_erase.customer and c.business_id = re_erase.business
     for update;
  if not found then
    return false;
  end if;
  update customers.customers c
     set phone = null, name = null, last_address = null, email = null,
         deleted_at = coalesce(c.deleted_at, re_erase.at)
   where c.id = re_erase.customer and c.business_id = re_erase.business
     and (c.phone, c.name, c.email, c.last_address) is distinct from (null, null, null, null);
  changed := found;
  perform jobs.erase_customer_details(re_erase.business, re_erase.customer);
  perform platform.forget_answers(re_erase.business,
                                  jobs.customer_job_ids(re_erase.business, re_erase.customer) || re_erase.customer);
  return changed;
end
$$;

-- Restore runbook step: erases every listed customer again. Answers how many still held
-- personal data. Safe to run any number of times. Granted to no one: the database owner runs it.
create function platform.re_erase() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  listed platform.erased_customers;
  erased_again integer := 0;
begin
  for listed in select * from platform.erased_customers l order by l.erased_at, l.customer_id loop
    if customers.re_erase(listed.business_id, listed.customer_id, listed.erased_at) then
      erased_again := erased_again + 1;
    end if;
  end loop;
  return erased_again;
end
$$;

select platform.backfill_erased_customers();

revoke execute on function platform.remember_erased(uuid, uuid, timestamptz),
  platform.backfill_erased_customers(), customers.re_erase(uuid, uuid, timestamptz),
  platform.re_erase(), platform.refuse_erased_customer_change()
  from public, anon, authenticated, service_role, jovi_api;
