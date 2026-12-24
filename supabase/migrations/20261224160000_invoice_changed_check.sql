-- B570: an edit and a send also check the invoice is still the one the person saw (seen_at, its
-- updatedAt), as an estimate's do (20261223220000). Same functions but for that check:
-- edit_invoice as in 20261222190000, send_invoice as in 20261223213200.
-- Drop and create, as the argument list grows. seen_at has a default, so the API version still
-- running finds the new functions with its three arguments.
-- Spec: agent-os/specs/2026-12-24-0600-invoice-seen-version

drop function documents.edit_invoice(uuid, uuid, jsonb);
drop function documents.send_invoice(uuid, uuid, text);

create function documents.edit_invoice(business uuid, invoice_id uuid, changes jsonb,
                                       seen_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(edit_invoice.business, edit_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(edit_invoice.business, current.job_id, true);
  rate integer;
  subtotal bigint;
  tax bigint;
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := documents.find_invoice(edit_invoice.business, edit_invoice.invoice_id);
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'invoice_frozen');
  end if;
  if documents.invoice_paid(edit_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if edit_invoice.seen_at is not null
     and date_trunc('milliseconds', current.updated_at) is distinct from edit_invoice.seen_at then
    return jsonb_build_object('outcome', 'invoice_changed');
  end if;
  rate := coalesce((edit_invoice.changes ->> 'tax_basis_points')::integer, current.tax_basis_points);
  subtotal := case when edit_invoice.changes ? 'lines'
                   then jobs.estimate_lines_subtotal(edit_invoice.changes -> 'lines')
                   else current.subtotal_cents end;
  tax := (subtotal * rate + 5000) / 10000;
  if subtotal + tax > 10000000 then
    return jsonb_build_object('outcome', 'total_too_large');
  end if;
  if edit_invoice.changes ? 'lines' then
    delete from documents.invoice_lines l
     where l.business_id = edit_invoice.business and l.invoice_id = current.id;
    perform documents.put_invoice_lines(edit_invoice.business, current.id, edit_invoice.changes -> 'lines');
  end if;
  update documents.invoices i
     set tax_basis_points = rate,
         note = case when edit_invoice.changes ? 'note'
                     then nullif(pg_catalog.btrim(edit_invoice.changes ->> 'note'), '')
                     else i.note end,
         subtotal_cents = subtotal, tax_cents = tax, total_cents = subtotal + tax
   where i.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'edited', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

create function documents.send_invoice(business uuid, invoice_id uuid, payment_method text,
                                       seen_at timestamptz default null) returns jsonb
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
  -- Read again under the job's lock: a write that waited sees the one before it.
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
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if send_invoice.seen_at is not null
     and date_trunc('milliseconds', current.updated_at) is distinct from send_invoice.seen_at then
    return jsonb_build_object('outcome', 'invoice_changed');
  end if;
  email := customers.email_of(send_invoice.business, customer);
  -- On a job the caller added only an email they typed counts: a saved one would tell (B435).
  if email is null or (jsonb_typeof(job_now -> 'typed') = 'object'
                       and job_now -> 'typed' ->> 'email' is null) then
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

revoke execute on function documents.edit_invoice(uuid, uuid, jsonb, timestamptz),
  documents.send_invoice(uuid, uuid, text, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function documents.edit_invoice(uuid, uuid, jsonb, timestamptz),
  documents.send_invoice(uuid, uuid, text, timestamptz)
  to jovi_api;
