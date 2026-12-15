-- Delete customer data on request (CCPA, product spec 8.6, B59).
-- Spec: agent-os/specs/2026-12-15-0059-customer-erase

-- A new action ----------------------------------------------------------------------------------

-- Only the owner erases a customer: 8.6 gives techs no customer rights beyond their own active
-- job. New businesses get it already: create_business gives the owner every catalog key.
insert into identity.permissions (key, description) values
  ('customer.erase', 'Erase a customer''s personal data on request (CCPA)');

-- Existing businesses: owners hold every action.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'customer.erase'
  from identity.roles r
 where r.key = 'owner' and r.deleted_at is null
on conflict do nothing;

-- Erased = deleted_at set and phone null. No new column, so audit.columns stays as it is.
alter table customers.customers alter column phone drop not null;
alter table customers.customers
  add constraint customers_phone_or_erased check (phone is not null or deleted_at is not null);

-- Door for customers: true when the customer has a job that is not done or canceled. Granted to
-- no one; only customers.erase calls it (a module reads only its own tables).
create function jobs.customer_has_open_job(business uuid, customer uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from jobs.jobs j
     where j.business_id = customer_has_open_job.business
       and j.customer_id = customer_has_open_job.customer
       and j.deleted_at is null
       and j.status in ('new', 'offered', 'accepted', 'on_the_way', 'arrived'))
$$;

-- Erases a customer's phone, name and last address for good; the row, job count, jobs and ledger
-- stay. Needs customer.erase. Refused while a job is open: the tech on the way needs the contact.
-- Sending it again answers the first erase and writes nothing. Answers {outcome}:
-- erased {id, business_id, erased_at} | has_open_job | not_found.
create function customers.erase(business uuid, customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current customers.customers;
begin
  if not platform.can(erase.business, 'customer.erase') then
    raise exception 'only someone who erases customers can erase one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from customers.customers c
   where c.id = erase.customer and c.business_id = erase.business
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.phone is null then
    return jsonb_build_object('outcome', 'erased', 'id', current.id,
                              'business_id', current.business_id, 'erased_at', current.deleted_at);
  end if;
  if jobs.customer_has_open_job(erase.business, erase.customer) then
    return jsonb_build_object('outcome', 'has_open_job');
  end if;

  -- One update, so the audit trigger writes one row with the personal values masked.
  update customers.customers c
     set phone = null, name = null, last_address = null, deleted_at = coalesce(c.deleted_at, now())
   where c.id = erase.customer
  returning * into current;
  return jsonb_build_object('outcome', 'erased', 'id', current.id,
                            'business_id', current.business_id, 'erased_at', current.deleted_at);
end
$$;

revoke execute on function jobs.customer_has_open_job(uuid, uuid), customers.erase(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function customers.erase(uuid, uuid) to jovi_api;
