-- B333 and B517: a sent estimate is emailed with a link to a page where the customer approves or
-- declines it, and the office and the tech are told the answer. No table changes.
-- Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page

-- As 20261223221000, plus the customer's answers to an estimate.
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'job_added', 'invoice_email_failed', 'evening_summary',
    'estimate_approved', 'estimate_declined', 'new_device_login', 'export_ready')
$$;

-- Tells the answer to each job.view_all holder and the job's tech, once each, never the person who
-- marked it by hand, in the decision's own transaction. Holders of job.update_status are the active
-- members who work jobs, so a removed tech is not told. Answers how many were written. Granted to no
-- one: only jobs.save_estimate_decision calls it.
create function messaging.notify_estimate_decided(business uuid, job uuid, tech uuid, decision text,
                                                  decider uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  person uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  for person in
    select unnest(identity.permission_holder_ids(notify_estimate_decided.business, 'job.view_all'))
    union
    select t from unnest(identity.permission_holder_ids(notify_estimate_decided.business,
                                                        'job.update_status')) t
     where t = notify_estimate_decided.tech
  loop
    continue when person = notify_estimate_decided.decider;
    saved := messaging.record(notify_estimate_decided.business, person,
                              'estimate_' || notify_estimate_decided.decision,
                              notify_estimate_decided.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- As 20261223000000, plus the notices. Only for an API that sets jobs.emails_estimates (it sends the
-- estimate email and knows its notices): the version before this one fails to read the two new kinds,
-- and it keeps running while a deploy goes on or when one fails after the migrations. Without it the
-- decision is as before.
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
  if current_setting('jobs.emails_estimates', true) = 'on' then
    perform messaging.notify_estimate_decided(saved.business_id, saved.job_id,
      (select j.tech_id from jobs.jobs j where j.business_id = saved.business_id and j.id = saved.job_id),
      saved.status, saved.decided_by);
  end if;
  return saved;
end
$$;

-- As 20261223220000, plus no_business_address, and no_customer_email when no email is saved.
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
  -- Only for an API that sets jobs.emails_estimates: the one before does not know this refusal.
  if current_setting('jobs.emails_estimates', true) = 'on'
     and identity.business_for_email(send_estimate.business) ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  update jobs.estimates e set status = 'replaced'
   where e.business_id = send_estimate.business and e.id = current.previous_version_id
     and e.status = 'sent';
  update jobs.estimates e
     set status = 'sent', sent_at = now(),
         valid_until = now() + e.valid_days * interval '24 hours'
   where e.id = current.id
  returning * into saved;
  perform platform.add_event(send_estimate.business, 'EstimateSent', saved.sent_at,
                             jsonb_build_object('estimateId', saved.id));
  return jsonb_build_object('outcome', 'sent', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- A hash of the address a sent estimate goes to (the saved one, as messaging.estimate_email reads
-- it), so the address stays in the database. It can be guessed back: personal data, never log or
-- answer it. Same rights as the send. Null: not found, a draft, or no email.
create function jobs.estimate_inbox(business uuid, estimate_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(estimate_inbox.business, estimate_inbox.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(estimate_inbox.business, current.job_id, false);
begin
  if job_row.id is null or current.status = 'draft' then
    return null;
  end if;
  return encode(messaging.email_hash(customers.email_of(job_row.business_id, job_row.customer_id)), 'hex');
end
$$;

-- Door of jobs: a version as its customer may see it, or null (a draft, or it or its job deleted).
-- status: sent (can be decided now), approved, declined, or closed (expired, replaced, its job
-- closed before an answer, or answered over 30 days ago). Granted to no one.
create function jobs.estimate_for_customer(business uuid, estimate_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'status', case
             when e.status in ('approved', 'declined') and now() < e.decided_at + interval '30 days'
               then e.status
             when e.status = 'sent' and now() < e.valid_until and j.status not in ('done', 'canceled')
               then e.status
             else 'closed' end,
           'customerId', j.customer_id, 'jobAddress', j.address,
           'title', (select t.name from jobs.job_types t
                      where t.business_id = j.business_id and t.id = j.job_type_id),
           'number', e.number, 'validUntil', e.valid_until, 'decidedAt', e.decided_at,
           'lines', (select coalesce(jsonb_agg(jsonb_build_object(
                              'text', l.text, 'quantity', l.quantity, 'unitCents', l.unit_cents,
                              'totalCents', l.total_cents) order by l.position), '[]')
                       from jobs.estimate_lines l
                      where l.business_id = e.business_id and l.estimate_id = e.id),
           'taxBasisPoints', e.tax_basis_points, 'taxCents', e.tax_cents,
           'totalCents', e.total_cents, 'note', e.note)
    from jobs.estimates e
    join jobs.jobs j on j.business_id = e.business_id and j.id = e.job_id and j.deleted_at is null
   where e.business_id = estimate_for_customer.business and e.id = estimate_for_customer.estimate_id
     and e.deleted_at is null and e.status <> 'draft'
$$;

-- What the estimate email says, read when it is sent, with no caller (the EstimateSent listener).
-- Always the business's saved address and name: a tech who added the job may have typed others (B435).
create function messaging.estimate_email(business uuid, estimate_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(estimate_email.business);
  shown jsonb := identity.business_for_receipt(estimate_email.business);
  facts jsonb := jobs.estimate_for_customer(estimate_email.business, estimate_email.estimate_id);
  customer uuid := (facts ->> 'customerId')::uuid;
  email text := customers.email_of(estimate_email.business, customer);
begin
  if auth.uid() is not null then
    raise exception 'only the estimate listener reads the email' using errcode = 'insufficient_privilege';
  end if;
  if target is null or shown is null or facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if facts ->> 'status' <> 'sent' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_open');
  end if;
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = estimate_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'logoId', files.current_logo(estimate_email.business),
    'timeZone', shown ->> 'timeZone',
    'number', facts -> 'number',
    'customerName', customers.name_of(estimate_email.business, customer),
    'title', facts ->> 'title',
    'jobAddress', facts ->> 'jobAddress',
    'totalCents', facts -> 'totalCents',
    'validUntil', facts -> 'validUntil');
end
$$;

-- What the estimate page shows, with no caller, after the API opened the link token. Reads only.
-- Closed answers how to reach the business and nothing of the estimate.
create function messaging.estimate_page(business uuid, estimate_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shown jsonb := identity.business_for_receipt(estimate_page.business);
  address jsonb := identity.business_for_email(estimate_page.business) -> 'address';
  facts jsonb := jobs.estimate_for_customer(estimate_page.business, estimate_page.estimate_id);
  customer uuid := (facts ->> 'customerId')::uuid;
  head jsonb;
begin
  if auth.uid() is not null then
    raise exception 'only the estimate page reads it' using errcode = 'insufficient_privilege';
  end if;
  -- An erased customer has no contact: their old link says nothing, not even whose it was.
  if shown is null or facts is null
     or customers.contact_by_id(estimate_page.business, customer) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  head := jsonb_build_object(
    'business', jsonb_build_object('name', shown ->> 'name', 'phone', shown ->> 'phone',
                                   'city', address ->> 'city', 'region', address ->> 'region'),
    'logoId', files.current_logo(estimate_page.business));
  if facts ->> 'status' = 'closed' then
    return head || jsonb_build_object('outcome', 'closed');
  end if;
  return head || (facts - array['customerId', 'jobAddress']) || jsonb_build_object(
    'outcome', 'found',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.name_of(estimate_page.business, customer));
end
$$;

revoke execute on function
  messaging.notify_estimate_decided(uuid, uuid, uuid, text, uuid), jobs.estimate_inbox(uuid, uuid),
  jobs.estimate_for_customer(uuid, uuid), messaging.estimate_email(uuid, uuid),
  messaging.estimate_page(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  jobs.estimate_inbox(uuid, uuid), messaging.estimate_email(uuid, uuid), messaging.estimate_page(uuid, uuid)
  to jovi_api;
