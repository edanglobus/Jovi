-- B591: an owner deletes a draft invoice, or cancels a sent, unpaid one. It is owed no more, moves no money
-- and stays in the records; the job can get a new invoice with the next number. No email or event.
-- The indexes are in 20261227180000 and 20261227180200, the constraints are validated in 20261227180300.
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice

-- Changing a busy table takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- A new invoice of the job starts again at version 1, and a deleted version 2's number is used again.
-- invoices_live_version (20261227180000) keeps one row per number and version.
alter table documents.invoices
  drop constraint invoices_job_version,
  drop constraint invoices_number_version,
  drop constraint invoices_status_check;

alter table documents.invoices
  add column canceled_at timestamptz,
  add column canceled_by uuid;
alter table documents.invoices
  add constraint invoices_status check (
    status in ('draft', 'sent', 'paid', 'replaced', 'canceled')) not valid,
  add constraint invoices_canceled check (
    (status = 'canceled') = (canceled_at is not null)
    and (canceled_at is null) = (canceled_by is null)) not valid,
  add constraint invoices_canceled_by_user foreign key (canceled_by)
    references identity.users (id) not valid;
insert into audit.columns (table_name, column_name, personal) values
  ('documents.invoices', 'canceled_at', false),
  ('documents.invoices', 'canceled_by', false);

-- As 20261226130000, and sent -> canceled when it says who and when. Nothing leaves canceled. Only a draft
-- can get deleted_at: a sent invoice stays in the records, also after an erase or a closed business.
create or replace function documents.keep_invoice_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  may_change text[] := array['updated_at', 'email_asked_at', 'last_email_id', 'email_failed_at',
                              'email_waits_until'];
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
  elsif old.status = 'sent' and new.status = 'canceled'
        and new.canceled_at is not null and new.canceled_by is not null then
    may_change := may_change || array['status', 'canceled_at', 'canceled_by'];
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

-- As 20261226130000, plus canceled_at and canceled_invoices. A canceled one answers status replaced:
-- older apps fail on a status they don't know. It has no email marks, as nothing is left to resend.
create or replace function documents.invoice_answer(saved documents.invoices, job jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id,
    'status', case when saved.status = 'canceled' then 'replaced' else saved.status end,
    'canceled_at', saved.canceled_at,
    -- Only the last version of an invoice is canceled, so one per number.
    'canceled_invoices', (
      select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number)
                                order by i.number desc), '[]')
        from documents.invoices i
       where i.business_id = saved.business_id and i.job_id = saved.job_id
         and i.number <> saved.number and i.status = 'canceled' and i.deleted_at is null),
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
    -- address, would tell whether the business knew the customer (B435). Nor once replaced, canceled or erased:
    -- nothing is left to resend.
    'email_failed_at', case when s.marked then saved.email_failed_at end,
    -- Once the time has passed the email is being tried.
    'email_waits_until', case when s.marked and saved.email_waits_until > now()
                              then saved.email_waits_until end,
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method,
    -- The same rule as sent_as_paid in documents.resend_invoice.
    'went_out_paid', saved.status = 'sent' and saved.sent_paid_with is not null)
    from (select (invoice_answer.job ->> 'show_details')::boolean as shown,
                 saved.sent_to is not null and saved.status not in ('replaced', 'canceled')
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

-- As 20261222190000, and the newest is of the highest number: a canceled invoice shows until a new one is made.
create or replace function documents.job_invoice(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  job_now jsonb := jobs.invoice_job(job_invoice.business, job_invoice.job, false);
  saved documents.invoices;
begin
  if job_now is not null then
    select * into saved from documents.invoices i
     where i.business_id = job_invoice.business and i.job_id = job_invoice.job
       and i.deleted_at is null
     order by (i.status = 'paid') desc, i.number desc, i.version desc limit 1;
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- Cancel ------------------------------------------------------------------------------------------

-- Deletes a draft, or cancels a sent, unpaid invoice. Writes only the invoice row. Rights as
-- documents.undo_invoice_paid: the owner, not a tech. Works on a canceled job and for an erased customer.
-- seen_at: its updatedAt as the person saw it, required, so a press on Delete never cancels a draft sent
-- meanwhile. Answers deleted | canceled | not_found | invoice_canceled | invoice_paid | invoice_replaced |
-- invoice_changed | not_newest.
create function documents.cancel_invoice(business uuid, invoice_id uuid, seen_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(cancel_invoice.business, cancel_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(cancel_invoice.business, current.job_id, true);
  saved documents.invoices;
begin
  if cancel_invoice.seen_at is null then
    raise exception 'cancel_invoice: seen_at is required' using errcode = '22023';
  end if;
  if job_now is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(cancel_invoice.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can cancel an invoice'
      using errcode = 'insufficient_privilege';
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := documents.find_invoice(cancel_invoice.business, cancel_invoice.invoice_id);
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('canceled', 'paid', 'replaced') then
    return jsonb_build_object('outcome', 'invoice_' || current.status);
  end if;
  -- As documents.edit_invoice: the API answers milliseconds, cut and not rounded.
  if date_trunc('milliseconds', current.updated_at) is distinct from cancel_invoice.seen_at then
    return jsonb_build_object('outcome', 'invoice_changed');
  end if;
  if current.status = 'draft' then
    update documents.invoices i set deleted_at = now() where i.id = current.id;
    return jsonb_build_object('outcome', 'deleted');
  end if;
  if exists (select 1 from documents.invoices i
              where i.business_id = cancel_invoice.business and i.job_id = current.job_id
                and i.number = current.number and i.version > current.version
                and i.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_newest');
  end if;
  update documents.invoices i
     set status = 'canceled', canceled_at = now(), canceled_by = auth.uid()
   where i.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'canceled', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- The fresh read behind a repeated cancel (same Idempotency-Key), with the rights as they are now. No
-- lock. Finds a deleted draft too. Answers found | deleted | not_found.
create function documents.canceled_invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current documents.invoices;
  job_now jsonb;
begin
  select * into current from documents.invoices i
   where i.business_id = canceled_invoice.business and i.id = canceled_invoice.invoice_id;
  job_now := jobs.invoice_job(canceled_invoice.business, current.job_id, false);
  if job_now is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(canceled_invoice.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can read a cancel again'
      using errcode = 'insufficient_privilege';
  end if;
  if current.deleted_at is not null then
    return jsonb_build_object('outcome', 'deleted');
  end if;
  return jsonb_build_object('outcome', 'found', 'invoice', documents.invoice_answer(current, job_now));
end
$$;

-- The writes that were there -----------------------------------------------------------------------
-- A draft can be deleted now: each reads the invoice again under the job's lock and answers not_found when
-- it is gone.

-- As 20261227090000, and only a live invoice is in the way: not a deleted draft, nor a canceled one and
-- the versions it replaced. The next number counts deleted rows too.
create or replace function documents.create_invoice(business uuid, job uuid, input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job_now jsonb := jobs.invoice_job(create_invoice.business, create_invoice.job, true);
  estimate jsonb;
  lines jsonb;
  rate integer;
  subtotal bigint;
  tax bigint;
  next_number integer;
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if exists (select 1 from documents.invoices i
              where i.business_id = create_invoice.business and i.job_id = create_invoice.job
                and i.status in ('draft', 'sent', 'paid') and i.deleted_at is null) then
    return jsonb_build_object('outcome', 'invoice_exists');
  end if;
  if create_invoice.input ? 'lines' then
    lines := create_invoice.input -> 'lines';
  elsif jsonb_typeof(job_now -> 'approved_estimate') = 'object'
        and (job_now ->> 'status' <> 'done'
             -- What was charged: the same price and rate, or (jobs closed before B718) the same total.
             or (job_now -> 'approved_estimate' -> 'subtotal_cents' = job_now -> 'price_cents'
                 and job_now -> 'approved_estimate' -> 'tax_basis_points'
                     = coalesce(nullif(job_now -> 'tax_basis_points', 'null'), '0'))
             or (job_now ->> 'tax_basis_points' is null
                 and job_now -> 'approved_estimate' -> 'total_cents' = job_now -> 'price_cents')) then
    estimate := job_now -> 'approved_estimate';
    lines := estimate -> 'lines';
  elsif job_now ->> 'price_cents' is not null then
    lines := jsonb_build_array(jsonb_build_object(
      'text', pg_catalog.left(job_now ->> 'title', 200), 'quantity', 1,
      'unit_cents', job_now -> 'price_cents'));
  else
    lines := '[]';
  end if;
  rate := coalesce((create_invoice.input ->> 'tax_basis_points')::integer,
                   (estimate ->> 'tax_basis_points')::integer,
                   (job_now ->> 'tax_basis_points')::integer,
                   case when job_now ->> 'status' <> 'done'
                        then identity.saved_tax_rate(create_invoice.business) end, 0);
  subtotal := jobs.estimate_lines_subtotal(lines);
  tax := (subtotal * rate + 5000) / 10000;
  if subtotal + tax > 10000000 then
    return jsonb_build_object('outcome', 'total_too_large');
  end if;
  -- Creates in one business wait on this lock (as estimate numbers), so two at once get two.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('invoice_number:' || create_invoice.business::text, 0));
  select coalesce(max(i.number), 1000) + 1 into next_number
    from documents.invoices i where i.business_id = create_invoice.business;
  insert into documents.invoices (business_id, job_id, number, version, status, estimate_number,
                                  tax_basis_points, note, subtotal_cents, tax_cents, total_cents,
                                  created_by)
  values (create_invoice.business, create_invoice.job, next_number, 1, 'draft',
          (estimate ->> 'number')::integer, rate,
          nullif(pg_catalog.btrim(create_invoice.input ->> 'note'), ''),
          subtotal, tax, subtotal + tax, auth.uid())
  returning * into saved;
  perform documents.put_invoice_lines(create_invoice.business, saved.id, lines);
  return jsonb_build_object('outcome', 'created', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- As 20261224160000.
create or replace function documents.edit_invoice(business uuid, invoice_id uuid, changes jsonb,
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
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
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

-- As 20261224160000.
create or replace function documents.send_invoice(business uuid, invoice_id uuid, payment_method text,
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
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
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

-- As 20261222190000, plus invoice_canceled. Newer is the same number and not deleted.
create or replace function documents.revise_invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(revise_invoice.business, revise_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(revise_invoice.business, current.job_id, true);
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  current := documents.find_invoice(revise_invoice.business, revise_invoice.invoice_id);
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if current.status = 'canceled' then
    return jsonb_build_object('outcome', 'invoice_canceled');
  end if;
  if documents.invoice_paid(revise_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'invoice_draft');
  end if;
  if exists (select 1 from documents.invoices i
              where i.business_id = revise_invoice.business and i.job_id = current.job_id
                and i.number = current.number and i.version > current.version
                and i.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_newest');
  end if;
  insert into documents.invoices (business_id, job_id, number, version, previous_version_id, status,
                                  estimate_number, tax_basis_points, note, subtotal_cents,
                                  tax_cents, total_cents, created_by)
  values (current.business_id, current.job_id, current.number, current.version + 1, current.id,
          'draft', current.estimate_number, current.tax_basis_points, current.note,
          current.subtotal_cents, current.tax_cents, current.total_cents, auth.uid())
  returning * into saved;
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity,
                                       unit_cents, total_cents)
  select l.business_id, saved.id, l.position, l.text, l.quantity, l.unit_cents, l.total_cents
    from documents.invoice_lines l
   where l.business_id = current.business_id and l.invoice_id = current.id;
  return jsonb_build_object('outcome', 'revised', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- As 20261222190000, plus invoice_canceled, also when a newer invoice of the job is paid.
create or replace function documents.pay_invoice(business uuid, invoice_id uuid, payment_method text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(pay_invoice.business, pay_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(pay_invoice.business, current.job_id, true);
  saved documents.invoices;
begin
  if job_now is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  current := documents.find_invoice(pay_invoice.business, pay_invoice.invoice_id);
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = 'canceled' then
    return jsonb_build_object('outcome', 'invoice_canceled');
  end if;
  if documents.invoice_paid(pay_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  if current.status <> 'sent' then
    return jsonb_build_object('outcome', 'invoice_' || current.status);
  end if;
  update documents.invoices i
     set status = 'paid', paid_at = now(), paid_by = auth.uid(),
         payment_method = pay_invoice.payment_method
   where i.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'paid', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- As 20261223201000.
create or replace function documents.undo_invoice_paid(business uuid, invoice_id uuid) returns jsonb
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
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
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

-- As 20261226130000. A canceled one answers invoice_canceled.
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
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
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

-- As 20261226230000, plus canceled. replaced is true then too: the API version still running reads only
-- that, and sends nothing.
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
    'replaced', saved.status in ('replaced', 'canceled'),
    'canceled', saved.status = 'canceled',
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
revoke execute on function documents.cancel_invoice(uuid, uuid, timestamptz),
  documents.canceled_invoice(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function documents.cancel_invoice(uuid, uuid, timestamptz),
  documents.canceled_invoice(uuid, uuid) to jovi_api;
