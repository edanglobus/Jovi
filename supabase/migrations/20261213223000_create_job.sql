-- Create job (F1, B10): jobs with their customer saved by phone, and the open-job check.
-- Spec: agent-os/specs/2026-12-13-2230-create-job

-- A job's customer and job type must be in the job's own business, so the keys pair business_id.
alter table customers.customers add constraint customers_business_id_id unique (business_id, id);
alter table jobs.job_types add constraint job_types_business_id_id unique (business_id, id);

create table jobs.jobs (
  -- Made on the device, so a retried send finds the saved job.
  id uuid primary key,
  business_id uuid not null references identity.businesses (id),
  customer_id uuid not null,
  job_type_id uuid not null,
  -- Glossary statuses. Only new is set here; B14 moves a job along.
  status text not null default 'new'
    check (status in ('new', 'offered', 'accepted', 'on_the_way', 'arrived', 'done', 'canceled')),
  address text not null check (length(btrim(address)) between 1 and 300),
  -- Null means now.
  scheduled_at timestamptz,
  urgent boolean not null default false,
  quoted_price_cents integer check (quoted_price_cents >= 0),
  lead_source text check (lead_source in ('google', 'yelp', 'repeat', 'referral', 'other')),
  notes text check (length(btrim(notes)) between 1 and 1000),
  -- Values for the job type's fields; the API checks them against job_types.fields.
  custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object'),
  created_by uuid not null references identity.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (business_id, customer_id) references customers.customers (business_id, id),
  foreign key (business_id, job_type_id) references jobs.job_types (business_id, id)
);
create index jobs_business_created on jobs.jobs (business_id, created_at desc);
-- The open-job check reads a customer's live jobs.
create index jobs_customer_open on jobs.jobs (customer_id)
  where deleted_at is null and status not in ('done', 'canceled');

create trigger set_updated_at before update on jobs.jobs
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.jobs
  for each row execute function audit.capture_change();
-- ADR 0011: address, notes and custom fields (car details, gate codes) are personal.
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'id', false),
  ('jobs.jobs', 'business_id', false),
  ('jobs.jobs', 'customer_id', false),
  ('jobs.jobs', 'job_type_id', false),
  ('jobs.jobs', 'status', false),
  ('jobs.jobs', 'address', true),
  ('jobs.jobs', 'scheduled_at', false),
  ('jobs.jobs', 'urgent', false),
  ('jobs.jobs', 'quoted_price_cents', false),
  ('jobs.jobs', 'lead_source', false),
  ('jobs.jobs', 'notes', true),
  ('jobs.jobs', 'custom_fields', true),
  ('jobs.jobs', 'created_by', false),
  ('jobs.jobs', 'created_at', false),
  ('jobs.jobs', 'updated_at', false),
  ('jobs.jobs', 'deleted_at', false);

alter table jobs.jobs enable row level security;
grant select on jobs.jobs to authenticated;
grant select, insert, update, delete on jobs.jobs to service_role;
-- 8.6: the owner sees every job. A tech's own jobs come with offers (B13).
create policy jobs_read on jobs.jobs for select to authenticated
  using (deleted_at is null and (select platform.can(business_id, 'job.view_all')));

-- Customers' door for jobs (a module reads only its own tables): the live customer's id for a
-- phone, and a customer's answer by id. Not granted to anyone; only definer functions call them.
create function customers.id_for_phone(business uuid, customer_phone text) returns uuid
language sql stable set search_path = '' as $$
  select c.id from customers.customers c
   where c.business_id = id_for_phone.business and c.phone = id_for_phone.customer_phone
     and c.deleted_at is null
$$;

create function customers.answer_by_id(customer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select customers.answer(c) from customers.customers c
   where c.id = answer_by_id.customer and c.deleted_at is null
$$;

create function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'customer_id', saved.customer_id, 'job_type_id', saved.job_type_id, 'status', saved.status,
    'address', saved.address, 'scheduled_at', saved.scheduled_at, 'urgent', saved.urgent,
    'quoted_price_cents', saved.quoted_price_cents, 'lead_source', saved.lead_source,
    'notes', saved.notes, 'custom_fields', saved.custom_fields, 'created_at', saved.created_at)
$$;

-- The live job type's fields, for the API's custom field check. Needs job.create.
-- Answers {outcome: found, fields} or {outcome: not_found} (another business's or deleted).
create function jobs.job_type_for_job(business uuid, job_type uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  type_fields jsonb;
begin
  if not platform.can(job_type_for_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can read a job type for one'
      using errcode = 'insufficient_privilege';
  end if;
  select t.fields into type_fields from jobs.job_types t
   where t.id = job_type_for_job.job_type and t.business_id = job_type_for_job.business
     and t.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'fields', type_fields);
end
$$;

-- Creates a job (status new) and saves its customer, in one transaction. Needs job.create.
-- Answers {outcome, job, customer}: created | existing (the caller's own job with this id: nothing
-- changes, so the customer is counted once) | id_taken (any other job has the id) |
-- unknown_job_type | open_job_exists (send allow_open_job after the owner saw the warning).
-- What comes back follows the caller's actions, so job.create alone shows no one else's data:
-- the customer only with customer.view (else null), open job ids only with job.view_all.
create function jobs.create_job(
  new_id uuid, business uuid, customer_phone text, customer_name text, job_address text,
  job_type uuid, scheduled timestamptz, is_urgent boolean, quoted_cents integer, lead text,
  job_notes text, fields jsonb, allow_open_job boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
  open_ids jsonb;
  sees_customers boolean;
begin
  if not platform.can(create_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can create one'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers := platform.can(create_job.business, 'customer.view');
  -- Two sends with the same id wait here, so the second one answers existing.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from jobs.jobs j where j.id = new_id;
  if found then
    if saved.business_id <> create_job.business or saved.created_by is distinct from auth.uid()
       or saved.deleted_at is not null then
      return jsonb_build_object('outcome', 'id_taken');
    end if;
    customer := case when sees_customers then customers.answer_by_id(saved.customer_id) end;
    return jsonb_build_object('outcome', 'existing', 'job', jobs.job_answer(saved), 'customer', customer);
  end if;

  if not exists (select 1 from jobs.job_types t
                  where t.id = create_job.job_type and t.business_id = create_job.business
                    and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;

  if not allow_open_job then
    -- Two new jobs for one phone at once: the second waits and then sees the first.
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(create_job.business::text || create_job.customer_phone, 0));
    select jsonb_agg(j.id order by j.created_at) into open_ids from jobs.jobs j
     where j.customer_id = customers.id_for_phone(create_job.business, create_job.customer_phone)
       and j.business_id = create_job.business and j.deleted_at is null
       and j.status not in ('done', 'canceled');
    if open_ids is not null then
      return jsonb_build_object('outcome', 'open_job_exists', 'open_job_ids',
        case when platform.can(create_job.business, 'job.view_all') then open_ids else '[]'::jsonb end);
    end if;
  end if;

  customer := customers.save_for_job(create_job.business, create_job.customer_phone,
                                     create_job.customer_name, create_job.job_address);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, scheduled_at, urgent,
                         quoted_price_cents, lead_source, notes, custom_fields, created_by)
    values (new_id, create_job.business, (customer ->> 'id')::uuid, create_job.job_type,
            btrim(job_address), scheduled, is_urgent, quoted_cents, lead,
            nullif(btrim(job_notes), ''), fields, auth.uid())
    returning * into saved;
  return jsonb_build_object('outcome', 'created', 'job', jobs.job_answer(saved),
    'customer', case when sees_customers then customer end);
end
$$;

revoke execute on function customers.id_for_phone(uuid, text), customers.answer_by_id(uuid),
  jobs.job_answer(jobs.jobs), jobs.job_type_for_job(uuid, uuid),
  jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer, text, text,
                  jsonb, boolean)
  from public, anon, authenticated;
grant execute on function jobs.job_type_for_job(uuid, uuid),
  jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer, text, text,
                  jsonb, boolean)
  to jovi_api;
