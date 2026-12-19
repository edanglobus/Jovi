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
       and j.status not in ('done', 'canceled'))
$$;

-- Door for customers (B61): clears the personal details of every job of the customer (ADR 0011:
-- address, notes, custom fields), soft-deleted jobs too. address is not null, so it gets a fixed
-- marker; custom_fields is not null, so it gets {}. customers.erase calls it only when no job is
-- open, so these are done or canceled jobs: lock_closed_money and check_status_move don't watch
-- these columns. One update per job, so the audit trigger writes one row with them "changed".
-- Granted to no one.
create function jobs.erase_customer_details(business uuid, customer uuid) returns void
language sql security definer set search_path = '' as $$
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}'
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields) is distinct from ('erased', null, '{}'::jsonb)
$$;

-- Door for customers: the ids of every job of the customer, soft-deleted ones too, so the erase
-- can find stored answers that hold them. Granted to no one.
create function jobs.customer_job_ids(business uuid, customer uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(j.id), '{}') from jobs.jobs j
   where j.business_id = customer_job_ids.business and j.customer_id = customer_job_ids.customer
$$;

-- Door for customers: a money route's stored answer (kept 24 h) holds the job as answered, with
-- its address, notes and custom fields. Sets to null every answer of the business that holds any
-- of the ids anywhere, so every answer shape is covered. Scrub, not delete: a null answer makes
-- claim_idempotency_key answer reused, so a replay runs nothing (409). A deleted key would make
-- the replay a new send, and a correct amount would run again. B68's cleanup deletes the row
-- later. Each update writes its audit row with the answer "changed". Granted to no one.
create function platform.forget_answers(business uuid, ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update platform.idempotency_keys k
     set answer = null
   where k.business_id = forget_answers.business
     and k.answer is not null
     and exists (select 1 from unnest(forget_answers.ids) i
                  where k.answer::text like '%"' || i::text || '"%')
$$;

comment on column platform.idempotency_keys.answer is
  'Null inside the transaction that claimed the key, or after platform.forget_answers erased it';

-- Erases a customer's phone, name and last address for good, and their jobs' address, notes and
-- custom fields and the stored answers that hold them; the row, job count, jobs and ledger stay.
-- Needs customer.erase. Refused while a job is open: the tech on the way needs the contact.
-- Sending it again answers the first erase and writes nothing. Answers {outcome}:
-- erased {id, business_id, erased_at} | has_open_job | not_found.
create function customers.erase(business uuid, customer uuid) returns jsonb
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

  -- One update, so the audit trigger writes one row with the personal values masked. A customer
  -- deleted before keeps that time: deleted_at is when they left the live lists, and erasedAt is
  -- read from it.
  update customers.customers c
     set phone = null, name = null, last_address = null, deleted_at = coalesce(c.deleted_at, now())
   where c.id = erase.customer and c.business_id = erase.business
  returning * into customer_row;
  perform jobs.erase_customer_details(erase.business, erase.customer);
  perform platform.forget_answers(erase.business,
                                  jobs.customer_job_ids(erase.business, erase.customer) || erase.customer);
  return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                            'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
end
$$;

revoke execute on function jobs.customer_has_open_job(uuid, uuid),
  jobs.erase_customer_details(uuid, uuid), jobs.customer_job_ids(uuid, uuid),
  platform.forget_answers(uuid, uuid[]), customers.erase(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function customers.erase(uuid, uuid) to jovi_api;
