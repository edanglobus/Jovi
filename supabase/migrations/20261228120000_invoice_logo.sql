-- The logo an invoice PDF was asked with (B454).
-- Spec: agent-os/specs/2026-12-26-1700-invoice-logo

-- For the queue item documents.email_invoice (no caller): where the file of that logo is, or null. A
-- replaced logo too, so a retry shows the one the email was asked with; one the owner removed never.
-- files.logo_target stays the public link's rule: the current logo only.
create function files.logo_for_invoice(business uuid, logo uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the queue reads the logo of an invoice' using errcode = 'insufficient_privilege';
  end if;
  return (
    select l.business_id || '/' || l.id
      from files.business_logos l
      join identity.businesses b on b.id = l.business_id and b.deleted_at is null
     where l.id = logo_for_invoice.logo and l.business_id = logo_for_invoice.business
       and l.status in ('ready', 'replaced') and l.file_removed_at is null
  );
end
$$;

revoke execute on function files.logo_for_invoice(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function files.logo_for_invoice(uuid, uuid) to jovi_api;
