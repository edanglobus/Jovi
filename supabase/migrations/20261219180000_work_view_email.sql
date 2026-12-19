-- B133: the work view also answers the customer's saved email, only on a job the caller created
-- (#310: the email is write-only; a tech never sees one another person saved).
-- Spec: agent-os/specs/2026-12-19-0425-customer-email-field

-- The saved email of a live customer of the business. Null when none. Only for definer code.
create function customers.email_by_id(business uuid, customer uuid) returns text
language sql stable set search_path = '' as $$
  select c.email from customers.customers c
   where c.id = email_by_id.customer and c.business_id = email_by_id.business
     and c.deleted_at is null
$$;

revoke execute on function customers.email_by_id(uuid, uuid) from public, anon, authenticated, jovi_api;

-- Same as 20261214152000, plus customer.email (null unless jobs.created_by is the caller).
create or replace function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
  saved_email text;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := customers.contact_by_id(mine.business_id, mine.customer_id);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.created_by = auth.uid() then
    saved_email := customers.email_by_id(mine.business_id, mine.customer_id);
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'customer', contact || jsonb_build_object('email', saved_email));
end
$$;

revoke execute on function jobs.work_view(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.work_view(uuid, uuid) to jovi_api;
