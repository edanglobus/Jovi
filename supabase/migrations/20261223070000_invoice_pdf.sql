-- B410: a sent invoice becomes a PDF in the private bucket `invoices` and an email to the customer.
-- The send queues 'documents.email_invoice' (ids only) in its own transaction; the queue handler
-- reads the frozen row with documents.invoice_to_email, saves <business_id>/<invoice_id>.pdf with
-- the secret key (ADR 0015) and emails it. People read a file only through a short link that
-- Storage RLS checks live. A job with an emailed invoice gets no receipt email, and the nightly
-- cleanup removes the PDFs of an erased customer.
-- Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email

-- Same limits as storageBuckets.invoices in @jovi/shared.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', false, 1048576, array['application/pdf'])
on conflict (id) do update
  set name = excluded.name, public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- issued_on: the send day in the business's time zone, the date on the paper. email_asked_at: the
-- last time the email was asked for (send or resend). Both null on a draft and on an invoice sent
-- before this shipped, which was never emailed.
alter table documents.invoices
  add column issued_on date,
  add column email_asked_at timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('documents.invoices', 'issued_on', false),
  ('documents.invoices', 'email_asked_at', false);

-- Same as 20261222190000, and a resend may move email_asked_at.
create or replace function documents.keep_invoice_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  may_change text[] := array['updated_at', 'deleted_at', 'email_asked_at'];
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

-- Send and resend --------------------------------------------------------------------------------

-- Queues one email of a sent invoice. A new emailId each time: it is the provider's key, so a
-- retry sends once and a resend sends again. paid and logoId travel along, so a retry has the same
-- body when the invoice is marked paid or the logo changes in between (the provider refuses
-- another body under one key). No requested_by: the right was checked at the send,
-- and the customer still gets the invoice when the sender leaves. No platform.queue_kinds row, so no
-- caller can add one with platform.enqueue. Granted to no one.
create function documents.queue_invoice_email(saved documents.invoices) returns void
language sql set search_path = '' as $$
  insert into platform.queue (business_id, kind, payload)
  values (saved.business_id, 'documents.email_invoice',
          jsonb_build_object('invoiceId', saved.id, 'emailId', platform.uuid_v7(),
                             'paid', saved.status = 'paid',
                             'logoId', files.current_logo(saved.business_id)))
$$;

-- Same as 20261222190000, and it sets issued_on and email_asked_at and queues the email.
create or replace function documents.send_invoice(business uuid, invoice_id uuid, payment_method text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(send_invoice.business, send_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(send_invoice.business, current.job_id, true);
  customer uuid := (job_now ->> 'customer_id')::uuid;
  sender jsonb;
  email text;
  is_paid boolean := send_invoice.payment_method is not null;
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  current := documents.find_invoice(send_invoice.business, send_invoice.invoice_id);
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'invoice_frozen');
  end if;
  if documents.invoice_paid(send_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  if not exists (select 1 from documents.invoice_lines l
                  where l.business_id = send_invoice.business and l.invoice_id = current.id) then
    return jsonb_build_object('outcome', 'no_lines');
  end if;
  email := customers.email_of(send_invoice.business, customer);
  if email is null then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  sender := documents.business_now(send_invoice.business);
  if sender ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  update documents.invoices i set status = 'replaced'
   where i.business_id = send_invoice.business and i.id = current.previous_version_id
     and i.status = 'sent';
  update documents.invoices i
     set status = case when is_paid then 'paid' else 'sent' end,
         sent_at = now(), sent_to = email, email_asked_at = now(),
         -- The day in the business's zone now: a zone changed later must not change the PDF.
         issued_on = (now() at time zone (
           identity.business_for_receipt(send_invoice.business) ->> 'timeZone'))::date,
         business_name = sender ->> 'name', business_phone = sender ->> 'phone',
         business_address = sender -> 'address',
         customer_name = customers.name_of(send_invoice.business, customer),
         job_address = job_now ->> 'address',
         paid_at = case when is_paid then now() end,
         paid_by = case when is_paid then auth.uid() end,
         payment_method = send_invoice.payment_method
   where i.id = current.id
  returning * into saved;
  perform platform.add_event(send_invoice.business, 'InvoiceSent', saved.sent_at,
                             jsonb_build_object('invoiceId', saved.id));
  perform documents.queue_invoice_email(saved);
  return jsonb_build_object('outcome', 'sent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- Emails a sent or paid invoice again, to the same address. Works on a canceled job and next to a
-- draft fix, as marking paid does. Answers resent | not_found (also an erased customer) |
-- invoice_draft | invoice_replaced.
create function documents.resend_invoice(business uuid, invoice_id uuid) returns jsonb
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
  update documents.invoices i set email_asked_at = now()
   where i.id = current.id
  returning * into saved;
  perform documents.queue_invoice_email(saved);
  return jsonb_build_object('outcome', 'resent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- What the queue handler builds the PDF and the email from, with no caller (42501 with one): only
-- the frozen copy, so the same row gives the same PDF. paid_with is set only when it went out
-- paid. Answers {outcome: ready, invoice} or {outcome: skipped, reason: not_found (also a closed
-- business, as the receipt) | erased}.
create function documents.invoice_to_email(business uuid, invoice_id uuid) returns jsonb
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
    'paid_with', case when saved.paid_at = saved.sent_at then saved.payment_method end));
end
$$;

-- Door for messaging: true when an email of the job's invoice was asked for. Granted to no one.
create function documents.invoice_emailed(business uuid, job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from documents.invoices i
                  where i.business_id = invoice_emailed.business and i.job_id = invoice_emailed.job
                    and i.status in ('sent', 'paid') and i.email_asked_at is not null
                    and i.deleted_at is null)
$$;

-- Same as 20261221090000, and a job whose invoice was emailed gets no receipt (reason invoiced).
create or replace function messaging.receipt_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(receipt_email.business);
  shown jsonb := identity.business_for_receipt(receipt_email.business);
  facts jsonb;
  email text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_email.business, receipt_email.job);
  if facts is null or facts ->> 'eventId' is distinct from receipt_email.event::text then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if documents.invoice_emailed(receipt_email.business, receipt_email.job) then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'invoiced');
  end if;
  email := customers.email_of(receipt_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

-- Read the PDF -----------------------------------------------------------------------------------

-- The one rule of who may open an invoice's PDF, live: job.close (42501 without it), a tech only
-- their own job and only while they may see the customer (jobs.estimate_note_shown), and the
-- customer not erased. Null when not. Callers check that it was sent. Granted to no one.
create function documents.invoice_for_pdf(business uuid, invoice_id uuid) returns documents.invoices
language plpgsql stable set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(invoice_for_pdf.business, invoice_for_pdf.invoice_id);
  job_now jsonb := jobs.invoice_job(invoice_for_pdf.business, current.job_id, false);
begin
  if job_now ->> 'address' is null or not (job_now ->> 'show_details')::boolean then
    return null;
  end if;
  return current;
end
$$;

-- Where the PDF of a version is, older ones too. Answers {outcome: ready, path} | not_found |
-- invoice_draft | pdf_not_ready (the queue has not saved it yet).
create function documents.invoice_pdf(business uuid, invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current documents.invoices := documents.invoice_for_pdf(invoice_pdf.business, invoice_pdf.invoice_id);
  file text := current.business_id::text || '/' || current.id::text || '.pdf';
begin
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'invoice_draft');
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'invoices' and o.name = file) then
    return jsonb_build_object('outcome', 'pdf_not_ready');
  end if;
  return jsonb_build_object('outcome', 'ready', 'path', file);
end
$$;

-- Storage RLS asks this about the caller's read of an `invoices` object. Only a boolean, never an
-- error: a name that is not <uuid>/<uuid>.pdf, or no job.close, is false.
create function documents.may_read_invoice(bucket text, name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  business uuid;
  current documents.invoices;
begin
  if may_read_invoice.bucket is distinct from 'invoices'
     or may_read_invoice.name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$' then
    return false;
  end if;
  business := split_part(may_read_invoice.name, '/', 1)::uuid;
  if not platform.can(business, 'job.close') then
    return false;
  end if;
  current := documents.invoice_for_pdf(business, left(split_part(may_read_invoice.name, '/', 2), 36)::uuid);
  return current.id is not null and current.status <> 'draft';
end
$$;

-- Cleanup ----------------------------------------------------------------------------------------

-- Door for files: sent invoices whose customer was erased (a send always sets sent_to, only the
-- erase clears it). Granted to no one.
create function documents.erased_invoice_ids(business uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select i.id from documents.invoices i
   where i.business_id = erased_invoice_ids.business and i.status <> 'draft' and i.sent_to is null
$$;

-- Same as 20261221223000, and it gains invoice_id: the saved PDFs of erased customers, whatever
-- their age. A removed file has no storage.objects row, so it is not answered again.
drop function files.stale_files(uuid, integer);
create function files.stale_files(business uuid, max integer)
returns table (bucket text, path text, attachment_id uuid, logo_id uuid,
              invoice_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.bucket, s.path, s.attachment_id, s.logo_id, s.invoice_id
    from (
      select o.bucket_id as bucket, o.name as path, null::uuid as attachment_id,
             null::uuid as logo_id, null::uuid as invoice_id, o.created_at
        from storage.objects o
       where o.bucket_id = 'exports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '7 days'
      union all
      select o.bucket_id, o.name, null::uuid, null::uuid, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'imports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '30 days'
      union all
      select a.bucket, a.storage_path, a.id, null::uuid, null::uuid, a.created_at
        from files.attachments a
       where a.business_id = stale_files.business
         and a.bucket in ('job-media', 'receipts')
         and a.deleted_at is not null
         and a.deleted_at < now() - interval '30 days'
         and a.file_removed_at is null
      union all
      select o.bucket_id, o.name, null::uuid, null::uuid, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'job-media'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '1 day'
         and not exists (
           select 1 from files.attachments a
            where a.business_id = stale_files.business
              and a.bucket = o.bucket_id and a.storage_path = o.name)
      union all
      select 'logos', l.business_id::text || '/' || l.id::text, null::uuid, l.id, null::uuid, l.created_at
        from files.business_logos l
       where l.business_id = stale_files.business
         and l.file_removed_at is null
         and ((l.status in ('replaced', 'removed') and l.ended_at < now() - interval '1 day')
              or (l.status = 'pending' and l.created_at < now() - interval '1 day'))
      union all
      select o.bucket_id, o.name, null::uuid, null::uuid, i.id, o.created_at
        from documents.erased_invoice_ids(stale_files.business) i(id)
        join storage.objects o
          on o.bucket_id = 'invoices'
         and o.name = stale_files.business::text || '/' || i.id::text || '.pdf'
    ) s
   order by s.created_at, s.path
   limit greatest(stale_files.max, 0)
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function files.stale_files(uuid, integer),
  documents.queue_invoice_email(documents.invoices), documents.resend_invoice(uuid, uuid),
  documents.invoice_to_email(uuid, uuid), documents.invoice_emailed(uuid, uuid),
  documents.invoice_for_pdf(uuid, uuid), documents.invoice_pdf(uuid, uuid),
  documents.may_read_invoice(text, text), documents.erased_invoice_ids(uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function files.stale_files(uuid, integer),
  documents.resend_invoice(uuid, uuid), documents.invoice_to_email(uuid, uuid),
  documents.invoice_pdf(uuid, uuid)
  to jovi_api;
grant execute on function documents.may_read_invoice(text, text) to authenticated;

-- Storage RLS for `invoices`: read only. No insert, update or delete policy: the queue saves and
-- the cleanup deletes with the secret key.
create policy invoices_read on storage.objects for select to authenticated
  using (bucket_id = 'invoices' and documents.may_read_invoice(bucket_id, name));
