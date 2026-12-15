-- Create job refuses a scheduled time more than 5 minutes in the past (B160).
-- Spec: agent-os/specs/2026-12-15-0724-past-schedule-refused
-- Replaces jobs.create_job from 20261213223000_create_job.sql; same signature, so grants stay.

-- Creates a job (status new) and saves its customer, in one transaction. Needs job.create.
-- Answers {outcome, job, customer}: created | existing (the caller's own job with this id: nothing
-- changes, so the customer is counted once) | id_taken (any other job has the id) |
-- scheduled_in_past (more than 5 minutes before now; nothing saved) | unknown_job_type |
-- open_job_exists (send allow_open_job after the owner saw the warning).
-- What comes back follows the caller's actions, so job.create alone shows no one else's data:
-- the customer only with customer.view (else null), open job ids only with job.view_all.
create or replace function jobs.create_job(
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

  -- After the replay check, so a retry of a saved job still answers existing. 5 minutes of grace
  -- for a slow phone clock or network (SCHEDULED_AT_GRACE_MINUTES).
  if scheduled < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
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
