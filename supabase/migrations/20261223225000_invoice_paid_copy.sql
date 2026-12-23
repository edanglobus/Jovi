-- B452: the email of a paid invoice carries when and how it was paid, so its PDF can say so and a
-- retry makes the same one.
-- Spec: agent-os/specs/2026-12-23-0850-invoice-pdf-paid-logo

-- As 20261223221000, and a paid invoice adds paidMark {on, with}. Only for an API that sets
-- documents.paid_mark: the version before this one refuses an item with a key it does not know, and
-- it keeps running when a deploy fails after the migrations. Without it the item is as before.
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
         || case when saved.status = 'paid' and current_setting('documents.paid_mark', true) = 'on'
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
