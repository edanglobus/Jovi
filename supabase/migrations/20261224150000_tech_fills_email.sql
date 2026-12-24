-- B496: someone who can't create jobs fills an empty customer email, never changes a saved one.
-- Spec: agent-os/specs/2026-12-24-0620-customer-email-after-close

-- As 20261223230000, but only someone with job.create replaces a saved email.
create or replace function jobs.save_customer_email(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
  creates_jobs boolean := platform.can(save_customer_email.business, 'job.create');
  added_it boolean;
begin
  select * into saved from jobs.jobs j
   where j.id = save_customer_email.job and j.business_id = save_customer_email.business
     and j.deleted_at is null;
  if not (creates_jobs
          or (found and saved.status = 'done' and saved.closed_by = auth.uid()
              and saved.closed_at > now() - interval '24 hours'
              and platform.can(save_customer_email.business, 'job.close'))) then
    raise exception 'only someone who creates jobs or closed this job can save the email'
      using errcode = 'insufficient_privilege';
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  added_it := exists (select 1 from jobs.my_typed_contacts() t
                       where t.business_id = saved.business_id and t.job_id = saved.id);
  -- Else a tech could send every later email of the customer to themselves (B496), or change any
  -- customer's by adding a job (B435). The answer is the same either way: it must not tell that
  -- there was an email.
  if added_it or not creates_jobs then
    -- An undo of another add may be emptying the email right now, or an erase just took them.
    if not customers.lock_customer(saved.business_id, saved.customer_id) then
      return jsonb_build_object('outcome', 'not_found');
    end if;
    -- It counts as typed only on the caller's own add, never on one another tech added.
    -- Typed now, so after anything the owner saved: another add's undo may fill an empty email with it.
    if added_it then
      update jobs.tech_adds a
         set customer_email = save_customer_email.email,
             owner_saved = array_remove(a.owner_saved, 'email')
       where a.business_id = saved.business_id and a.job_id = saved.id
         and save_customer_email.email is not null;
    end if;
    perform customers.fill_email(saved.business_id, saved.customer_id, save_customer_email.email);
    perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
    return jsonb_build_object('outcome', 'saved');
  end if;
  customer := customers.set_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if customer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if not platform.can(save_customer_email.business, 'customer.view') then
    return jsonb_build_object('outcome', 'saved');
  end if;
  return jsonb_build_object('outcome', 'saved', 'customer', customer);
end
$$;
