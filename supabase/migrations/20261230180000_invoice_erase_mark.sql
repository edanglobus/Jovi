-- The erase mark of a sent invoice no one can forge (B854): the freeze asks a mark of this transaction, not a setting
-- any role can set (B843). Bodies only: who may run them stays.
-- Spec: agent-os/specs/2026-12-27-0730-marks-no-one-forges/b854.md

-- As 20261222190000, but opens a mark, not a setting.
create or replace function documents.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  job_ids uuid[] := jobs.customer_job_ids(erase_customer_details.business, erase_customer_details.customer);
begin
  -- No exception handler may wrap this: an error must end the transaction, or the mark would
  -- stay open after it.
  perform platform.open_mark('documents.erasing', null);
  update documents.invoices i
     set customer_name = null, job_address = null, sent_to = null, note = null
   where i.business_id = erase_customer_details.business and i.job_id = any (job_ids)
     and num_nonnulls(i.customer_name, i.job_address, i.sent_to, i.note) > 0;
  update documents.invoice_lines l
     set text = 'erased'
    from documents.invoices i
   where i.business_id = erase_customer_details.business and i.job_id = any (job_ids)
     and l.business_id = i.business_id and l.invoice_id = i.id
     and l.text <> 'erased';
  perform platform.close_mark('documents.erasing');
end
$$;

-- True inside the customer erase only. Granted to no one.
create or replace function documents.erasing() returns boolean
language sql stable set search_path = '' as $$
  select platform.mark_is_open('documents.erasing', null)
$$;
