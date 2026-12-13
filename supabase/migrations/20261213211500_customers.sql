-- Customers (F1, F8, B09): one customer per phone per business, with the last address and the
-- job count that create job keeps. Spec: agent-os/specs/2026-12-13-2115-customers-lookup

create schema customers;
grant usage on schema customers to authenticated, service_role, jovi_api;
alter default privileges in schema customers revoke execute on functions from public;

create table customers.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  name text check (length(btrim(name)) between 1 and 80),
  last_address text check (length(btrim(last_address)) between 1 and 300),
  -- Jobs saved for this customer; only save_for_job changes it. A retry must not count twice:
  -- create job (B10) calls it once, in the transaction that inserts the job.
  job_count integer not null default 0 check (job_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- E.164 is the key (F1): "(555) 123-4567" and "5551234567" are one customer.
create unique index customers_business_phone on customers.customers (business_id, phone)
  where deleted_at is null;

create trigger set_updated_at before update on customers.customers
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on customers.customers
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('customers.customers', 'id', false),
  ('customers.customers', 'business_id', false),
  ('customers.customers', 'phone', true),
  ('customers.customers', 'name', true),
  ('customers.customers', 'last_address', true),
  ('customers.customers', 'job_count', false),
  ('customers.customers', 'created_at', false),
  ('customers.customers', 'updated_at', false),
  ('customers.customers', 'deleted_at', false);

alter table customers.customers enable row level security;
grant select on customers.customers to authenticated;
grant select, insert, update, delete on customers.customers to service_role;
-- 8.6: customer details beyond a tech's own active job need customer.view (the owner has it).
-- can() alone on purpose: it already needs an active membership. A tech's own-job view is B25.
create policy customers_read on customers.customers for select to authenticated
  using (deleted_at is null and (select platform.can(business_id, 'customer.view')));

-- Finds or adds the customer for a new job and counts the job (canceled ones too). A blank name
-- or no address keeps the saved one.
-- Needs job.create. Only definer functions call it (create job, B10), never the API role.
create function customers.save_for_job(
  business uuid, customer_phone text, customer_name text, address text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(save_for_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can save a customer'
      using errcode = 'insufficient_privilege';
  end if;
  insert into customers.customers as c (business_id, phone, name, last_address, job_count)
    values (save_for_job.business, save_for_job.customer_phone,
            nullif(btrim(save_for_job.customer_name), ''), nullif(btrim(save_for_job.address), ''), 1)
    on conflict (business_id, phone) where deleted_at is null do update
      set name = coalesce(excluded.name, c.name),
          last_address = coalesce(excluded.last_address, c.last_address),
          job_count = c.job_count + 1
    returning * into saved;
  return customers.answer(saved);
end
$$;

-- Answers {outcome: found, ...customer} or {outcome: not_found}. Needs customer.view.
create function customers.find_by_phone(business uuid, customer_phone text) returns jsonb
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
  return jsonb_build_object('outcome', 'found') || customers.answer(saved);
end
$$;

create function customers.answer(saved customers.customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'phone', saved.phone, 'name', saved.name, 'last_address', saved.last_address,
    'job_count', saved.job_count)
$$;

revoke execute on function customers.save_for_job(uuid, text, text, text),
  customers.find_by_phone(uuid, text), customers.answer(customers.customers)
  from public, anon, authenticated;
grant execute on function customers.find_by_phone(uuid, text) to jovi_api;
