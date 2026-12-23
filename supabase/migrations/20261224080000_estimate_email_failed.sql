-- B532: a sent estimate says when its email failed for good, or went to an address that is not the
-- customer's saved email any more. A failure tells the owner once; one resend cures both.
-- Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- last_email_id: the newest email asked for; only that one goes out and moves the mark. emailed_inbox:
-- messaging.email_hash in hex of the address last emailed. It can be guessed back: personal, never
-- logged or answered. Both null on an estimate sent before this shipped.
alter table jobs.estimates
  add column last_email_id uuid,
  add column email_failed_at timestamptz,
  add column emailed_inbox text;
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.estimates', 'last_email_id', false),
  ('jobs.estimates', 'email_failed_at', false),
  ('jobs.estimates', 'emailed_inbox', true);

-- As 20261222140000, but how an email went does not move updated_at: a mark set in the background
-- would make "mark approved" answer estimate_changed, and tell a tech what it hides from them (B435).
drop trigger set_updated_at on jobs.estimates;
create trigger set_updated_at before update on jobs.estimates
  for each row when (
    (new.last_email_id, new.email_failed_at, new.emailed_inbox)
      is not distinct from (old.last_email_id, old.email_failed_at, old.emailed_inbox)
    or to_jsonb(new) - '{last_email_id,email_failed_at,emailed_inbox}'::text[]
       <> to_jsonb(old) - '{last_email_id,email_failed_at,emailed_inbox}'::text[])
  execute function platform.set_updated_at();

-- As 20261224000000, plus estimate_email_failed.
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'job_added', 'invoice_email_failed',
    'estimate_email_failed', 'evening_summary', 'estimate_approved', 'estimate_declined', 'new_device_login', 'export_ready')
$$;

-- As 20261223213200, plus the hash of the address an estimate was emailed to.
create or replace function jobs.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.erasing', 'on', true);
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields, j.cancel_reason)
         is distinct from ('erased', null, '{}'::jsonb, null);
  -- Every estimate, also one with nothing to clear: only a write waits for jobs.claim_estimate_email,
  -- which may be saving the hash right now.
  update jobs.estimates e
     set note = null, emailed_inbox = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id;
  update jobs.estimate_lines l
     set text = 'erased'
    from jobs.estimates e
    join jobs.jobs j on j.business_id = e.business_id and j.id = e.job_id
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and l.business_id = e.business_id
     and l.estimate_id = e.id
     and l.text <> 'erased';
  perform pg_catalog.set_config('jobs.erasing', '', true);

  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and a.business_id = j.business_id
     and a.job_id = j.id
     and num_nonnulls(a.customer_name, a.customer_address, a.customer_email) > 0;

  update jobs.job_events e
     set lat = null, lng = null, accuracy_m = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.lat is not null;  -- a check keeps accuracy_m null without a point

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;

-- What an estimate shows of its email --------------------------------------------------------------

-- The hash of the customer's saved email, for emailed_inbox; null when there is none. Granted to no one.
create function jobs.email_inbox(business uuid, customer uuid) returns text
language sql stable set search_path = '' as $$
  select encode(messaging.email_hash(
           customers.email_of(email_inbox.business, email_inbox.customer)), 'hex')
$$;

-- The two marks as the caller may see them: only while the customer can still answer, and never to a
-- tech who added the job, as a mark would tell whether the business knew the customer (B435). Granted
-- to no one.
create function jobs.estimate_email_state(saved jobs.estimates) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'email_failed_at', case when s.facts is not null then saved.email_failed_at end,
           'email_changed', s.facts is not null and not messaging.still_sent_to(
             saved.business_id, (s.facts ->> 'customerId')::uuid, saved.emailed_inbox))
    from (select case when saved.status = 'sent' and f.facts ->> 'status' = 'sent'
                       and not exists (select 1 from jobs.my_typed_contacts() t
                                        where t.business_id = saved.business_id
                                          and t.job_id = saved.job_id)
                      then f.facts end as facts
            from (select jobs.estimate_for_customer(saved.business_id, saved.id) as facts) f) s
$$;

-- As 20261223000000, plus the two marks.
create or replace function jobs.estimate_answer(saved jobs.estimates, show_note boolean default true)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id,
    'status', case when saved.status = 'sent' and now() >= saved.valid_until then 'expired'
                   else saved.status end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                           'unit_cents', l.unit_cents,
                                                           'total_cents', l.total_cents)
                                        order by l.position)
                         from jobs.estimate_lines l
                        where l.business_id = saved.business_id and l.estimate_id = saved.id), '[]'),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'valid_days', saved.valid_days,
    'note', case when estimate_answer.show_note then saved.note end,
    'created_at', saved.created_at, 'updated_at', saved.updated_at,
    'sent_at', saved.sent_at, 'valid_until', saved.valid_until, 'decided_at', saved.decided_at,
    'decided_how', saved.decided_how, 'decided_by', saved.decided_by)
    || jobs.estimate_email_state(saved)
$$;

-- Sending ------------------------------------------------------------------------------------------

-- As 20261224000000, and it keeps which email this is and whom it is for.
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

-- Emails a sent estimate again, to the customer's saved email now. Only when a mark is there: else the
-- email is out or on its way, and nothing is queued. So no press, tab or person sends a second one to
-- the same address. Every refusal comes before that, so none tells a tech whether a mark is hidden.
-- Rights and lock order of the send.
create function jobs.resend_estimate(business uuid, estimate_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(resend_estimate.business, resend_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(resend_estimate.business, current.job_id, true);
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(resend_estimate.business, resend_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status in ('approved', 'declined')
     or jobs.estimate_approved(resend_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  if current.status in ('draft', 'replaced') then
    return jsonb_build_object('outcome', 'estimate_' || current.status);
  end if;
  if now() >= current.valid_until then
    return jsonb_build_object('outcome', 'estimate_expired');
  end if;
  -- The two refusals of the send, by its rules.
  if jobs.contact_seen(job_row) ->> 'email' is null
     or customers.email_of(job_row.business_id, job_row.customer_id) is null then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  if identity.business_for_email(resend_estimate.business) ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  if current.email_failed_at is null
     and messaging.still_sent_to(job_row.business_id, job_row.customer_id, current.emailed_inbox) then
    return jsonb_build_object('outcome', 'resent', 'estimate', jobs.estimate_answer(current));
  end if;
  update jobs.estimates e
     set last_email_id = platform.uuid_v7(), email_failed_at = null,
         emailed_inbox = jobs.email_inbox(job_row.business_id, job_row.customer_id)
   where e.id = current.id
  returning * into saved;
  perform platform.add_event(resend_estimate.business, 'EstimateSent', now(),
                             jsonb_build_object('estimateId', saved.id, 'emailId', saved.last_email_id));
  return jsonb_build_object('outcome', 'resent', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- The listener -------------------------------------------------------------------------------------

-- Door of jobs: {newest, email} for the email the listener is about to send. newest: false when another
-- was asked for since. Keeps whom it goes to, so a correction before the first try needs no resend.
-- The address is read under the estimate's lock: an erase clears the hash after this, never before.
-- email_id null (an event from before B532, or the API before this one) is always sent. Writes nothing
-- when the address is the same. Granted to no one.
create function jobs.claim_estimate_email(business uuid, estimate_id uuid, email_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(claim_estimate_email.business,
                                               claim_estimate_email.estimate_id, true);
  email text;
  inbox text;
begin
  if claim_estimate_email.email_id is distinct from current.last_email_id
     and claim_estimate_email.email_id is not null then
    return jsonb_build_object('newest', false);
  end if;
  select customers.email_of(j.business_id, j.customer_id) into email
    from jobs.jobs j
   where j.business_id = current.business_id and j.id = current.job_id;
  inbox := encode(messaging.email_hash(email), 'hex');
  update jobs.estimates e set emailed_inbox = inbox
   where e.id = current.id and inbox is not null and e.emailed_inbox is distinct from inbox;
  return jsonb_build_object('newest', true, 'email', email);
end
$$;

-- As 20261224020000, but only the newest email goes out. email_id has a default: the API version before
-- this one calls with two, and still may while a deploy goes on.
drop function messaging.estimate_email(uuid, uuid);
create function messaging.estimate_email(business uuid, estimate_id uuid, email_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(estimate_email.business);
  shown jsonb := identity.business_for_receipt(estimate_email.business);
  facts jsonb := jobs.estimate_for_customer(estimate_email.business, estimate_email.estimate_id);
  customer uuid := (facts ->> 'customerId')::uuid;
  claimed jsonb;
  email text;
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
  claimed := jobs.claim_estimate_email(estimate_email.business, estimate_email.estimate_id,
                                       estimate_email.email_id);
  if not (claimed ->> 'newest')::boolean then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'newer_email');
  end if;
  email := claimed ->> 'email';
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

-- Failed for good ----------------------------------------------------------------------------------

-- Only plans, as documents.plan_invoice_email_failed: it runs inside platform.event_failed, where an
-- error would leave the event waiting for ever. No platform.queue_kinds row, so no caller can add one
-- with platform.enqueue. Granted to no one.
create function messaging.plan_estimate_email_failed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into platform.queue (business_id, kind, payload)
  values (new.business_id, 'messaging.estimate_email_failed',
          jsonb_build_object('estimateId', new.payload -> 'estimateId', 'emailId', new.payload -> 'emailId'));
  return null;
end
$$;
create trigger plan_estimate_email_failed after update of state on platform.outbox
  for each row when (new.name = 'EstimateSent' and new.state = 'failed'
                     and old.state is distinct from new.state)
  execute function messaging.plan_estimate_email_failed();

-- Door of jobs: sets or clears the mark by how one email ended, and answers the job when that changed
-- something, else null. Only the newest email counts; email_id null only while the estimate has none.
-- A failure marks only an estimate the customer can still answer. The job's row is locked first, the
-- order of a resend, as a notice's foreign key will lock it. Granted to no one.
create function jobs.mark_estimate_email(business uuid, estimate_id uuid, email_id uuid, failed boolean)
returns uuid
language plpgsql set search_path = '' as $$
declare
  job uuid := (jobs.find_estimate(mark_estimate_email.business, mark_estimate_email.estimate_id, false)).job_id;
begin
  if mark_estimate_email.failed then
    perform jobs.lock_for_notice(mark_estimate_email.business, job);
  end if;
  update jobs.estimates e
     set email_failed_at = case when mark_estimate_email.failed then now() end
   where e.business_id = mark_estimate_email.business and e.id = mark_estimate_email.estimate_id
     and e.deleted_at is null
     and e.last_email_id is not distinct from mark_estimate_email.email_id
     and (e.email_failed_at is null) = mark_estimate_email.failed
     and (not mark_estimate_email.failed
          or (e.status = 'sent'
              and jobs.estimate_for_customer(e.business_id, e.id) ->> 'status' = 'sent'));
  return case when found then job end;
end
$$;

-- Tells each person who sees every job, also the one who sent it. Answers how many. Not safe to repeat:
-- settle_estimate_email calls it once per email. Granted to no one.
create function messaging.notify_estimate_email_failed(business uuid, job uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_estimate_email_failed.business, 'job.view_all') loop
    saved := messaging.record(notify_estimate_email_failed.business, holder, 'estimate_email_failed',
                              notify_estimate_email_failed.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- How one email of an estimate ended, asked by the listener and the queue with no caller (42501 with
-- one). Safe to repeat: only a change of the mark writes and tells. Answers
-- {outcome: failed, notifications: n} | {outcome: cleared} | {outcome: unchanged}.
create function messaging.settle_estimate_email(business uuid, estimate_id uuid, email_id uuid, failed boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  if auth.uid() is not null then
    raise exception 'only the listener and the queue settle an estimate email'
      using errcode = 'insufficient_privilege';
  end if;
  job := jobs.mark_estimate_email(settle_estimate_email.business, settle_estimate_email.estimate_id,
                                  settle_estimate_email.email_id, settle_estimate_email.failed);
  if job is null then
    return jsonb_build_object('outcome', 'unchanged');
  end if;
  if not settle_estimate_email.failed then
    return jsonb_build_object('outcome', 'cleared');
  end if;
  return jsonb_build_object(
    'outcome', 'failed',
    'notifications', messaging.notify_estimate_email_failed(settle_estimate_email.business, job));
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function
  jobs.email_inbox(uuid, uuid), jobs.estimate_email_state(jobs.estimates),
  jobs.resend_estimate(uuid, uuid), jobs.claim_estimate_email(uuid, uuid, uuid),
  jobs.mark_estimate_email(uuid, uuid, uuid, boolean), messaging.estimate_email(uuid, uuid, uuid),
  messaging.plan_estimate_email_failed(), messaging.notify_estimate_email_failed(uuid, uuid),
  messaging.settle_estimate_email(uuid, uuid, uuid, boolean)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  jobs.resend_estimate(uuid, uuid), messaging.estimate_email(uuid, uuid, uuid),
  messaging.settle_estimate_email(uuid, uuid, uuid, boolean)
  to jovi_api;
