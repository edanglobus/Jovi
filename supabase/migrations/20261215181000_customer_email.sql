-- Optional customer email at create job and close (B124, ADR 0020 point 5, product spec F6).
-- Spec: agent-os/specs/2026-12-15-1700-customer-email

-- The API checks the full shape (contract); the database keeps it sane: trimmed, lower case,
-- one @ with text on both sides. Added `not valid` so it takes no long lock on a full table;
-- 20261215181100 validates it in its own migration (lock-safety rule).
alter table customers.customers add column email text;
alter table customers.customers
  add constraint customers_email_check
    check (email = lower(btrim(email)) and length(email) between 3 and 254
           and email ~ '^[^@]+@[^@]+$') not valid;
-- Personal (ADR 0011): the audit log writes "changed", never the address.
insert into audit.columns (table_name, column_name, personal) values
  ('customers.customers', 'email', true);

-- Same answer as before, plus the email. Every reader (find by phone, by id, save for job) gets it.
create or replace function customers.answer(saved customers.customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'phone', saved.phone, 'name', saved.name, 'last_address', saved.last_address,
    'job_count', saved.job_count, 'email', saved.email)
$$;

-- Door of customers: sets the email of a live customer and answers customers.answer, or null
-- when there is no live customer. A null email changes nothing; the same email writes nothing.
-- Granted to no one; only jobs.save_customer_email calls it, after its own checks.
create function customers.set_email(business uuid, customer uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  select * into saved from customers.customers c
   where c.id = set_email.customer and c.business_id = set_email.business
     and c.deleted_at is null
     for update;
  if not found then
    return null;
  end if;
  if set_email.email is not null and saved.email is distinct from set_email.email then
    update customers.customers c set email = set_email.email
     where c.id = saved.id
    returning * into saved;
  end if;
  return customers.answer(saved);
end
$$;

-- Saves the email on the customer of a live job. Allowed to someone who creates jobs (the create
-- path) or who closed this job done, still closes jobs and is within 24 h of the close (the close
-- path, owner or tech; same window as a tech's customer details, TECH_CONTACT_HOURS).
-- Answers {outcome: saved, customer} to someone with customer.view, {outcome: saved} to anyone
-- else (a tech may not read the customer), or {outcome: not_found}.
create function jobs.save_customer_email(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
begin
  select * into saved from jobs.jobs j
   where j.id = save_customer_email.job and j.business_id = save_customer_email.business
     and j.deleted_at is null;
  if not (platform.can(save_customer_email.business, 'job.create')
          or (found and saved.status = 'done' and saved.closed_by = auth.uid()
              and saved.closed_at > now() - interval '24 hours'
              and platform.can(save_customer_email.business, 'job.close'))) then
    raise exception 'only someone who creates jobs or closed this job can save the email'
      using errcode = 'insufficient_privilege';
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  customer := customers.set_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if customer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(save_customer_email.business, 'customer.view') then
    return jsonb_build_object('outcome', 'saved');
  end if;
  return jsonb_build_object('outcome', 'saved', 'customer', customer);
end
$$;

-- Same as 20261215020200, and the email goes with the phone, name and last address, in the one
-- update, so its audit row shows email "changed" too.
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
  perform jobs.erase_customer_details(erase.business, erase.customer);
  perform platform.forget_answers(erase.business,
                                  jobs.customer_job_ids(erase.business, erase.customer) || erase.customer);
  return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                            'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
end
$$;

revoke execute on function customers.set_email(uuid, uuid, text),
  jobs.save_customer_email(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function jobs.save_customer_email(uuid, uuid, text) to jovi_api;
