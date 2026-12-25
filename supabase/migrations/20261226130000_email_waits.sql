-- B525: a sent estimate or invoice says when its email waits for the next day, held back by the daily
-- cap or the provider's quota. A resend while it waits adds no second email.
-- Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- When the newest email may be tried again. Never set together with email_failed_at.
alter table jobs.estimates add column email_waits_until timestamptz;
alter table documents.invoices add column email_waits_until timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.estimates', 'email_waits_until', false),
  ('documents.invoices', 'email_waits_until', false);

-- As 20261224080000 and 20261223221000: the new mark alone does not move updated_at either.
drop trigger set_updated_at on jobs.estimates;
create trigger set_updated_at before update on jobs.estimates
  for each row when (
    (new.last_email_id, new.email_failed_at, new.emailed_inbox, new.email_waits_until)
      is not distinct from
      (old.last_email_id, old.email_failed_at, old.emailed_inbox, old.email_waits_until)
    or to_jsonb(new) - '{last_email_id,email_failed_at,emailed_inbox,email_waits_until}'::text[]
       <> to_jsonb(old) - '{last_email_id,email_failed_at,emailed_inbox,email_waits_until}'::text[])
  execute function platform.set_updated_at();
drop trigger set_updated_at on documents.invoices;
create trigger set_updated_at before update on documents.invoices
  for each row when (
    (new.email_failed_at, new.email_waits_until)
      is not distinct from (old.email_failed_at, old.email_waits_until)
    or to_jsonb(new) - '{email_failed_at,email_waits_until}'::text[]
       <> to_jsonb(old) - '{email_failed_at,email_waits_until}'::text[])
  execute function platform.set_updated_at();

-- As 20261223221000, and the new column may move.
create or replace function documents.keep_invoice_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  may_change text[] := array['updated_at', 'deleted_at', 'email_asked_at', 'last_email_id',
                              'email_failed_at', 'email_waits_until'];
begin
  if old.status = 'draft' then
    if tg_op = 'UPDATE' and new.status not in ('draft', 'sent', 'paid') then
      raise exception 'a draft can only be sent' using errcode = 'check_violation';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'a sent invoice is never deleted' using errcode = 'check_violation';
  end if;
  if old.status = 'sent' and new.status = 'paid' then
    may_change := may_change || array['status', 'paid_at', 'paid_by', 'payment_method'];
  elsif old.status = 'sent' and new.status = 'replaced' then
    may_change := may_change || array['status'];
  elsif old.status = 'paid' and new.status = 'sent'
        and new.paid_undone_by is not null and new.paid_undone_at >= old.paid_at
        and new.sent_paid_with is not distinct from documents.went_out_paid_with(old) then
    may_change := may_change || array['status', 'paid_at', 'paid_by', 'payment_method',
                                      'paid_undone_at', 'paid_undone_by', 'sent_paid_with'];
  end if;
  if num_nonnulls(new.customer_name, new.job_address, new.sent_to, new.note) = 0
     and documents.erasing() then
    may_change := may_change || array['customer_name', 'job_address', 'sent_to', 'note'];
  end if;
  if (to_jsonb(new) - may_change) <> (to_jsonb(old) - may_change) then
    raise exception 'a sent invoice is frozen: make a new version' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

-- What a person reads -----------------------------------------------------------------------------

-- As 20261224080000, plus email_waits_until. While it waits the email did not change: the next try
-- reads the saved one. With none saved nothing will go out, so it does not wait.
create or replace function jobs.estimate_email_state(saved jobs.estimates) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'email_failed_at', case when s.facts is not null then saved.email_failed_at end,
           'email_waits_until', case when w.waits and saved.email_waits_until > now()
                                     then saved.email_waits_until end,
           'email_changed', s.facts is not null and not w.waits and not messaging.still_sent_to(
             saved.business_id, (s.facts ->> 'customerId')::uuid, saved.emailed_inbox))
    from (select case when saved.status = 'sent' and f.facts ->> 'status' = 'sent'
                       and not exists (select 1 from jobs.my_typed_contacts() t
                                        where t.business_id = saved.business_id
                                          and t.job_id = saved.job_id)
                      then f.facts end as facts
            from (select jobs.estimate_for_customer(saved.business_id, saved.id) as facts) f) s
   cross join lateral (
      select s.facts is not null and saved.email_waits_until is not null
             and customers.email_of(saved.business_id, (s.facts ->> 'customerId')::uuid) is not null
             as waits) w
$$;

-- As 20261224001000, plus email_waits_until.
create or replace function documents.invoice_answer(saved documents.invoices, job jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id, 'status', saved.status,
    'estimate_number', saved.estimate_number,
    'from', case when saved.status = 'draft' then documents.business_now(saved.business_id)
                 else jsonb_build_object('name', saved.business_name, 'phone', saved.business_phone,
                                         'address', saved.business_address) end,
    'bill_to', case when s.shown and b.address is not null
                    then jsonb_build_object('name', b.name, 'address', b.address) end,
    'sent_to', case when platform.can(saved.business_id, 'job.view_all') then saved.sent_to end,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                           'unit_cents', l.unit_cents,
                                                           'total_cents', l.total_cents)
                                        order by l.position), '[]')
                from documents.invoice_lines l
               where l.business_id = saved.business_id and l.invoice_id = saved.id),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'note', case when s.shown then saved.note end,
    'created_at', saved.created_at, 'updated_at', saved.updated_at, 'sent_at', saved.sent_at,
    -- Never to a tech who added the job, whatever email they typed: a mark, or none after a bad
    -- address, would tell whether the business knew the customer (B435). Nor once replaced or erased:
    -- nothing is left to resend.
    'email_failed_at', case when s.marked then saved.email_failed_at end,
    -- Once the time has passed the email is being tried.
    'email_waits_until', case when s.marked and saved.email_waits_until > now()
                              then saved.email_waits_until end,
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method,
    -- The same rule as sent_as_paid in documents.resend_invoice.
    'went_out_paid', saved.status = 'sent' and saved.sent_paid_with is not null)
    from (select (invoice_answer.job ->> 'show_details')::boolean as shown,
                 saved.sent_to is not null and saved.status <> 'replaced'
                   and jsonb_typeof(invoice_answer.job -> 'typed') is distinct from 'object' as marked) s
   cross join lateral (
      select case when jsonb_typeof(invoice_answer.job -> 'typed') = 'object'
                  then invoice_answer.job -> 'typed' ->> 'name'
                  when saved.status = 'draft'
                  then customers.name_of(saved.business_id, (invoice_answer.job ->> 'customer_id')::uuid)
                  else saved.customer_name end as name,
             case when saved.status = 'draft' then invoice_answer.job ->> 'address'
                  else saved.job_address end as address) b
$$;

-- Resending ---------------------------------------------------------------------------------------

-- As 20261224080000, and while an email waits nothing is queued, also after the address changed.
create or replace function jobs.resend_estimate(business uuid, estimate_id uuid) returns jsonb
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
  -- The saved time, not the clock: until its next try ends, the waiting one is the email. The mark can't
  -- outlive it: each try clears it first, an event given up on settles it as failed, and one skipped
  -- before that is of an estimate the checks above refuse for good.
  if current.email_failed_at is null
     and (current.email_waits_until is not null
          or messaging.still_sent_to(job_row.business_id, job_row.customer_id, current.emailed_inbox)) then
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

-- As 20261223221000, and while an email waits nothing is queued.
create or replace function documents.resend_invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(resend_invoice.business, resend_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(resend_invoice.business, current.job_id, true);
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  current := documents.find_invoice(resend_invoice.business, resend_invoice.invoice_id);
  if current.status not in ('sent', 'paid') then
    return jsonb_build_object('outcome', 'invoice_' || current.status);
  end if;
  if current.status = 'sent' and current.sent_paid_with is not null then
    return jsonb_build_object('outcome', 'sent_as_paid');
  end if;
  -- The saved time, not the clock: until its next try ends, the waiting one is the email. But marked
  -- paid or undone since, it would say the wrong thing: a new one takes its place. The item is read
  -- too: times are those of a transaction's start, so a Mark paid that overlaps a resend can look
  -- older than it, and an item that is gone sends nothing.
  if current.email_waits_until is not null
     and coalesce(greatest(current.paid_at, current.paid_undone_at) <= current.email_asked_at, true)
     and exists (select 1 from platform.queue q
                  where q.business_id = current.business_id and q.kind = 'documents.email_invoice'
                    and q.state = 'waiting'
                    and q.payload ->> 'emailId' = current.last_email_id::text
                    and (q.payload ->> 'paid')::boolean = (current.status = 'paid')) then
    return jsonb_build_object('outcome', 'resent', 'invoice', documents.invoice_answer(current, job_now));
  end if;
  update documents.invoices i
     set email_asked_at = now(), email_failed_at = null, email_waits_until = null
   where i.id = current.id
  returning * into saved;
  perform documents.queue_invoice_email(saved);
  return jsonb_build_object('outcome', 'resent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- Sending -----------------------------------------------------------------------------------------

-- As 20261224080000, and the wait is over: this is its next try.
create or replace function jobs.claim_estimate_email(business uuid, estimate_id uuid, email_id uuid) returns jsonb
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
  update jobs.estimates e
     set emailed_inbox = coalesce(inbox, e.emailed_inbox), email_waits_until = null
   where e.id = current.id
     and (e.email_waits_until is not null
          or (inbox is not null and e.emailed_inbox is distinct from inbox));
  return jsonb_build_object('newest', true, 'email', email);
end
$$;

-- As 20261224080000, and a failed email waits no more.
create or replace function jobs.mark_estimate_email(business uuid, estimate_id uuid, email_id uuid, failed boolean)
returns uuid
language plpgsql set search_path = '' as $$
declare
  job uuid := (jobs.find_estimate(mark_estimate_email.business, mark_estimate_email.estimate_id, false)).job_id;
begin
  if mark_estimate_email.failed then
    perform jobs.lock_for_notice(mark_estimate_email.business, job);
  end if;
  update jobs.estimates e
     set email_failed_at = case when mark_estimate_email.failed then now() end,
         email_waits_until = null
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

-- As 20261223221000, and an email that went out or failed waits no more.
create or replace function documents.settle_invoice_email(business uuid, invoice_id uuid, email_id uuid, failed boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  if auth.uid() is not null then
    raise exception 'only the queue settles an invoice email' using errcode = 'insufficient_privilege';
  end if;
  job := (documents.find_invoice(settle_invoice_email.business, settle_invoice_email.invoice_id)).job_id;
  if settle_invoice_email.failed then
    perform jobs.lock_for_notice(settle_invoice_email.business, job);
  end if;
  update documents.invoices i
     set email_failed_at = case when settle_invoice_email.failed then now() end,
         email_waits_until = null
   where i.business_id = settle_invoice_email.business and i.id = settle_invoice_email.invoice_id
     and i.deleted_at is null
     and coalesce(i.last_email_id, settle_invoice_email.email_id) = settle_invoice_email.email_id
     and ((i.email_failed_at is null) = settle_invoice_email.failed or i.email_waits_until is not null)
     and (not settle_invoice_email.failed
          or (i.status in ('sent', 'paid') and i.sent_to is not null));
  if not found then
    return jsonb_build_object('outcome', 'unchanged');
  end if;
  if not settle_invoice_email.failed then
    return jsonb_build_object('outcome', 'cleared');
  end if;
  return jsonb_build_object(
    'outcome', 'failed',
    'notifications', messaging.notify_invoice_email_failed(settle_invoice_email.business, job));
end
$$;

-- As 20261223201000, plus newer_email: another was asked for since, so this one is not sent.
-- email_id has a default: the API version before this one calls with two, and is never told older.
drop function documents.invoice_to_email(uuid, uuid);
create function documents.invoice_to_email(business uuid, invoice_id uuid, email_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved documents.invoices;
begin
  if auth.uid() is not null then
    raise exception 'only the queue reads an invoice to email'
      using errcode = 'insufficient_privilege';
  end if;
  saved := documents.find_invoice(invoice_to_email.business, invoice_to_email.invoice_id);
  if saved.id is null or saved.status = 'draft'
     or identity.business_for_email(saved.business_id) is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if saved.sent_to is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'erased');
  end if;
  return jsonb_build_object('outcome', 'ready', 'invoice', jsonb_build_object(
    'number', saved.number,
    'replaced', saved.status = 'replaced',
    'newer_email', coalesce(saved.last_email_id <> invoice_to_email.email_id, false),
    -- An invoice sent before issued_on existed shows its send day in the zone of now.
    'issued_on', coalesce(saved.issued_on, (saved.sent_at at time zone (
      identity.business_for_receipt(saved.business_id) ->> 'timeZone'))::date),
    'sent_at', saved.sent_at,
    'sent_to', saved.sent_to,
    'business', jsonb_build_object('name', saved.business_name, 'phone', saved.business_phone,
                                   'address', saved.business_address),
    'customer_name', saved.customer_name,
    'job_address', saved.job_address,
    'lines', (select jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                  'unit_cents', l.unit_cents,
                                                  'total_cents', l.total_cents)
                               order by l.position)
                from documents.invoice_lines l
               where l.business_id = saved.business_id and l.invoice_id = saved.id),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'note', saved.note,
    'paid_with', documents.went_out_paid_with(saved)));
end
$$;

-- Holding back ------------------------------------------------------------------------------------

-- Door of jobs: saves until when the newest email of an estimate waits, and answers whether it did. An
-- older email, or one that failed, changes nothing. Granted to no one.
create function jobs.hold_estimate_email(business uuid, estimate_id uuid, email_id uuid, until timestamptz)
returns boolean
language plpgsql set search_path = '' as $$
begin
  update jobs.estimates e set email_waits_until = hold_estimate_email.until
   where e.business_id = hold_estimate_email.business and e.id = hold_estimate_email.estimate_id
     and e.deleted_at is null and e.status = 'sent' and e.email_failed_at is null
     and e.last_email_id is not distinct from hold_estimate_email.email_id;
  return found;
end
$$;

-- The listener could not send yet: the daily limit is reached. No caller (42501 with one). Safe to
-- repeat. `until` as platform.event_later. Answers {outcome: held} | {outcome: unchanged}.
create function messaging.hold_estimate_email(business uuid, estimate_id uuid, email_id uuid, until timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the listener holds an estimate email' using errcode = 'insufficient_privilege';
  end if;
  if hold_estimate_email.until is null or hold_estimate_email.until > now() + interval '25 hours' then
    raise exception 'hold_estimate_email: until must be at most 25 hours ahead' using errcode = '22023';
  end if;
  return jsonb_build_object('outcome', case when jobs.hold_estimate_email(
    hold_estimate_email.business, hold_estimate_email.estimate_id, hold_estimate_email.email_id,
    hold_estimate_email.until) then 'held' else 'unchanged' end);
end
$$;

-- The same for the newest email of an invoice, asked by the queue handler. Not once it is replaced or
-- erased. last_email_id is null on one queued before B451: then any of its emails counts.
create function documents.hold_invoice_email(business uuid, invoice_id uuid, email_id uuid, until timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the queue holds an invoice email' using errcode = 'insufficient_privilege';
  end if;
  if hold_invoice_email.until is null or hold_invoice_email.until > now() + interval '25 hours' then
    raise exception 'hold_invoice_email: until must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update documents.invoices i set email_waits_until = hold_invoice_email.until
   where i.business_id = hold_invoice_email.business and i.id = hold_invoice_email.invoice_id
     and i.deleted_at is null and i.status in ('sent', 'paid') and i.sent_to is not null
     and i.email_failed_at is null
     and coalesce(i.last_email_id, hold_invoice_email.email_id) = hold_invoice_email.email_id;
  return jsonb_build_object('outcome', case when found then 'held' else 'unchanged' end);
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function
  documents.invoice_to_email(uuid, uuid, uuid),
  documents.hold_invoice_email(uuid, uuid, uuid, timestamptz),
  messaging.hold_estimate_email(uuid, uuid, uuid, timestamptz),
  jobs.hold_estimate_email(uuid, uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function
  documents.invoice_to_email(uuid, uuid, uuid),
  documents.hold_invoice_email(uuid, uuid, uuid, timestamptz),
  messaging.hold_estimate_email(uuid, uuid, uuid, timestamptz)
  to jovi_api;
