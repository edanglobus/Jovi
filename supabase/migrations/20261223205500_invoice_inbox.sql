-- The inbox an invoice email went to, for the limit per address (B455). No table changes.
-- Spec: agent-os/specs/2026-12-23-0033-invoice-email-address-cap

-- A hash of the address the invoice was sent to, so the address stays in the database. It can be
-- guessed back: personal data, never log or answer it. Same rights as documents.invoice.
-- Null: not found, a draft or an erased customer.
create function documents.invoice_inbox(business uuid, invoice_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(invoice_inbox.business, invoice_inbox.invoice_id);
begin
  if jobs.invoice_job(invoice_inbox.business, current.job_id, false) is null then
    return null;
  end if;
  return encode(messaging.email_hash(current.sent_to), 'hex');
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function documents.invoice_inbox(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function documents.invoice_inbox(uuid, uuid) to jovi_api;
