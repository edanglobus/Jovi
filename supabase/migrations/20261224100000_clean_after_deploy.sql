-- B447, B529 and B538: drops what was kept only so an older API version could run next to a newer
-- database. No table, column or row changes.
-- Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy

-- Not called by the API since B407.
drop function jobs.stored_job_number(uuid, uuid);
-- The API calls the one with the purpose (B411).
drop function identity.email_send_counts(text, text, timestamptz, timestamptz);
-- The API calls the one with the person.
drop function identity.email_add_code(text, text, text, text, timestamptz, timestamptz);

-- The three below no longer read a setting of the API. An API that still sets one changes nothing.

-- As 20261223225000, and a paid invoice always adds paidMark {on, with}.
create or replace function documents.queue_invoice_email(saved documents.invoices) returns void
language sql set search_path = '' as $$
  with asked as (
    update documents.invoices i set last_email_id = platform.uuid_v7()
     where i.id = saved.id
    returning i.last_email_id
  )
  insert into platform.queue (business_id, kind, payload)
  select saved.business_id, 'documents.email_invoice',
         jsonb_build_object('invoiceId', saved.id, 'emailId', asked.last_email_id,
                            'paid', saved.status = 'paid',
                            'logoId', files.current_logo(saved.business_id))
         || case when saved.status = 'paid'
                 then jsonb_build_object('paidMark', jsonb_build_object(
                   -- Went out paid: the day on the saved PDF. One sent before issued_on existed has
                   -- none, and shows its send day (the same moment) in the zone of now, as
                   -- documents.invoice_to_email does.
                   'on', coalesce(case when saved.paid_at = saved.sent_at then saved.issued_on end,
                                  (saved.paid_at at time zone (
                                    identity.business_for_receipt(saved.business_id) ->> 'timeZone'))::date),
                   'with', saved.payment_method))
                 else '{}' end
    from asked
$$;

-- As 20261224000000, and the notices are always written.
create or replace function jobs.save_estimate_decision(estimate_id uuid, decision text, how text)
returns jobs.estimates
language plpgsql set search_path = '' as $$
declare
  saved jobs.estimates;
begin
  update jobs.estimates e
     set status = save_estimate_decision.decision, decided_at = now(),
         decided_how = save_estimate_decision.how, decided_by = auth.uid()
   where e.id = save_estimate_decision.estimate_id
  returning * into saved;
  if saved.status = 'approved' then
    update jobs.jobs j set quoted_price_cents = saved.total_cents::integer
     where j.business_id = saved.business_id and j.id = saved.job_id;
  end if;
  -- The link has no caller, so not platform.add_event (it needs a member).
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (saved.business_id, 'EstimateDecided',
          jsonb_build_object('estimateId', saved.id, 'decision', saved.status), saved.decided_at);
  perform messaging.notify_estimate_decided(saved.business_id, saved.job_id,
    (select j.tech_id from jobs.jobs j where j.business_id = saved.business_id and j.id = saved.job_id),
    saved.status, saved.decided_by);
  return saved;
end
$$;

-- As 20261224080000, and a business with no postal address always gets no_business_address.
create or replace function jobs.send_estimate(business uuid, estimate_id uuid,
                                   seen_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(send_estimate.business, current.job_id, true);
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'estimate_frozen');
  end if;
  if jobs.estimate_approved(send_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  if not exists (select 1 from jobs.estimate_lines l
                  where l.business_id = send_estimate.business and l.estimate_id = current.id) then
    return jsonb_build_object('outcome', 'no_lines');
  end if;
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if send_estimate.seen_at is not null
     and date_trunc('milliseconds', current.updated_at) is distinct from send_estimate.seen_at then
    return jsonb_build_object('outcome', 'estimate_changed');
  end if;
  -- Yes or no only: the address never leaves the database here (a tech never sees it, B124).
  -- On a job the caller added only an email they typed counts: a saved one would tell (B435).
  -- The email goes to the saved one, so it must be there too: the owner may have cleared it since.
  if jobs.contact_seen(job_row) ->> 'email' is null
     or customers.email_of(job_row.business_id, job_row.customer_id) is null then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  -- Every customer email needs the postal address (CAN-SPAM); without it the listener sends nothing.
  if identity.business_for_email(send_estimate.business) ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  update jobs.estimates e set status = 'replaced'
   where e.business_id = send_estimate.business and e.id = current.previous_version_id
     and e.status = 'sent';
  update jobs.estimates e
     set status = 'sent', sent_at = now(),
         valid_until = now() + e.valid_days * interval '24 hours',
         last_email_id = platform.uuid_v7(),
         emailed_inbox = jobs.email_inbox(job_row.business_id, job_row.customer_id)
   where e.id = current.id
  returning * into saved;
  perform platform.add_event(send_estimate.business, 'EstimateSent', saved.sent_at,
                             jsonb_build_object('estimateId', saved.id, 'emailId', saved.last_email_id));
  return jsonb_build_object('outcome', 'sent', 'estimate', jobs.estimate_answer(saved));
end
$$;
