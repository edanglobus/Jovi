-- B421: the owner can undo a paid mark made by mistake: the invoice is sent (unpaid) again. The row
-- keeps who and when; audit.log keeps the paid mark. No ledger row, email or event.
-- Replaces documents.keep_invoice_frozen, resend_invoice and invoice_to_email.
-- The foreign key's index is in 20261223115010, the constraints are validated in 20261223115020.
-- Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid

-- paid_undone_at and paid_undone_by: the last undo, kept when it is marked paid again.
-- sent_paid_with: how it was paid when it went out paid, saved by the undo, which clears
-- payment_method. The PDF of that version says it, so it must not be lost.
alter table documents.invoices
  add column paid_undone_at timestamptz,
  add column paid_undone_by uuid,
  add column sent_paid_with text;
alter table documents.invoices
  add constraint invoices_paid_undone_by_user foreign key (paid_undone_by)
    references identity.users (id) not valid,
  add constraint invoices_sent_paid_with check (
    sent_paid_with in ('cash', 'card', 'check', 'zelle', 'venmo')) not valid,
  add constraint invoices_paid_undone check (
    (paid_undone_at is null) = (paid_undone_by is null)
    and (sent_paid_with is null or paid_undone_at is not null)) not valid;
insert into audit.columns (table_name, column_name, personal) values
  ('documents.invoices', 'paid_undone_at', false),
  ('documents.invoices', 'paid_undone_by', false),
  ('documents.invoices', 'sent_paid_with', false);

-- The payment method its PDF and email show: set only when it went out paid (a send sets paid_at
-- and sent_at to the same time), also after an undo. Granted to no one.
create function documents.went_out_paid_with(invoice documents.invoices) returns text
language sql immutable set search_path = '' as $$
  select coalesce(invoice.sent_paid_with,
                  case when invoice.paid_at = invoice.sent_at then invoice.payment_method end)
$$;

-- Same as 20261223070000, and paid -> sent when it says who undid it and when, and keeps how it
-- went out paid.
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

-- Undoes a paid mark. Writes only the invoice row. Needs job.close and the own-job rule
-- (jobs.invoice_job), and job.change_amount_after_close (42501): the owner, not a tech. Works on a
-- canceled job and for an erased customer, as marking paid does. Answers undone | not_found |
-- invoice_not_paid.
create function documents.undo_invoice_paid(business uuid, invoice_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(undo_invoice_paid.business, undo_invoice_paid.invoice_id);
  job_now jsonb := jobs.invoice_job(undo_invoice_paid.business, current.job_id, true);
  saved documents.invoices;
begin
  if job_now is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(undo_invoice_paid.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can undo a paid mark'
      using errcode = 'insufficient_privilege';
  end if;
  current := documents.find_invoice(undo_invoice_paid.business, undo_invoice_paid.invoice_id);
  if current.status <> 'paid' then
    return jsonb_build_object('outcome', 'invoice_not_paid');
  end if;
  update documents.invoices i
     set status = 'sent', paid_at = null, paid_by = null, payment_method = null,
         -- now() is when this transaction began: a paid mark it waited for can be later.
         paid_undone_at = greatest(now(), current.paid_at), paid_undone_by = auth.uid(),
         sent_paid_with = documents.went_out_paid_with(current)
   where i.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'undone', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- The fresh read behind a repeated undo (same Idempotency-Key), with the undo's rights as they are
-- now: documents.invoice's, and job.change_amount_after_close (42501). Answers found | not_found.
create function documents.undone_invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb := documents.invoice(undone_invoice.business, undone_invoice.invoice_id);
begin
  if answer ->> 'outcome' = 'found'
     and not platform.can(undone_invoice.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can read an undo again'
      using errcode = 'insufficient_privilege';
  end if;
  return answer;
end
$$;

-- Same as 20261223070000, and an invoice that went out paid and was undone answers sent_as_paid:
-- the email would say money is due with a PDF that says paid.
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
  update documents.invoices i set email_asked_at = now()
   where i.id = current.id
  returning * into saved;
  perform documents.queue_invoice_email(saved);
  return jsonb_build_object('outcome', 'resent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- Same as 20261223070000, and paid_with stays after an undo.
create or replace function documents.invoice_to_email(business uuid, invoice_id uuid) returns jsonb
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
    'paid_with', documents.went_out_paid_with(saved)));
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function documents.went_out_paid_with(documents.invoices),
  documents.undo_invoice_paid(uuid, uuid), documents.undone_invoice(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function documents.undo_invoice_paid(uuid, uuid),
  documents.undone_invoice(uuid, uuid) to jovi_api;
