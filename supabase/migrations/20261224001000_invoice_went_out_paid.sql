-- B494: an invoice says when it went out marked paid and that was undone, so the screen offers a new
-- version and not a resend, which documents.resend_invoice refuses (sent_as_paid).
-- Spec: agent-os/specs/2026-12-23-1721-invoice-went-out-paid

-- As 20261223221000, plus went_out_paid. A replace keeps its grants: none.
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
    'email_failed_at', case when saved.sent_to is not null and saved.status <> 'replaced'
                             and jsonb_typeof(invoice_answer.job -> 'typed') is distinct from 'object'
                            then saved.email_failed_at end,
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method,
    -- The same rule as sent_as_paid in documents.resend_invoice.
    'went_out_paid', saved.status = 'sent' and saved.sent_paid_with is not null)
    from (select (invoice_answer.job ->> 'show_details')::boolean as shown) s
   cross join lateral (
      select case when jsonb_typeof(invoice_answer.job -> 'typed') = 'object'
                  then invoice_answer.job -> 'typed' ->> 'name'
                  when saved.status = 'draft'
                  then customers.name_of(saved.business_id, (invoice_answer.job ->> 'customer_id')::uuid)
                  else saved.customer_name end as name,
             case when saved.status = 'draft' then invoice_answer.job ->> 'address'
                  else saved.job_address end as address) b
$$;
