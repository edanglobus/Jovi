-- B693: an invoice email held back by the daily limit goes out with the paid mark of its day: paid,
-- undone or paid another way since it was asked for, a new email takes its place.
-- Spec: agent-os/specs/2026-12-26-0430-invoice-waits-paid

-- When and how a paid invoice was paid, as its email says it. Null when it is not paid.
create function documents.email_paid_mark(saved documents.invoices) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           -- Went out paid: the day on the saved PDF. One sent before issued_on existed has
           -- none, and shows its send day (the same moment) in the zone of now, as
           -- documents.invoice_to_email does.
           'on', coalesce(case when saved.paid_at = saved.sent_at then saved.issued_on end,
                          (saved.paid_at at time zone (
                            identity.business_for_receipt(saved.business_id) ->> 'timeZone'))::date),
           'with', saved.payment_method)
   where saved.status = 'paid'
$$;

-- As 20261224100000, with the mark from documents.email_paid_mark.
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
                 then jsonb_build_object('paidMark', documents.email_paid_mark(saved))
                 else '{}' end
    from asked
$$;

-- Queues a new email in place of a held one whose paid mark is no longer the invoice's. Only when the
-- held one surely never went out: its first try (a hold gives the try back), and none failed before, as
-- a try with no answer may have reached the customer. The wait stays saved until the new one is tried.
-- Locks the invoice only, never the job after it: a Mark paid holds the job first.
create function documents.swap_held_email(business uuid, invoice_id uuid, email_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  current documents.invoices;
begin
  -- A business that is gone emails nobody, and its paid mark has no day.
  if identity.business_for_email(swap_held_email.business) is null then
    return;
  end if;
  select i.* into current from documents.invoices i
   where i.business_id = swap_held_email.business and i.id = swap_held_email.invoice_id
     and i.deleted_at is null and i.status in ('sent', 'paid') and i.sent_to is not null
     and i.email_waits_until is not null and i.last_email_id = swap_held_email.email_id
     for update;
  if not found or not exists (
    select 1 from platform.queue q
     where q.business_id = current.business_id and q.kind = 'documents.email_invoice'
       and q.state = 'waiting' and q.tries = 1 and q.last_error is null
       and q.payload ->> 'emailId' = current.last_email_id::text
       and q.payload -> 'paidMark' is distinct from documents.email_paid_mark(current)) then
    return;
  end if;
  -- Not before the mark, so a resend sees that the new email knows of it.
  update documents.invoices i
     set email_asked_at = greatest(now(), current.paid_at, current.paid_undone_at)
   where i.id = current.id;
  perform documents.queue_invoice_email(current);
end
$$;

-- As 20261226130000, and first it swaps a held email whose paid mark changed: then this one answers
-- newer_email. So it writes, and is no longer stable.
create or replace function documents.invoice_to_email(business uuid, invoice_id uuid, email_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved documents.invoices;
begin
  if auth.uid() is not null then
    raise exception 'only the queue reads an invoice to email'
      using errcode = 'insufficient_privilege';
  end if;
  perform documents.swap_held_email(invoice_to_email.business, invoice_to_email.invoice_id, invoice_to_email.email_id);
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

-- Default privileges revoke only from public: name every role.
revoke execute on function
  documents.email_paid_mark(documents.invoices),
  documents.swap_held_email(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
