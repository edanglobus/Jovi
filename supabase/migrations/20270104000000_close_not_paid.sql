-- B933: a job can be closed as not paid, with a price or without one, and marked paid later.
-- Spec: agent-os/specs/2026-12-29-1700-close-not-paid

set local lock_timeout = '5s';

-- What was agreed at a close the customer did not pay yet. The job's own money columns stay null until
-- jobs.mark_paid, so no sum of paid money can count it. The row stays after that: it says when it was paid.
create table jobs.unpaid_closes (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  -- Before tax; null: no price yet. The tax rate is the job's, locked at the close.
  price_cents bigint check (price_cents >= 0),
  -- As the close found them: a percent changed later changes no job done before.
  tech_percent smallint not null check (tech_percent between 0 and 100),
  tech_shares_tax boolean not null,
  tech_owns boolean not null,
  paid_at timestamptz,
  paid_by uuid references identity.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id) on delete restrict,
  check ((paid_at is null) = (paid_by is null))
);
create index unpaid_closes_waiting on jobs.unpaid_closes (business_id, job_id) where paid_at is null;
create index unpaid_closes_paid_by on jobs.unpaid_closes (paid_by);

-- No policy and no grant: only the functions below read it.
alter table jobs.unpaid_closes enable row level security;
revoke all on jobs.unpaid_closes from public, anon, authenticated, service_role;

create trigger set_updated_at before update on jobs.unpaid_closes
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.unpaid_closes
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.unpaid_closes', 'id', false),
  ('jobs.unpaid_closes', 'business_id', false),
  ('jobs.unpaid_closes', 'job_id', false),
  ('jobs.unpaid_closes', 'price_cents', false),
  ('jobs.unpaid_closes', 'tech_percent', false),
  ('jobs.unpaid_closes', 'tech_shares_tax', false),
  ('jobs.unpaid_closes', 'tech_owns', false),
  ('jobs.unpaid_closes', 'paid_at', false),
  ('jobs.unpaid_closes', 'paid_by', false),
  ('jobs.unpaid_closes', 'created_at', false),
  ('jobs.unpaid_closes', 'updated_at', false);

-- The price before tax of the invoice a customer got and did not pay; null with none. Granted to no one.
create function documents.sent_price(business uuid, job uuid) returns bigint
language sql stable set search_path = '' as $$
  select i.subtotal_cents from documents.invoices i
   where i.business_id = sent_price.business and i.job_id = sent_price.job
     and i.status = 'sent' and i.deleted_at is null
$$;

-- What the customer of a job closed as not paid owes; null for any other job. The price is the one of the invoice
-- they got, else of the close, and null with neither. No rights asked: whoever may read the row's money may read this. Granted to no one.
create function jobs.not_paid(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  -- The first test keeps this free on every other row of a list.
  select case when saved.status = 'done' and saved.amount_cents is null then (
    select jsonb_build_object(
             'amount_cents', p.cents, 'tax_basis_points', saved.tax_basis_points,
             'tax_cents', t.tax, 'total_cents', p.cents + t.tax)
      from jobs.unpaid_closes c
     cross join lateral (
       select coalesce(documents.sent_price(c.business_id, c.job_id), c.price_cents) as cents) p
     cross join lateral (
       select (p.cents * coalesce(saved.tax_basis_points, 0) + 5000) / 10000 as tax) t
     where c.business_id = saved.business_id and c.job_id = saved.id and c.paid_at is null) end
$$;

-- True for a job closed as not paid. For documents: its invoice can't be paid before the job. Granted to no one.
create function jobs.is_not_paid(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.unpaid_closes c
                  where c.business_id = is_not_paid.business and c.job_id = is_not_paid.job
                    and c.paid_at is null)
$$;

-- The close -----------------------------------------------------------------------------------------


-- As 20261230170000, but the money of a job closed as not paid is filled in once, by jobs.mark_paid.
create or replace function jobs.lock_closed_money() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  paying boolean;
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  -- The mark is read only for a job with no money yet, so any other update costs the same as before.
  paying := old.amount_cents is null and old.status = 'done' and platform.mark_is_open('jobs.paying', new.id);
  if (new.tech_id, new.closed_at, new.closed_by) is distinct from (old.tech_id, old.closed_at, old.closed_by)
     or ((new.payment_method, new.paid_to, new.tech_shares_tax)
         is distinct from (old.payment_method, old.paid_to, old.tech_shares_tax) and not paying)
     or (new.cancel_reason is distinct from old.cancel_reason
         and (new.cancel_reason is not null
              or not platform.mark_is_open('jobs.erasing', null)))
     or ((new.amount_cents, new.tech_percent, new.tech_share_cents, new.business_share_cents,
          new.tax_basis_points, new.tax_cents)
         is distinct from (old.amount_cents, old.tech_percent, old.tech_share_cents,
                           old.business_share_cents, old.tax_basis_points, old.tax_cents)
         and not paying and not platform.mark_is_open('jobs.correcting', new.id)) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;

-- As 20261230170000, but money with `not_paid` closes the job with no money and no ledger move: what was agreed
-- goes to jobs.unpaid_closes. Refused as `invoice_paid` when the customer paid already.
create or replace function jobs.close_job_as(
  business uuid, job uuid, person uuid, result text, money jsonb, cancel_reason text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_job_as.business, close_job_as.job, close_job_as.person, close_job_as.result);
  saved jobs.jobs;
  not_paid boolean := coalesce((close_job_as.money ->> 'not_paid')::boolean, false);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  if not_paid and documents.invoice_paid(close_job_as.business, close_job_as.job) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  perform platform.act_as(close_job_as.person);
  if close_job_as.result = 'done' then
    if close_job_as.money is null or close_job_as.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    -- No exception handler may wrap this update: an error must end the transaction, or the mark
    -- would stay open after it.
    perform platform.open_mark('jobs.closing_early', close_job_as.job);
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job_as.money ->> 'amount_cents')::bigint,
           payment_method = close_job_as.money ->> 'payment_method',
           paid_to = close_job_as.money ->> 'paid_to',
           tech_percent = (close_job_as.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job_as.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job_as.money ->> 'business_share_cents')::bigint,
           tax_basis_points = (close_job_as.money ->> 'tax_basis_points')::integer,
           tax_cents = (close_job_as.money ->> 'tax_cents')::bigint,
           tech_shares_tax = case when not not_paid
             then coalesce((close_job_as.money ->> 'tech_shares_tax')::boolean, false) end,
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
    perform platform.close_mark('jobs.closing_early');
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job_as.business, close_job_as.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job_as.money -> 'parts', '[]')) with ordinality as e(p, line);
    if not_paid then
      if saved.amount_cents is not null then
        raise exception 'a job closed as not paid has no money yet' using errcode = 'invalid_parameter_value';
      end if;
      insert into jobs.unpaid_closes (business_id, job_id, price_cents, tech_percent, tech_shares_tax, tech_owns)
      values (close_job_as.business, close_job_as.job, (close_job_as.money ->> 'price_cents')::bigint,
              (close_job_as.money ->> 'agreed_percent')::smallint,
              (close_job_as.money ->> 'agreed_shares_tax')::boolean,
              (close_job_as.money ->> 'tech_owns')::boolean);
    else
      -- The move must match the shares and the tax.
      if (close_job_as.money ->> 'balance_change_cents')::bigint is distinct from
         jobs.tech_move_cents(saved) then
        raise exception 'the ledger move does not match the shares and who was paid'
          using errcode = 'invalid_parameter_value';
      end if;
      perform ledger.record_job_close(close_job_as.business, saved.tech_id, close_job_as.job,
                                      (close_job_as.money ->> 'balance_change_cents')::bigint);
    end if;
    perform messaging.notify_job_closed(close_job_as.business, close_job_as.job, close_job_as.person);
  else
    if close_job_as.money is not null or close_job_as.cancel_reason is null then
      raise exception 'a canceled job needs a reason and has no money'
        using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'canceled', cancel_reason = btrim(close_job_as.cancel_reason),
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
  end if;
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer_as(saved, close_job_as.person),
                            'close', jobs.close_answer(saved));
end
$$;

-- As 20261227090000, but with `not_paid`.
create or replace function jobs.close_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'result', case saved.status when 'done' then 'done' else 'customer_canceled' end,
    'closed_at', saved.closed_at, 'closed_by', saved.closed_by,
    'cancel_reason', saved.cancel_reason,
    'not_paid', jobs.not_paid(saved),
    'money', case when saved.amount_cents is not null then jsonb_build_object(
      'amount_cents', saved.amount_cents,
      'tax_basis_points', saved.tax_basis_points, 'tax_cents', coalesce(saved.tax_cents, 0),
      'parts', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.quantity,
                                                             'cost_cents', p.cost_cents, 'paid_by', p.paid_by)
                                          order by p.line)
                           from jobs.job_parts p where p.job_id = saved.id), '[]'),
      'parts_cents', coalesce((select sum(p.cost_cents) from jobs.job_parts p where p.job_id = saved.id), 0),
      'payment_method', saved.payment_method, 'paid_to', saved.paid_to,
      'tech_percent', saved.tech_percent, 'tech_share_cents', saved.tech_share_cents,
      'business_share_cents', saved.business_share_cents,
      'balance_change_cents', ledger.job_move_cents(saved.id)) end)
$$;

-- Mark paid -----------------------------------------------------------------------------------------

-- Marks the sent invoice of a job paid, with the job. A canceled, replaced or draft one stays. Granted to no one.
create function documents.pay_job_invoice(business uuid, job uuid, payment_method text) returns void
language sql set search_path = '' as $$
  update documents.invoices i
     set status = 'paid', paid_at = now(), paid_by = auth.uid(),
         payment_method = pay_job_invoice.payment_method
   where i.business_id = pay_job_invoice.business and i.job_id = pay_job_invoice.job
     and i.status = 'sent' and i.deleted_at is null
     and not documents.invoice_paid(pay_job_invoice.business, pay_job_invoice.job)
$$;

-- Locks the job and answers what the split needs: the rules and the parts of the close. The rights of a close: the
-- job's own tech, or who sees every job. Any other job, paid ones too, is `illegal`.
create function jobs.mark_paid_view(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  agreed jobs.unpaid_closes;
begin
  if not platform.can(mark_paid_view.business, 'job.close') then
    raise exception 'only someone who closes jobs can mark one paid'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = mark_paid_view.job and j.business_id = mark_paid_view.business and j.deleted_at is null
     and (j.tech_id = auth.uid() or (select platform.can(mark_paid_view.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into agreed from jobs.unpaid_closes c
   where c.business_id = mark_paid_view.business and c.job_id = mark_paid_view.job and c.paid_at is null;
  if not found or current.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object(
    'outcome', 'ready', 'tech_percent', agreed.tech_percent, 'tech_shares_tax', agreed.tech_shares_tax,
    'tech_owns', agreed.tech_owns, 'tax_basis_points', current.tax_basis_points,
    'parts', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.quantity,
                                                           'cost_cents', p.cost_cents, 'paid_by', p.paid_by)
                                        order by p.line)
                         from jobs.job_parts p
                        where p.business_id = current.business_id and p.job_id = current.id), '[]'));
end
$$;

-- Writes the money of a job closed as not paid, its ledger move and its invoice, in the transaction of
-- jobs.mark_paid_view, which is asked again here: a caller can't skip it. closed_at stays the close's.
create function jobs.mark_paid(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  view jsonb := jobs.mark_paid_view(mark_paid.business, mark_paid.job);
  saved jobs.jobs;
begin
  if view ->> 'outcome' <> 'ready' then
    return view;
  end if;
  if (mark_paid.money ->> 'tech_percent')::smallint is distinct from (view ->> 'tech_percent')::smallint then
    raise exception 'the percent is not the one of the close' using errcode = 'invalid_parameter_value';
  end if;
  perform ledger.lock_tech_week(mark_paid.business,
                                (select j.tech_id from jobs.jobs j where j.id = mark_paid.job));
  -- No exception handler may wrap this update: an error must end the transaction, or the mark
  -- would stay open after it.
  perform platform.open_mark('jobs.paying', mark_paid.job);
  update jobs.jobs j set amount_cents = (mark_paid.money ->> 'amount_cents')::bigint,
         payment_method = mark_paid.money ->> 'payment_method',
         paid_to = mark_paid.money ->> 'paid_to',
         tech_percent = (mark_paid.money ->> 'tech_percent')::smallint,
         tech_share_cents = (mark_paid.money ->> 'tech_share_cents')::bigint,
         business_share_cents = (mark_paid.money ->> 'business_share_cents')::bigint,
         tax_cents = ((mark_paid.money ->> 'amount_cents')::bigint * j.tax_basis_points + 5000) / 10000,
         tech_shares_tax = (view ->> 'tech_shares_tax')::boolean
   where j.id = mark_paid.job
  returning * into saved;
  perform platform.close_mark('jobs.paying');
  if saved.amount_cents is null
     or (mark_paid.money ->> 'balance_change_cents')::bigint is distinct from jobs.tech_move_cents(saved) then
    raise exception 'the ledger move does not match the shares and who was paid'
      using errcode = 'invalid_parameter_value';
  end if;
  update jobs.unpaid_closes c set paid_at = now(), paid_by = auth.uid()
   where c.business_id = mark_paid.business and c.job_id = mark_paid.job;
  perform ledger.record_job_close(mark_paid.business, saved.tech_id, mark_paid.job,
                                  (mark_paid.money ->> 'balance_change_cents')::bigint);
  perform documents.pay_job_invoice(mark_paid.business, mark_paid.job, saved.payment_method);
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved));
end
$$;

-- An invoice doesn't know who has the money, so the job is marked paid, and its invoice with it.

-- As 20261227180100, but refused for a job closed as not paid.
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
  if jobs.is_not_paid(pay_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'job_not_paid');
  end if;
  update documents.invoices i
     set status = 'paid', paid_at = now(), paid_by = auth.uid(),
         payment_method = pay_invoice.payment_method
   where i.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'paid', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- As 20261227180100, but never as already paid while its job is not.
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
  if is_paid and jobs.is_not_paid(send_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'job_not_paid');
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

-- As 20261227090000, but a job closed as not paid has the price of its close.
create or replace function jobs.invoice_job(business uuid, job uuid, lock boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs := jobs.estimate_job(invoice_job.business, invoice_job.job, invoice_job.lock);
begin
  if current.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'status', current.status,
    'title', (select t.name from jobs.job_types t
               where t.business_id = current.business_id and t.id = current.job_type_id),
    'address', nullif(current.address, 'erased'),
    'customer_id', current.customer_id,
    -- Set only when the caller added this job (B435): {name, email} to show and ask instead.
    'typed', (select jsonb_build_object('name', t.name, 'email', t.email)
                from jobs.my_typed_contacts() t
               where t.business_id = current.business_id and t.job_id = current.id),
    'price_cents', case when current.status = 'done'
                          then coalesce(current.amount_cents, (jobs.not_paid(current) ->> 'amount_cents')::bigint)
                        else current.quoted_price_cents end,
    'tax_basis_points', current.tax_basis_points,
    'show_details', jobs.estimate_note_shown(current),
    'approved_estimate', (
      select jsonb_build_object(
               'number', e.number, 'tax_basis_points', e.tax_basis_points,
               'subtotal_cents', e.subtotal_cents, 'total_cents', e.total_cents,
               'lines', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'text', l.text, 'quantity', l.quantity, 'unit_cents', l.unit_cents)
                                  order by l.position), '[]')
                           from jobs.estimate_lines l
                          where l.business_id = e.business_id and l.estimate_id = e.id))
        from jobs.estimates e
       where e.business_id = current.business_id and e.job_id = current.id
         and e.status = 'approved' and e.deleted_at is null));
end
$$;

-- No receipt and no amount fix before it is paid ------------------------------------------------------

-- As 20261229130000, but a job with no money yet has no receipt.
create or replace function messaging.ask_receipt(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  closed jsonb;
  facts jsonb;
  saved messaging.receipt_sends;
begin
  if not platform.can(ask_receipt.business, 'job.change_amount_after_close')
     or not platform.can(ask_receipt.business, 'customer.view')
     or not jobs.is_live_job(ask_receipt.business, ask_receipt.job) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- First: a copy has no email, and that would be the wrong reason.
  perform jobs.refuse_copy(ask_receipt.business, ask_receipt.job);
  closed := jobs.receipt_job(ask_receipt.business, ask_receipt.job);
  if closed is null or closed ->> 'amountCents' is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Two presses at once: the second waits here and finds the first one's row.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('receipt:' || ask_receipt.job::text, 0));
  -- Before the email is saved: the one on its way may have gone out to the address it has.
  select * into saved from messaging.receipt_sends s
   where s.business_id = ask_receipt.business and s.job_id = ask_receipt.job for update;
  -- A day without an outcome means its event is lost: then it may be asked for again.
  if saved.sent_at is null and saved.failed_at is null
     and coalesce(saved.waits_until, saved.asked_at) > now() - interval '1 day' then
    return jsonb_build_object('outcome', 'going');
  end if;
  if ask_receipt.email is not null
     and jobs.save_customer_email(ask_receipt.business, ask_receipt.job, ask_receipt.email)
           ->> 'outcome' <> 'saved' then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  -- The facts the send itself uses, so the two can't differ.
  facts := messaging.receipt_email(ask_receipt.business, ask_receipt.job, (closed ->> 'eventId')::uuid);
  if facts ->> 'outcome' <> 'send' then
    return jsonb_build_object('outcome', case facts ->> 'reason'
      when 'invoiced' then 'job_invoiced' when 'no_email' then 'no_customer_email' else 'not_found' end);
  end if;
  if facts ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  insert into messaging.receipt_sends as s (business_id, job_id, asked_at)
  values (ask_receipt.business, ask_receipt.job, now())
  on conflict (business_id, job_id) do update
    set asked_at = excluded.asked_at, sent_at = null, waits_until = null, failed_at = null;
  -- A new sendId each time: it is in the email's idempotency key, so sending again is a new email.
  perform platform.add_event(ask_receipt.business, 'JobDone', now(), jsonb_build_object(
    'jobId', ask_receipt.job, 'eventId', closed ->> 'eventId', 'sendId', platform.uuid_v7()));
  return jsonb_build_object('outcome', 'asked',
                            'inbox', encode(messaging.email_hash(facts ->> 'to'), 'hex'));
end
$$;

-- As 20261231090000, but a job not paid yet has no amount to correct.
create or replace function jobs.correct_check(business uuid, job uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current jobs.jobs;
begin
  if not platform.can(correct_check.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can correct one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = correct_check.job and j.business_id = correct_check.business
     and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' or current.import_id is not null
     or current.amount_cents is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Waits for a "Close week" of this tech in flight, so the correction lands wholly before the
  -- close (and is settled by it) or after it (open week), never half in.
  perform ledger.lock_tech_week(correct_check.business, current.tech_id);
  return jsonb_build_object('outcome', 'ok');
end
$$;

-- As 20261231090000, but a job not paid yet has no amount to correct.
create or replace function jobs.correction_peek(business uuid, job uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(correction_peek.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can preview a correction'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = correction_peek.job and j.business_id = correction_peek.business
     and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status <> 'done' or saved.import_id is not null
     or saved.amount_cents is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object(
    'outcome', 'ready', 'amount_cents', saved.amount_cents,
    'tech_share_cents', saved.tech_share_cents, 'business_share_cents', saved.business_share_cents,
    'tech_percent', saved.tech_percent, 'paid_to', saved.paid_to,
    'tax_basis_points', saved.tax_basis_points, 'tax_cents', coalesce(saved.tax_cents, 0),
    'tech_shares_tax', coalesce(saved.tech_shares_tax, false),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('cost_cents', p.cost_cents,
                                                           'paid_by', p.paid_by) order by p.line)
                         from jobs.job_parts p where p.job_id = saved.id), '[]'));
end
$$;

-- Lists -------------------------------------------------------------------------------------------

-- As 20270102000000, but with `not_paid`.
create or replace function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean, unpaid jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', job.id, 'business_id', job.business_id, 'number', job.number, 'status', job.status,
    'urgent', job.urgent,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                   from jobs.job_types t
                  where t.business_id = job.business_id and t.id = job.job_type_id),
    'customer_id', jobs.customer_id_seen(job),
    'customer_name', case when contact
      then coalesce(jobs.contact_seen(job) ->> 'name', job.imported_customer_name) end,
    'address', case when contact then job.address end,
    'tech_id', job.tech_id,
    'tech_name', case when job.tech_id is not null
      then identity.member_name(job.business_id, job.tech_id) else job.imported_tech_name end,
    'imported', job.import_id is not null,
    'start', start, 'closed_at', job.closed_at,
    'planned_start', case when job.status = 'done' and job.scheduled_at is distinct from start
      then jobs.planned_other_day(job.scheduled_at, start,
                                  identity.business_time_zone(job.business_id)) end,
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'tax_cents', case when job.status = 'done' then coalesce(job.tax_cents, 0) end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid,
    'not_paid', jobs.not_paid(job),
    -- For the export, never in an answer to the apps.
    'is_copy', job.is_copy)
$$;

-- As 20270103030000, but with `not_paid`.
create or replace function jobs.board_row(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'number', saved.number, 'status', saved.status, 'urgent', saved.urgent,
    'scheduled_at', saved.scheduled_at,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'customer_name', seen.contact ->> 'name',
    'address', case when seen.contact is not null then saved.address end,
    'tech_id', saved.tech_id,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'since', case when saved.closed_at is not null then saved.closed_at
                  when saved.tech_id is not null then saved.status_changed_at
                  else saved.created_at end,
    'offered_to', case when saved.status = 'offered'
                       then cardinality(dispatch.open_offer_tech_ids(saved.business_id, saved.id))
                       else 0 end,
    'quoted_price_cents', saved.quoted_price_cents,
    'duration_minutes', saved.duration_minutes,
    'amount_cents', case when saved.status = 'done' then saved.amount_cents end,
    'tax_cents', case when saved.status = 'done' then coalesce(saved.tax_cents, 0) end,
    'payment_method', case when saved.status = 'done' then saved.payment_method end,
    'not_paid', jobs.not_paid(saved))
  from (select case when platform.can(saved.business_id, 'customer.view')
                    then customers.contact_by_id(saved.business_id, saved.customer_id) end as contact
        -- Kept apart, or Postgres would ask twice for each row.
        offset 0) seen
$$;

-- As 20261231090000, but with `not_paid`.
create or replace function jobs.job_detail(business uuid, job uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  saved jobs.jobs;
  contact jsonb;
  given_back jsonb;
  emails jsonb;
begin
  if not platform.can(job_detail.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads its detail'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_detail.job and j.business_id = job_detail.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if platform.can(saved.business_id, 'customer.view') then
    contact := customers.contact_by_id(saved.business_id, saved.customer_id);
  end if;
  if saved.status in ('new', 'offered') then
    given_back := dispatch.last_hand_back(saved.business_id, saved.id);
    if given_back is not null and not exists (
         select 1 from jobs.job_events e
          where e.business_id = saved.business_id and e.job_id = saved.id
            and e.occurred_at > (given_back ->> 'at')::timestamptz
            and e.to_status not in ('new', 'offered')) then
      given_back := jsonb_build_object(
        'tech_name', identity.member_name(saved.business_id, (given_back ->> 'tech_id')::uuid),
        'reason', given_back -> 'reason', 'at', given_back -> 'at');
    else
      given_back := null;
    end if;
  end if;
  if saved.status = 'done' and contact is not null then
    emails := messaging.done_job_emails(saved.business_id, saved.id);
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'number', saved.number,
    'status', saved.status, 'urgent', saved.urgent, 'scheduled_at', saved.scheduled_at,
    'created_at', saved.created_at, 'lead_source', saved.lead_source,
    'job_type_id', saved.job_type_id, 'duration_minutes', saved.duration_minutes,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon,
                                           'price_min_cents', t.price_min_cents,
                                           'price_max_cents', t.price_max_cents,
                                           'duration_minutes', t.duration_minutes)
                   from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id, 'quoted_price_cents', saved.quoted_price_cents,
    'tax_basis_points', saved.tax_basis_points,
    'job_percent', case when platform.can(saved.business_id, 'team.manage')
                        then saved.job_percent end,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id)
                      else saved.imported_tech_name end,
    'customer', case when contact is not null
                     then contact || jsonb_build_object('id', jobs.customer_id_seen(saved),
                                                   'address', saved.address, 'notes', saved.notes)
                     end,
    'custom_field_list', case when contact is not null then jobs.custom_field_list(saved)
                              else '[]'::jsonb end,
    'open_offers', case when saved.status = 'offered' then (
                     select coalesce(jsonb_agg(jsonb_build_object(
                              'tech_id', o.tech_id, 'tech_name', o.tech_name, 'sent_at', o.sent_at)
                              order by o.sent_at, o.tech_name, o.tech_id), '[]')
                       from (select x.tech_id, x.sent_at,
                                    identity.member_name(saved.business_id, x.tech_id) as tech_name
                               from dispatch.open_offers_of(saved.business_id, saved.id) x) o)
                   else '[]'::jsonb end,
    'declined_tech_ids', case when saved.status in ('new', 'offered') then (
                           select coalesce(jsonb_agg(d.tech_id order by d.tech_id), '[]')
                             from dispatch.declined_offers_of(saved.business_id, saved.id) d)
                         else '[]'::jsonb end,
    'given_back', coalesce(given_back, 'null'::jsonb),
    'customer_not_told', contact is not null and jobs.customer_not_told(saved),
    'receipt', emails -> 'receipt',
    'receipt_waits_until', emails -> 'receipt_waits_until',
    'receipt_failed_at', emails -> 'receipt_failed_at',
    'review_request_waits_until', emails -> 'review_request_waits_until',
    'imported', jobs.imported_answer(saved),
    'not_paid', jobs.not_paid(saved),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;

-- As 20261227170000, but `only_unpaid` and `unpaid_cents` take jobs closed as not paid too. With an invoice sent, its
-- total is what is owed.
create or replace function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer, lead_sources text[] default null,
  weekdays integer[] default null, hours integer[] default null, done_from timestamptz default null,
  done_to timestamptz default null, cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null
) returns jsonb
language sql stable security definer set search_path = '' set jit = off as $$
  with rights as materialized (
    select platform.my_business_ids_with('job.view_all') as see_all,
           platform.my_business_ids_with('customer.view') as see_customers
  ),
  owed as materialized (
    select o.* from jobs.my_unpaid_invoices(search_jobs.business) o
  ),
  matched as materialized (
    select m.job, m.start, m.contact, owed.invoice as unpaid,
           -- The test spares a call on every other row.
           case when (m.job).status = 'done' and (m.job).amount_cents is null then jobs.not_paid(m.job) end as not_paid from jobs.matching_jobs(
      search_jobs.business, search_jobs.term, search_jobs.statuses, search_jobs.tech_ids,
      search_jobs.job_type_ids, search_jobs.customer, search_jobs.methods, search_jobs.min_cents,
      search_jobs.max_cents, search_jobs.from_at, search_jobs.to_at, search_jobs.lead_sources,
      search_jobs.weekdays, search_jobs.hours, search_jobs.done_from, search_jobs.done_to,
      search_jobs.cancel_kinds, search_jobs.canceled_from, search_jobs.canceled_to) m
      left join owed on owed.business_id = (m.job).business_id and owed.job_id = (m.job).id
     where owed.invoice is not null or search_jobs.only_unpaid is not true
        or case when (m.job).status = 'done' and (m.job).amount_cents is null
                then jobs.not_paid(m.job) end is not null
  ),
  page as (
    select m.* from matched m
     where search_jobs.after_start is null
        or (m.start, (m.job).id) < (search_jobs.after_start, search_jobs.after_id)
     order by m.start desc, (m.job).id desc
     limit least(greatest(search_jobs.page_size, 1), 101)
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(
                jobs.list_row(p.job, p.start, p.contact, p.unpaid) || jsonb_build_object(
                  'quoted_price_cents', case when (p.job).status not in ('done', 'canceled')
                                              and (p.job).business_id = any (r.see_all)
                    then (p.job).quoted_price_cents end,
                  'notes', case when search_jobs.customer is not null
                                 and (p.job).business_id = any (r.see_all)
                                 and (p.job).business_id = any (r.see_customers)
                    then (p.job).notes end)
                order by p.start desc, (p.job).id desc), '[]') from page p cross join rights r),
    'totals', (select coalesce(jsonb_agg(jsonb_build_object(
                 'business_id', x.business_id, 'jobs', x.jobs, 'amount_cents', x.amount_cents,
                 'tax_cents', x.tax_cents,
                 'unpaid_cents', x.unpaid_cents)
               order by x.business_id), '[]')
                 from (select (m.job).business_id, count(*) as jobs,
                              coalesce(sum((m.job).amount_cents)
                                filter (where (m.job).status = 'done'), 0) as amount_cents,
                              coalesce(sum((m.job).tax_cents)
                                filter (where (m.job).status = 'done'), 0) as tax_cents,
                              coalesce(sum((coalesce(m.unpaid, m.not_paid) ->> 'total_cents')::bigint), 0) as unpaid_cents
                         from matched m group by 1) x))
$$;

-- As 20261228170000, but a job closed as not paid is unpaid, as one with a sent invoice is. With both, the invoice's
-- total is what is owed.
create or replace function jobs.jobs_table(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz,
  only_needs_you boolean, at timestamptz, after_place integer, after_days_ago integer,
  after_start timestamptz, after_id uuid, page_size integer,
  cancel_kinds text[] default null,
  canceled_from timestamptz default null, canceled_to timestamptz default null,
  only_unpaid boolean default null, with_unpaid boolean default null,
  waiting_of_last integer default null, job_number integer default null
) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  zone text;
  moment timestamptz := coalesce(jobs_table.at, now());
  today date;
  day_start timestamptz;
  see_phones boolean := platform.can(jobs_table.business, 'team.manage');
  -- An estimate asks job.close, as jobs.my_unpaid_invoices does for an invoice.
  see_waiting boolean := jobs_table.waiting_of_last is not null
                         and platform.can(jobs_table.business, 'job.close');
  answer jsonb;
begin
  if not platform.can(jobs_table.business, 'job.view_all') then
    raise exception 'no job.view_all in this business' using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(jobs_table.business);
  today := (moment at time zone zone)::date;
  day_start := today::timestamp at time zone zone;

  with owed as materialized (
    select o.*, case when jobs_table.with_unpaid then (o.invoice ->> 'total_cents')::bigint end as cents
      from jobs.my_unpaid_invoices(jobs_table.business) o
  ),
  -- Not read at all without the filter: a null limit would read every estimate.
  waiting as materialized (
    select e.job_id, e.total_cents as cents
      from jobs.last_estimates(jobs_table.business, jobs_table.waiting_of_last) e
     where see_waiting and e.result = 'waiting'
  ),
  -- Read once: closed jobs are most of the rows.
  not_paid as materialized (
    select c.job_id, c.price_cents from jobs.unpaid_closes c
     where c.business_id = jobs_table.business and c.paid_at is null
  ),
  found as materialized (
    -- Every status: needs_you_jobs counts them all. Closed jobs, most rows, skip the slow call.
    select m.job, m.start, m.contact, owed.invoice as unpaid,
           not_paid.job_id is not null as is_not_paid,
           case when waiting.job_id is null then coalesce(owed.cents, agreed.cents) end as unpaid_cents,
           waiting.cents as waiting_cents,
           (m.start at time zone zone)::date as day,
           case when (m.job).status not in ('done', 'canceled')
             then jobs.needs_you((m.job).status, m.start, (m.job).status_changed_at, moment,
                                 day_start)
                when (m.job).status = 'done' and (owed.cents is not null or agreed.cents is not null)
                  then 'unpaid' end as reason,
           coalesce(waiting.cents, owed.cents, agreed.cents, case (m.job).status
             when 'done' then (m.job).amount_cents + coalesce((m.job).tax_cents, 0)
             when 'canceled' then 0 else (m.job).quoted_price_cents end, 0) as cents
      from jobs.matching_jobs(
      jobs_table.business, jobs_table.term, null, jobs_table.tech_ids, jobs_table.job_type_ids,
      jobs_table.customer, jobs_table.methods, jobs_table.min_cents, jobs_table.max_cents,
      jobs_table.from_at, jobs_table.to_at, jobs_table.lead_sources, jobs_table.weekdays,
      jobs_table.hours, jobs_table.done_from, jobs_table.done_to,
      jobs_table.cancel_kinds, jobs_table.canceled_from, jobs_table.canceled_to) m
      left join owed on owed.business_id = (m.job).business_id and owed.job_id = (m.job).id
      left join waiting on waiting.job_id = (m.job).id
      left join not_paid on not_paid.job_id = (m.job).id
      -- 0 with no price yet: still unpaid. Null for an app that doesn't know unpaid.
      cross join lateral (
        select case when jobs_table.with_unpaid and not_paid.job_id is not null
                 then coalesce(not_paid.price_cents
                               + (not_paid.price_cents * coalesce((m.job).tax_basis_points, 0) + 5000) / 10000, 0)
                 end as cents) agreed
     where (waiting.job_id is not null or jobs_table.waiting_of_last is null)
       and ((m.job).number = jobs_table.job_number or jobs_table.job_number is null)
  ),
  listed as materialized (
    select f.*,
           case when f.reason = 'late' then 0 when f.reason = 'no_tech' then 1
                when f.reason in ('not_closed', 'unpaid') then 2 when f.day = today then 3
                when f.day > today then 4 else 5 end as place,
           case when f.reason = 'unpaid' then 1
                when f.reason is null and f.day < today then today - f.day else 0 end as days_ago
      from found f
     where (jobs_table.statuses is null or (f.job).status = any (jobs_table.statuses))
       and (f.reason is not null or jobs_table.only_needs_you is not true)
       and (f.unpaid is not null or f.is_not_paid or jobs_table.only_unpaid is not true)
  ),
  page as (
    select l.* from listed l
     where jobs_table.after_id is null
        or (l.place, l.days_ago, l.start, (l.job).id)
           > (jobs_table.after_place, jobs_table.after_days_ago, jobs_table.after_start,
              jobs_table.after_id)
     order by l.place, l.days_ago, l.start, (l.job).id
     limit least(greatest(jobs_table.page_size, 1), 101)
  ),
  groups as (
    select case when l.reason is null then l.day end as day, count(*) as jobs,
           sum(l.cents) as cents, min(l.place) as place, min(l.days_ago) as days_ago
      from listed l group by 1
  )
  select jsonb_build_object(
    'moment', moment, 'time_zone', zone, 'today', today,
    'items', (select coalesce(jsonb_agg(
                jobs.list_row(p.job, p.start, p.contact, p.unpaid) || jsonb_build_object(
                  'day', p.day, 'needs_you', p.reason, 'place', p.place, 'days_ago', p.days_ago,
                  'late_since', jobs.late_since((p.job).status, p.start,
                                                (p.job).status_changed_at, moment),
                  'quoted_price_cents', case when (p.job).status not in ('done', 'canceled')
                    then (p.job).quoted_price_cents end,
                  'waiting_estimate_cents', p.waiting_cents,
                  'tech_phone', case when see_phones
                                      and (p.job).status in ('accepted', 'on_the_way', 'arrived')
                    then identity.member_phone((p.job).business_id, (p.job).tech_id) end)
                order by p.place, p.days_ago, p.start, (p.job).id), '[]') from page p),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object(
                 'day', g.day, 'jobs', g.jobs, 'total_cents', g.cents)
               order by g.place, g.days_ago, g.day), '[]')
                 from groups g
                where exists (select 1 from page p
                               where (case when p.reason is null then p.day end)
                                     is not distinct from g.day)),
    'totals', (select jsonb_build_object(
                 'jobs', count(*),
                 'paid_cents', coalesce(sum(l.cents) filter (
                   where (l.job).status = 'done' and l.unpaid_cents is null), 0),
                 'unpaid_cents', coalesce(sum(l.unpaid_cents), 0),
                 'still_to_do_cents', coalesce(sum(l.cents) filter (
                   where (l.job).status <> 'done' and l.unpaid_cents is null), 0))
                 from listed l),
    'needs_you_jobs', (select count(f.reason) from found f),
    'all_jobs', (select count(*) from jobs.jobs j
                  where j.business_id = jobs_table.business and j.deleted_at is null))
    into answer;
  return answer;
end
$$;

-- As 20270103030000, but `owed_jobs` has the jobs closed as not paid too.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  day_board jsonb;
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  day_board := jobs.board_at(board.business, now());
  return day_board || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()),
                          'coming_up', jobs.coming_up(board.business, now()),
                          'left_today', jobs.left_today(board.business, now()),
                          'owed_jobs', case when not platform.can(board.business, 'job.close') then null
                            when jsonb_array_length(day_board -> 'closed') = 0 then '[]'::jsonb
                            else (select coalesce(jsonb_agg(u.job_id), '[]') from jobs.my_unpaid_invoices(board.business) u
                                   where u.job_id in (select (r ->> 'id')::uuid
                                                        from jsonb_array_elements(day_board -> 'closed') r))
                                 || (select coalesce(jsonb_agg(r -> 'id'), '[]')
                                       from jsonb_array_elements(day_board -> 'closed') r
                                      where jsonb_typeof(r -> 'not_paid') = 'object') end);
end
$$;

-- As 20261228160000, but a job closed as not paid is booked at what the customer owes.
create or replace function jobs.today_at(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' set jit = off as $$
declare
  zone text := identity.business_time_zone(today_at.business);
  day date := (today_at.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
  days_to_settle integer :=
    (identity.settle_up_weekday(today_at.business) - extract(dow from day)::integer + 7) % 7;
  see_phones boolean := platform.can(today_at.business, 'team.manage');
  -- Both, as ledger.balances and ledger.fix_requests_page ask. Without one the rest still shows.
  see_balances boolean := platform.can(today_at.business, 'balance.view_own')
    and platform.can(today_at.business, 'balance.view_all');
  owed jsonb := '[]';
  answer jsonb;
begin
  -- Read once: the rows and the total both use it.
  if see_balances then
    select coalesce(jsonb_agg(to_jsonb(b)), '[]') into owed
      from ledger.open_balances(today_at.business) b;
  end if;

  with open_jobs as materialized (
    select j as job, s.start,
           jobs.needs_you(j.status, s.start, j.status_changed_at, today_at.at, day_start) as reason
      from jobs.jobs j
      cross join lateral (select jobs.job_start(j.scheduled_at, j.created_at) as start) s
     where j.business_id = today_at.business and j.deleted_at is null
       and j.status not in ('done', 'canceled')
  ),
  not_closed as (
    select count(*)::integer as jobs, min(o.start) as since,
           (array_agg(o.job order by o.start, (o.job).id))[1] as job,
           case when count(distinct (o.job).tech_id) = 1 then min((o.job).tech_id::text)::uuid end as tech_id
      from open_jobs o where o.reason = 'not_closed'
    having count(*) > 0
  ),
  needs as (
    select case o.reason when 'late' then 0 else 1 end as place, o.start as sort_at, null::text as sort_name,
           (o.job).id as id, o.job, jsonb_build_object('reason', o.reason) as more
      from open_jobs o where o.reason in ('late', 'no_tech')
    union all
    select 2, n.since, null, (n.job).id, n.job, jsonb_build_object(
             'reason', 'not_closed', 'jobs', n.jobs, 'since_day', (n.since at time zone zone)::date,
             'tech_name', identity.member_name(today_at.business, n.tech_id))
      from not_closed n
    union all
    select 3, q.asked_at, null, q.id, j, jsonb_build_object(
             'reason', 'question', 'tech_name', q.tech_name, 'asked_at', q.asked_at)
      from ledger.open_questions(today_at.business) q
      join jobs.jobs j on j.business_id = today_at.business and j.id = q.job_id and j.deleted_at is null
     where see_balances
    union all
    select 4, null, b ->> 'tech_name', (b ->> 'tech_id')::uuid, null, b || '{"reason": "balance"}'
      from jsonb_array_elements(owed) b
     where days_to_settle = 0
  ),
  listed as (
    select n.* from needs n order by n.place, n.sort_at, n.sort_name, n.id limit 50
  ),
  techs as (
    select ids.id, identity.member_name(today_at.business, ids.id) as name,
           identity.off_until(today_at.business, ids.id, today_at.at) as off_until
      from unnest(identity.accepter_ids(today_at.business)) ids(id)
  ),
  -- The job a tech last set off to or reached today, else today's first accepted job whose start
  -- has passed. One left open from an earlier day only needs closing: the tech is not there.
  at_work as (
    select distinct on ((o.job).tech_id) (o.job).tech_id as tech_id, o.job, o.start
      from open_jobs o
     where ((o.job).status in ('on_the_way', 'arrived')
            and greatest(o.start, (o.job).status_changed_at) >= day_start)
        or ((o.job).status = 'accepted' and o.start >= day_start and o.start <= today_at.at)
     order by (o.job).tech_id, (o.job).status = 'accepted',
              case when (o.job).status <> 'accepted' then (o.job).status_changed_at end desc,
              o.start, (o.job).id
  ),
  next_up as (
    select (o.job).tech_id as tech_id, min(o.start) as start from open_jobs o
     where (o.job).status = 'accepted' and o.start > today_at.at and o.start < day_end
     group by 1
  )
  select jsonb_build_object(
    'needs_you', (select coalesce(jsonb_agg(
        l.more
        || case when (l.job).id is null then '{}' else
             jsonb_build_object('job', jobs.board_row(l.job)) end
        || case when l.place = 0 then jsonb_build_object(
             'late_since', jobs.late_since((l.job).status, l.sort_at, (l.job).status_changed_at,
                                           today_at.at),
             'tech_phone', case when see_phones
               then identity.member_phone(today_at.business, (l.job).tech_id) end) else '{}' end
        order by l.place, l.sort_at, l.sort_name, l.id), '[]') from listed l),
    'needs_you_count', (select count(*) from needs),
    'techs', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', t.id, 'name', t.name,
                 'phone', case when see_phones then identity.member_phone(today_at.business, t.id) end,
                 'available', dispatch.is_available(today_at.business, t.id) and t.off_until is null,
                 'off_until', t.off_until,
                 'now', case when w.tech_id is not null
                   then jsonb_build_object('job', jobs.board_row(w.job), 'start', w.start) end,
                 'free_until', case when w.tech_id is null then n.start end)
               order by t.name, t.id), '[]')
                from techs t
                left join at_work w on w.tech_id = t.id
                left join next_up n on n.tech_id = t.id),
    'totals', (select jsonb_build_object(
                 'jobs', count(*),
                 'done', count(*) filter (where j.status = 'done'),
                 'in_progress', count(*) filter (where j.status in ('on_the_way', 'arrived')),
                 'booked_cents', coalesce(sum(case when j.status = 'done' then coalesce(j.amount_cents + coalesce(j.tax_cents, 0),
                                                                                 (jobs.not_paid(j) ->> 'total_cents')::bigint)
                                                   else j.quoted_price_cents end), 0),
                 'techs_owe_cents', case when see_balances then
                   (select coalesce(sum(-(b ->> 'balance_cents')::bigint), 0)
                      from jsonb_array_elements(owed) b where (b ->> 'balance_cents')::bigint < 0) end)
                 from jobs.jobs j
                where j.business_id = today_at.business and j.deleted_at is null
                  and j.status <> 'canceled'
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) >= day_start
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) < day_end),
    'settle_up_on', day + days_to_settle)
    into answer;
  return answer;
end
$$;

-- As 20261224183000, but it counts jobs closed as not paid more than 7 days ago too, each job once.
create or replace function jobs.unpaid_waiting(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(unpaid_waiting.business);
  today date := (unpaid_waiting.at at time zone zone)::date;
begin
  if not platform.can(unpaid_waiting.business, 'job.close') then
    return null;
  end if;
  return (
    with sent as materialized (select * from documents.unpaid_sent(unpaid_waiting.business))
    select jsonb_build_object('invoices', count(*), 'total_cents', sum(u.total_cents))
      from (
        select s.job_id, s.sent_at as since, s.total_cents
          from sent s
        union all
        select c.job_id, null, null
          from jobs.unpaid_closes c
         where c.business_id = unpaid_waiting.business and c.paid_at is null
           and not exists (select 1 from sent s where s.job_id = c.job_id)) w
      join jobs.jobs j on j.business_id = unpaid_waiting.business and j.id = w.job_id
     cross join lateral (
       select coalesce(w.total_cents, (jobs.not_paid(j) ->> 'total_cents')::bigint, 0) as total_cents) u
     where j.status = 'done' and j.deleted_at is null
       and today - (coalesce(w.since, j.closed_at) at time zone zone)::date > 7
    having count(*) > 0);
end
$$;

-- Reports count money the customers paid -----------------------------------------------------------

-- As 20261231090000, but paid jobs only.
create or replace function jobs.done_in(business uuid, from_at timestamptz, to_at timestamptz)
returns TABLE(id uuid, closed_at timestamptz, tech_id uuid, job_type_id uuid, job_type_name text, amount_cents bigint, profit_cents bigint, payment_method text, paid_to text, lead_source text, job_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select j.id, j.closed_at, j.tech_id, j.job_type_id, t.name, j.amount_cents,
         -- 0 when the file doesn't say what was kept.
         coalesce(j.business_share_cents
                  - coalesce((select sum(p.cost_cents) from jobs.job_parts p
                               where p.business_id = j.business_id and p.job_id = j.id
                                 and p.paid_by = 'business'), 0), 0)::bigint,
         j.payment_method, j.paid_to, j.lead_source,
         case when j.import_id is null then coalesce(j.scheduled_at, j.created_at) end
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = done_in.business and j.deleted_at is null and j.status = 'done'
     and j.amount_cents is not null
     and j.closed_at >= done_in.from_at and j.closed_at < done_in.to_at
$$;

-- As 20261231090000, but of done jobs the paid ones only.
create or replace function jobs.closed_rows_in(business uuid, from_at timestamptz, to_at timestamptz)
returns TABLE(id uuid, status text, closed_at timestamptz, tech_id uuid, job_type_id uuid, amount_cents bigint, tech_share_cents bigint, business_share_cents bigint, parts_business_cents bigint, parts_tech_cents bigint, share_unknown boolean)
language sql
stable
set search_path = ''
as $$
  select j.id, j.status, j.closed_at, j.tech_id, j.job_type_id, j.amount_cents,
         case when j.status = 'done' then coalesce(j.tech_share_cents, 0) end,
         case when j.status = 'done' then coalesce(j.business_share_cents, 0) end,
         coalesce(p.by_business, 0)::bigint, coalesce(p.by_tech, 0)::bigint,
         j.status = 'done' and j.business_share_cents is null
    from jobs.jobs j
    left join lateral (
      select sum(x.cost_cents) filter (where x.paid_by = 'business') as by_business,
             sum(x.cost_cents) filter (where x.paid_by = 'tech') as by_tech
        from jobs.job_parts x
       where x.business_id = j.business_id and x.job_id = j.id and j.business_share_cents is not null) p on true
   where j.business_id = closed_rows_in.business and j.deleted_at is null
     and (j.status = 'canceled' or (j.status = 'done' and j.amount_cents is not null))
     and j.closed_at >= closed_rows_in.from_at and j.closed_at < closed_rows_in.to_at
$$;

-- As 20261223205000, but of done jobs the paid ones only.
create or replace function jobs.closed_by_tech_in(business uuid, tech uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, status text, closed_at timestamptz, job_type_id uuid, amount_cents bigint,
               parts_cents bigint, tech_percent smallint, earnings_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.status, j.closed_at, j.job_type_id, j.amount_cents, p.all_cents, j.tech_percent,
         j.tech_share_cents - p.tech_cents
    from jobs.jobs j
   cross join lateral (
     select coalesce(sum(l.cost_cents), 0)::bigint as all_cents,
            coalesce(sum(l.cost_cents) filter (where l.paid_by = 'tech'), 0)::bigint as tech_cents
       from jobs.job_parts l
      where l.business_id = j.business_id and l.job_id = j.id) p
   where j.business_id = closed_by_tech_in.business and j.tech_id = closed_by_tech_in.tech
     and j.deleted_at is null and j.status in ('done', 'canceled')
     and (j.status = 'canceled' or j.amount_cents is not null)
     and j.closed_at >= closed_by_tech_in.from_at and j.closed_at < closed_by_tech_in.to_at
$$;

-- As 20261215003000, but paid jobs only.
create or replace function jobs.done_by_tech_in(business uuid, tech uuid, from_at timestamptz, to_at timestamptz)
returns table (id uuid, closed_at timestamptz, job_type_id uuid, job_type_name text, earnings_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, j.job_type_id, t.name,
         (j.tech_share_cents
          - coalesce((select sum(p.cost_cents) from jobs.job_parts p
                       where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0))::bigint
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = done_by_tech_in.business and j.tech_id = done_by_tech_in.tech
     and j.deleted_at is null and j.status = 'done' and j.amount_cents is not null
     and j.closed_at >= done_by_tech_in.from_at and j.closed_at < done_by_tech_in.to_at
$$;

-- As 20261219093000, but paid jobs only.
create or replace function jobs.done_areas_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (tech_id uuid, amount_cents bigint, area text)
language sql stable set search_path = '' as $$
  select j.tech_id, j.amount_cents, coalesce(p.city, p.postal_code)
    from jobs.jobs j
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
   where j.business_id = done_areas_in.business and j.deleted_at is null and j.status = 'done'
     and j.amount_cents is not null
     and j.closed_at >= done_areas_in.from_at and j.closed_at < done_areas_in.to_at
$$;

-- As 20261229130000, but a job not paid yet is a visit that brought 0 so far.
create or replace function jobs.done_by_customer(business uuid, before timestamptz)
returns table (id uuid, customer_id uuid, tech_id uuid, job_type_id uuid, closed_at timestamptz,
               charged_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.customer_id, j.tech_id, j.job_type_id, j.closed_at, coalesce(j.amount_cents, 0)
    from jobs.jobs j
   where j.business_id = done_by_customer.business and j.deleted_at is null and j.status = 'done'
     and not j.is_copy
     and j.closed_at < done_by_customer.before
$$;

-- As 20261227231000, but paid jobs only.
create or replace function jobs.customer_spent(business uuid, ids uuid[])
returns table (customer_id uuid, spent_cents bigint)
language sql stable set search_path = '' as $$
  select j.customer_id, sum(j.amount_cents + coalesce(j.tax_cents, 0))::bigint
    from jobs.jobs j
   where j.customer_id = any (customer_spent.ids) and j.business_id = customer_spent.business
     and j.deleted_at is null and j.status = 'done' and j.amount_cents is not null
   group by j.customer_id
$$;

-- As 20261214203200, but paid jobs only.
create or replace function jobs.last_done_amount(business uuid, customer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select j.amount_cents
    from jobs.jobs j
   where j.business_id = last_done_amount.business
     and j.customer_id = last_done_amount.customer
     and j.status = 'done' and j.amount_cents is not null
     and j.deleted_at is null
   order by j.closed_at desc nulls last, j.id desc
   limit 1
$$;

-- As 20270103020000, but paid jobs only.
create or replace function jobs.offer_money(business uuid, job uuid, tech uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'price_cents', j.quoted_price_cents, 'tax_basis_points', j.tax_basis_points,
           'parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                            where p.business_id = j.business_id and p.job_id = j.id),
           'job_percent', j.job_percent, 'job_type_percent', jobs.job_type_percent(j.business_id, j.job_type_id),
           'usual', case when j.quoted_price_cents is null then u.usual end)
         || identity.split_percents(j.business_id, offer_money.tech)
    from jobs.jobs j
    left join lateral (
      select jsonb_build_object(
               'from_cents', round(percentile_cont(0.25) within group (order by d.amount_cents))::bigint,
               'to_cents', round(percentile_cont(0.75) within group (order by d.amount_cents))::bigint) as usual
        -- 20 of each version of the type first, so each is a short read of jobs_done_by_type.
        from (select r.amount_cents
                from jobs.job_types t
                join jobs.job_types rt on rt.business_id = t.business_id and rt.key = t.key
                cross join lateral (
                  select p.amount_cents, p.closed_at from jobs.jobs p
                   where p.business_id = rt.business_id and p.job_type_id = rt.id and p.status = 'done'
                     and p.amount_cents is not null and p.deleted_at is null and p.closed_at >= now() - interval '1 year'
                   order by p.closed_at desc limit 20) r
               where j.quoted_price_cents is null and t.business_id = j.business_id and t.id = j.job_type_id
               order by r.closed_at desc limit 20) d
      having count(*) >= 5) u on true
   where j.id = offer_money.job and j.business_id = offer_money.business and j.deleted_at is null
$$;

-- As 20261231090000, but a job not paid yet has no amount to compare with a file.
create or replace function jobs.import_facts(business uuid, phones text[], first_day date, last_day date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
begin
  if not platform.can(import_facts.business, 'import.run') then
    raise exception 'only someone who may import reads what a file is compared with'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(import_facts.business);
  return jsonb_build_object(
    'today', (now() at time zone zone)::date,
    'version', jobs.imports_version(import_facts.business),
    'team', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name, t.id), '[]')
               from (select ids.id, identity.member_name(import_facts.business, ids.id) as name
                       from unnest(identity.permission_holder_ids(import_facts.business, 'job.accept')) ids(id)) t
              where t.name is not null),
    'job_types', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.sort, t.name), '[]')
                    from jobs.job_types t
                   where t.business_id = import_facts.business and t.deleted_at is null),
    'known_phones', to_jsonb(customers.known_phones(import_facts.business, import_facts.phones)),
    'saved', (
      with done as materialized (
        select j.id, j.customer_id, j.amount_cents, j.address, j.imported_customer_name,
               (j.closed_at at time zone zone)::date as day
          from jobs.jobs j
         where j.business_id = import_facts.business and j.deleted_at is null and j.status = 'done' and j.amount_cents is not null
           and j.closed_at >= import_facts.first_day::timestamp at time zone zone
           and j.closed_at < (import_facts.last_day + 1)::timestamp at time zone zone
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'day', d.day, 'amount_cents', d.amount_cents, 'phone', c.phone,
               'customer', coalesce(c.name, d.imported_customer_name),
               'address', nullif(nullif(d.address, 'No address'), 'erased'))), '[]')
        from done d
        left join customers.contacts_of(import_facts.business, array(select x.customer_id from done x)) c
          on c.id = d.customer_id));
end
$$;

-- Money, Jobs to settle: what customers owe is a sent invoice or a job closed as not paid -----------------

create function jobs.not_paid_jobs(business uuid)
returns table (job_id uuid, closed_at timestamptz, owed jsonb)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, jobs.not_paid(j)
    from jobs.unpaid_closes c
    join jobs.jobs j on j.business_id = c.business_id and j.id = c.job_id and j.deleted_at is null
   where c.business_id = not_paid_jobs.business and c.paid_at is null
$$;

-- As 20261229110000, but the customers group has the jobs closed as not paid too, each job once.
create or replace function ledger.jobs_to_settle(business uuid, per_group integer) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off
  set plan_cache_mode = force_custom_plan as $$
declare
  zone text;
  today date;
  sees_customers_owe boolean;
  sees_tax boolean;
  owners uuid[];
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(jobs_to_settle.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(jobs_to_settle.business, 'balance.view_all') then
    raise exception 'only someone who sees every balance reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers_owe := platform.can(jobs_to_settle.business, 'job.close');
  sees_tax := platform.can(jobs_to_settle.business, 'job.view_all');
  zone := identity.business_time_zone(jobs_to_settle.business);
  today := (now() at time zone zone)::date;
  owners := identity.owner_ids(jobs_to_settle.business);
  return (
    with open_moves as materialized (
      -- The same open entries as ledger.balances, summed per job; every entry has a job.
      select s.tech_id, s.job_id, s.cents
        from (select e.tech_id, e.job_id, sum(e.cents)::bigint as cents,
                     sum(sum(e.cents)) over (partition by e.tech_id) as balance
                from ledger.entries e
               where e.business_id = jobs_to_settle.business
                 and not exists (select 1 from ledger.settlement_entries se
                                  where se.business_id = jobs_to_settle.business and se.entry_id = e.id)
               group by e.tech_id, e.job_id) s
       where s.tech_id <> all (owners) or (s.balance <> 0 and s.cents <> 0)
    ), invoices as materialized (
      -- A sent invoice says what is owed; without one the close does, 0 while it has no price.
      select coalesce(u.job_id, w.job_id) as job_id, coalesce(u.sent_at, w.closed_at) as sent_at,
             coalesce(u.total_cents, (w.owed ->> 'total_cents')::bigint, 0) as total_cents,
             u.invoice_id, u.number, case when sees_tax then u.tax_cents end as tax_cents,
             -- The rate and the tax are for whoever may see a job's money.
             case when sees_tax or w.owed is null then w.owed
               else w.owed || '{"amount_cents": null, "tax_basis_points": null, "tax_cents": null}' end as owed
        from documents.unpaid_sent(jobs_to_settle.business) u
        full join jobs.not_paid_jobs(jobs_to_settle.business) w on w.job_id = u.job_id
       where sees_customers_owe
    ), job_rows as materialized (
      select r.* from jobs.money_rows(jobs_to_settle.business, array(
        select o.job_id from open_moves o
        union select i.job_id from invoices i)) r
    ), unpaid as materialized (
      select i.job_id, i.total_cents, i.invoice_id, i.number as invoice_number, i.tax_cents, i.owed,
             greatest(today - (i.sent_at at time zone zone)::date, 0) as days,
             row_number() over (order by i.sent_at, i.number, i.job_id) as place
        from invoices i
        join job_rows r on r.id = i.job_id and r.done
    ), techs as (
      select o.tech_id, identity.member_name(jobs_to_settle.business, o.tech_id) as tech_name,
             sum(o.cents)::bigint as total_cents, count(*) as job_count
        from open_moves o
       group by o.tech_id
    ), lines as (
      select null::uuid as group_tech, u.job_id, u.total_cents as cents, u.place,
             case when u.invoice_id is not null then
               jsonb_build_object('id', u.invoice_id, 'number', u.invoice_number, 'days', u.days,
                                  'tax_cents', u.tax_cents) end as invoice, u.owed,
             exists (select 1 from open_moves o where o.job_id = u.job_id) as both_open
        from unpaid u
      union all
      select o.tech_id, o.job_id, o.cents,
             row_number() over (partition by o.tech_id order by r.closed_at desc, r.number desc),
             null, null, exists (select 1 from unpaid u where u.job_id = o.job_id)
        from open_moves o
        join job_rows r on r.id = o.job_id
    ), shown as (
      select l.group_tech, jsonb_agg(jsonb_build_object(
               'job_id', r.id, 'job_number', r.number, 'job_type_name', r.job_type_name,
               'customer_name', r.customer_name, 'address', r.address, 'closed_at', r.closed_at,
               'tech_id', r.tech_id,
               'tech_name', identity.member_name(jobs_to_settle.business, r.tech_id),
               -- 0 on an owner's job means no split; an old split still shows.
               'tech_percent', case when r.tech_percent <> 0 or r.tech_id <> all (owners)
                                    then r.tech_percent end,
               'tax_cents', r.tax_cents,
               'cents', l.cents, 'both_open', l.both_open,
               -- Only a job whose tech side is closed; an owner's job without a split has none.
               'settled_at', case when l.group_tech is null and not l.both_open then (
                 select max(s.closed_at)
                   from ledger.entries e
                   join ledger.settlement_entries se on se.business_id = e.business_id and se.entry_id = e.id
                   join ledger.settlements s on s.business_id = e.business_id and s.id = se.settlement_id
                  where e.business_id = jobs_to_settle.business and e.job_id = r.id
                    and (e.cents <> 0 or r.tech_id <> all (owners))) end,
               'invoice', l.invoice, 'not_paid', l.owed) order by l.place) as jobs
        from lines l
        join job_rows r on r.id = l.job_id
       where l.place <= jobs_to_settle.per_group
       group by l.group_tech
    ), groups as (
      select 0 as part, null::uuid as tech_id, null::text as tech_name,
             sum(u.total_cents)::bigint as total_cents, count(*) as job_count
        from unpaid u
      having count(*) > 0
      union all
      select 1, t.tech_id, t.tech_name, t.total_cents, t.job_count from techs t
    )
    select jsonb_build_object(
      'outcome', 'ok',
      'counts', jsonb_build_object(
        'all', (select count(*) from (select o.job_id from open_moves o
                                      union select u.job_id from unpaid u) a),
        'techs', (select count(distinct o.job_id) from open_moves o),
        'customers', (select count(*) from unpaid)),
      'totals', jsonb_build_object(
        'techs_owe_cents', (select coalesce(sum(-t.total_cents), 0) from techs t where t.total_cents < 0),
        'you_owe_cents', (select coalesce(sum(t.total_cents), 0) from techs t where t.total_cents > 0),
        'customers_owe_cents', case when sees_customers_owe
                                    then (select coalesce(sum(u.total_cents), 0) from unpaid u) end),
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'kind', case g.part when 0 then 'customers' else 'tech' end,
                 'tech_id', g.tech_id, 'tech_name', g.tech_name, 'total_cents', g.total_cents,
                 'job_count', g.job_count,
                 'settled_at', (select max(s.closed_at) from ledger.settlements s
                                 where s.business_id = jobs_to_settle.business and s.tech_id = g.tech_id),
                 'jobs', coalesce(w.jobs, '[]'))
                 order by g.part, abs(g.total_cents) desc, g.tech_name, g.tech_id), '[]')
          from groups g
          left join shown w on w.group_tech is not distinct from g.tech_id)));
end
$$;

-- Doors that took every done job for a paid one ------------------------------------------------------

-- As 20261215103400, but a job not paid yet has no line to ask about.
create or replace function ledger.own_done_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(own_done_job.business, 'balance.view_own') then
    raise exception 'only someone who sees their balance can ask about a line'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = own_done_job.job and j.business_id = own_done_job.business
     and j.deleted_at is null and j.tech_id = auth.uid()
     for share;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' or current.amount_cents is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok');
end
$$;

-- As 20261226220100, but a job of theirs closed as not paid counts as open: their share is still to come.
create or replace function identity.remove_outside_tech(business uuid, person uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech identity.outside_techs;
begin
  if not platform.can(remove_outside_tech.business, 'team.erase') then
    raise exception 'only someone who erases team members can remove an outside tech'
      using errcode = 'insufficient_privilege';
  end if;
  select * into tech from identity.outside_techs o
   where o.business_id = remove_outside_tech.business and o.user_id = remove_outside_tech.person
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- A retry writes nothing.
  if tech.deleted_at is not null then
    return jsonb_build_object('outcome', 'removed');
  end if;
  -- Jobs before the balance, each in its own statement: a close that commits in between is seen as
  -- an open job or as money, never as neither.
  if exists (select 1 from jobs.jobs j
              where j.business_id = remove_outside_tech.business
                and j.tech_id = remove_outside_tech.person
                and (j.status in ('accepted', 'on_the_way', 'arrived') or jobs.is_not_paid(j.business_id, j.id))
                and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'has_open_job');
  end if;
  if exists (select 1 from ledger.tech_balances(remove_outside_tech.business) b
              where b.tech_id = remove_outside_tech.person and b.cents <> 0) then
    return jsonb_build_object('outcome', 'open_balance');
  end if;
  perform identity.erase_outside_tech_data(remove_outside_tech.business, remove_outside_tech.person,
                                           now());
  -- Ids only (ADR 0011); the changes wrote their own trigger rows.
  perform audit.record(remove_outside_tech.business, auth.uid(), 'team.erase',
                       'identity.erased_members', remove_outside_tech.person, null, null, null);
  return jsonb_build_object('outcome', 'removed');
end
$$;

-- As 20261224130000, but the unpaid days count the jobs closed as not paid with no invoice too, from their close.
create or replace function analytics.money_to_act_on(business uuid, estimates_counted integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  today date;
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the money to act on'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(money_to_act_on.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(money_to_act_on.business, 'analytics.view_all') then
    raise exception 'only someone who sees all analytics reads the money to act on'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(money_to_act_on.business);
  today := (now() at time zone zone)::date;
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', zone,
    'unpaid_days', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'days', d.days, 'invoices', d.invoices, 'total_cents', d.total_cents) order by d.days), '[]')
        from (select today - (u.sent_at at time zone zone)::date as days, count(*) as invoices,
                     sum(u.total_cents) as total_cents
                from (with sent as materialized (select * from documents.unpaid_sent(money_to_act_on.business))
                      select s.sent_at, s.total_cents from sent s
                      union all
                      select n.closed_at, coalesce((n.owed ->> 'total_cents')::bigint, 0)
                        from jobs.not_paid_jobs(money_to_act_on.business) n
                       where not exists (select 1 from sent s where s.job_id = n.job_id)) u
               group by 1) d),
    'estimates', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'result', e.result, 'total_cents', e.total_cents) order by e.sent_at desc), '[]')
        from jobs.last_estimates(money_to_act_on.business, money_to_act_on.estimates_counted) e));
end
$$;

-- Who may call what: jovi_api only the two doors of Mark paid. The rest keeps the grants it had.
revoke execute on function jobs.not_paid(jobs.jobs), jobs.is_not_paid(uuid, uuid), jobs.not_paid_jobs(uuid),
  documents.sent_price(uuid, uuid),
  documents.pay_job_invoice(uuid, uuid, text), jobs.mark_paid_view(uuid, uuid), jobs.mark_paid(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function jobs.mark_paid_view(uuid, uuid), jobs.mark_paid(uuid, uuid, jsonb) to jovi_api;
