-- B533: an estimate link works only while the address it was mailed to is the customer's saved email.
-- The link carries the hash of that address; opening and answering compare it. No table changes.
-- Spec: agent-os/specs/2026-12-23-2046-estimate-link-email

-- The one rule. inbox: messaging.email_hash in hex, or null for a link mailed before this migration,
-- which works as before. No saved email is false. Granted to no one.
create function messaging.still_sent_to(business uuid, customer uuid, inbox text) returns boolean
language sql stable set search_path = '' as $$
  select still_sent_to.inbox is null
      or coalesce(still_sent_to.inbox = encode(messaging.email_hash(
           customers.email_of(still_sent_to.business, still_sent_to.customer)), 'hex'), false)
$$;
revoke execute on function messaging.still_sent_to(uuid, uuid, text)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261224000000, plus inbox for the link: from the same read as the address the email goes to.
-- It can be guessed back: personal data, never log it.
create or replace function messaging.estimate_email(business uuid, estimate_id uuid) returns jsonb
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
    'inbox', encode(messaging.email_hash(email), 'hex'),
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

-- The next two get a new last argument, so they are dropped and made again. It has a default: the API
-- version before this one calls without it, and still may while a deploy goes on.
drop function messaging.estimate_page(uuid, uuid);
drop function jobs.decide_estimate(uuid, uuid, text);

-- As 20261224000000, but closed too when the link went to another address than the saved one. The same
-- answer as an expired one, so a stranger can't tell why.
create function messaging.estimate_page(business uuid, estimate_id uuid, inbox text default null)
returns jsonb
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
  if facts ->> 'status' = 'closed'
     or not messaging.still_sent_to(estimate_page.business, customer, estimate_page.inbox) then
    return head || jsonb_build_object('outcome', 'closed');
  end if;
  return head || (facts - array['customerId', 'jobAddress']) || jsonb_build_object(
    'outcome', 'found',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.name_of(estimate_page.business, customer));
end
$$;

-- As 20261223000000, plus email_changed: the email was corrected after the page was read. Lock order:
-- job, estimate, customer.
create function jobs.decide_estimate(business uuid, estimate_id uuid, decision text,
                                     inbox text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates;
  job_row jobs.jobs;
  saved jobs.estimates;
begin
  if auth.uid() is not null then
    raise exception 'only the approve page decides an estimate' using errcode = 'insufficient_privilege';
  end if;
  if decide_estimate.decision is null or decide_estimate.decision not in ('approved', 'declined') then
    raise exception 'a decision is approved or declined' using errcode = 'invalid_parameter_value';
  end if;
  select e.* into current from jobs.estimates e
   where e.id = decide_estimate.estimate_id and e.business_id = decide_estimate.business
     and e.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select j.* into job_row from jobs.jobs j
   where j.business_id = current.business_id and j.id = current.job_id for update;
  select e.* into current from jobs.estimates e where e.id = current.id for update;
  if current.status in ('approved', 'declined') then
    if current.status = decide_estimate.decision then
      -- The answer shows the name and the price. Nothing is saved, so the customer is not locked.
      if not messaging.still_sent_to(job_row.business_id, job_row.customer_id, decide_estimate.inbox) then
        return jsonb_build_object('outcome', 'email_changed');
      end if;
      return jsonb_build_object('outcome', 'decided', 'estimate_id', current.id,
                                'decision', current.status, 'decided_at', current.decided_at);
    end if;
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  -- Another version approved: its total is the job's price already.
  if jobs.estimate_approved(current.business_id, current.job_id) then
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  if job_row.deleted_at is not null or job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'not_sent');
  end if;
  if current.status = 'replaced' then
    return jsonb_build_object('outcome', 'replaced');
  end if;
  if now() >= current.valid_until then
    return jsonb_build_object('outcome', 'expired');
  end if;
  -- Last, so the customer is held only for an answer that would be saved: a correction that is not
  -- committed yet is waited for, and one that comes later waits for this answer.
  if decide_estimate.inbox is not null then
    perform customers.lock_customer(job_row.business_id, job_row.customer_id);
    if not messaging.still_sent_to(job_row.business_id, job_row.customer_id, decide_estimate.inbox) then
      return jsonb_build_object('outcome', 'email_changed');
    end if;
  end if;
  saved := jobs.save_estimate_decision(current.id, decide_estimate.decision, 'email_link');
  return jsonb_build_object('outcome', 'decided', 'estimate_id', saved.id,
                            'decision', saved.status, 'decided_at', saved.decided_at);
end
$$;

revoke execute on function
  messaging.estimate_page(uuid, uuid, text), jobs.decide_estimate(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function
  messaging.estimate_page(uuid, uuid, text), jobs.decide_estimate(uuid, uuid, text, text)
  to jovi_api;
