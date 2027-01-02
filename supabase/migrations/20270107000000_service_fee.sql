-- B1008, B1009: a service fee, and what the customer pays for a part. amount_cents stays everything the customer pays
-- before tax, so the split, the ledger and the lists don't change: these are lines inside it.
-- Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices
alter table jobs.jobs add column service_fee_cents bigint;
alter table jobs.jobs add constraint jobs_service_fee
  check (service_fee_cents is null or (service_fee_cents > 0 and status = 'done')) not valid;
alter table jobs.job_parts add column customer_cents bigint;
alter table jobs.job_parts add constraint job_parts_customer_cents check (customer_cents > 0) not valid;
comment on column jobs.jobs.service_fee_cents is 'Inside amount_cents, its own line for the customer. Null: none';
comment on column jobs.job_parts.customer_cents is
  'What the customer pays for the whole line, inside the job''s amount. Null: inside the price and on no customer document';

insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'service_fee_cents', false),
  ('jobs.job_parts', 'customer_cents', false);

-- What the customer pays, line by line: never a cost or who paid it. Null: no fee and no customer price, or a later
-- amount too low to hold them, and customer documents say one line.
create function jobs.customer_lines(saved jobs.jobs, price bigint) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('job_cents', customer_lines.price - coalesce((customer_lines.saved).service_fee_cents, 0) - p.cents,
                            'service_fee_cents', coalesce((customer_lines.saved).service_fee_cents, 0),
                            'parts', p.parts)
    from (select coalesce(sum(x.customer_cents), 0)::bigint as cents,
                 coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity,
                                                       'customer_cents', x.customer_cents) order by x.line), '[]') as parts
            from jobs.job_parts x
           where x.business_id = (customer_lines.saved).business_id and x.job_id = (customer_lines.saved).id
             and x.customer_cents is not null) p
   where ((customer_lines.saved).service_fee_cents is not null or p.cents > 0)
     and coalesce((customer_lines.saved).service_fee_cents, 0) + p.cents <= customer_lines.price
$$;

create or replace function jobs.close_answer(saved jobs.jobs)
returns jsonb
language sql
stable
set search_path = ''
AS $$
  select jsonb_build_object(
    'result', case saved.status when 'done' then 'done' else 'customer_canceled' end,
    'closed_at', saved.closed_at, 'closed_by', saved.closed_by,
    'cancel_reason', saved.cancel_reason,
    'not_paid', jobs.not_paid(saved),
    'money', case when saved.amount_cents is not null then jsonb_build_object(
      'amount_cents', saved.amount_cents,
      'tax_basis_points', saved.tax_basis_points, 'tax_cents', coalesce(saved.tax_cents, 0),
      'parts', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.quantity,
                                                             'cost_cents', p.cost_cents, 'paid_by', p.paid_by,
                                                             'customer_cents', p.customer_cents)
                                          order by p.line)
                           from jobs.job_parts p where p.job_id = saved.id), '[]'),
      'customer_lines', jobs.customer_lines(saved, saved.amount_cents),
      'parts_cents', coalesce((select sum(p.cost_cents) from jobs.job_parts p where p.job_id = saved.id), 0),
      'payment_method', saved.payment_method, 'paid_to', saved.paid_to,
      'tech_percent', saved.tech_percent, 'tech_share_cents', saved.tech_share_cents,
      'business_share_cents', saved.business_share_cents,
      'balance_change_cents', ledger.job_move_cents(saved.id)) end)
$$;

create or replace function jobs.lock_closed_money()
returns trigger
language plpgsql
security definer
set search_path = ''
AS $$
declare
  paying boolean;
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  -- The mark is read only for a job with no money yet, so any other update costs the same as before.
  paying := old.amount_cents is null and old.status = 'done' and platform.mark_is_open('jobs.paying', new.id);
  if (new.tech_id, new.closed_at, new.closed_by, new.service_fee_cents)
     is distinct from (old.tech_id, old.closed_at, old.closed_by, old.service_fee_cents)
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

create or replace function jobs.close_job_as(business uuid, job uuid, person uuid, result text, money jsonb, cancel_reason text)
returns jsonb
language plpgsql
set search_path = ''
AS $$
declare
  checked jsonb := jobs.close_check_as(close_job_as.business, close_job_as.job, close_job_as.person, close_job_as.result);
  saved jobs.jobs;
  price bigint;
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
           service_fee_cents = (close_job_as.money ->> 'service_fee_cents')::bigint,
           tech_shares_tax = case when not not_paid
             then coalesce((close_job_as.money ->> 'tech_shares_tax')::boolean, false) end,
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
    perform platform.close_mark('jobs.closing_early');
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by, customer_cents)
    select close_job_as.business, close_job_as.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by', (p ->> 'customer_cents')::bigint
      from jsonb_array_elements(coalesce(close_job_as.money -> 'parts', '[]')) with ordinality as e(p, line);
    price := case when not_paid then (close_job_as.money ->> 'price_cents')::bigint else saved.amount_cents end;
    if coalesce(saved.service_fee_cents, 0)
       + coalesce((select sum(x.customer_cents) from jobs.job_parts x
                    where x.business_id = saved.business_id and x.job_id = saved.id), 0) > price then
      raise exception 'the fee and the parts are above the amount' using errcode = 'invalid_parameter_value';
    end if;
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

create or replace function jobs.receipt_job(business uuid, job uuid)
returns jsonb
language sql
stable security definer
set search_path = ''
AS $$
  select jsonb_build_object(
           'number', j.number,
           'title', (select t.name from jobs.job_types t
                      where t.business_id = j.business_id and t.id = j.job_type_id),
           'address', j.address, 'amountCents', j.amount_cents,
           'taxBasisPoints', coalesce(j.tax_basis_points, 0), 'taxCents', coalesce(j.tax_cents, 0),
           'lines', (select jsonb_build_object('jobCents', l.lines -> 'job_cents',
                                            'serviceFeeCents', l.lines -> 'service_fee_cents',
                                            'parts', (select coalesce(jsonb_agg(jsonb_build_object(
                                                               'name', p.line -> 'name', 'quantity', p.line -> 'quantity',
                                                               'amountCents', p.line -> 'customer_cents') order by p.n), '[]')
                                                        from jsonb_array_elements(l.lines -> 'parts')
                                                             with ordinality as p(line, n)))
                       from (select jobs.customer_lines(j, j.amount_cents) as lines) l where l.lines is not null),
           'paymentMethod', j.payment_method, 'closedAt', j.closed_at,
           'techId', j.tech_id, 'customerId', j.customer_id,
           'eventId', (select e.id from jobs.job_events e
                        where e.business_id = j.business_id and e.job_id = j.id
                          and e.to_status = 'done'
                        order by e.seq desc limit 1))
    from jobs.jobs j
   where j.business_id = receipt_job.business and j.id = receipt_job.job
     and j.deleted_at is null and j.status = 'done' and j.import_id is null
$$;

create or replace function messaging.receipt_page(business uuid, job uuid, inbox text DEFAULT NULL::text)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
AS $$
declare
  shown jsonb := identity.business_for_receipt(receipt_page.business);
  facts jsonb;
begin
  if shown is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_page.business, receipt_page.job);
  if facts is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Fails closed: a done job with no close time counts as expired. The only expiry check; one answer for all
  -- reasons, so a stranger can't tell why.
  if facts ->> 'closedAt' is null
     or now() > greatest((facts ->> 'closedAt')::timestamptz, case when receipt_page.inbox is not null then
                            messaging.receipt_last_send(receipt_page.business, receipt_page.job) end) + interval '7 days'
     or not messaging.still_sent_to(receipt_page.business, (facts ->> 'customerId')::uuid, receipt_page.inbox) then
    return jsonb_build_object('outcome', 'expired',
                              'business', jsonb_build_object('name', shown ->> 'name',
                                                             'phone', shown ->> 'phone'),
                              'logoId', files.current_logo(receipt_page.business));
  end if;
  return jsonb_build_object(
    'outcome', 'found',
    'business', jsonb_build_object('name', shown ->> 'name', 'phone', shown ->> 'phone'),
    'number', facts -> 'number',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.person_name_of(receipt_page.business, (facts ->> 'customerId')::uuid),
    'address', facts ->> 'address',
    'title', facts ->> 'title',
    'amountCents', facts -> 'amountCents',
    'taxBasisPoints', facts -> 'taxBasisPoints',
    'taxCents', facts -> 'taxCents',
    'lines', facts -> 'lines',
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid),
    'logoId', files.current_logo(receipt_page.business));
end
$$;

create or replace function messaging.receipt_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
AS $$
declare
  target jsonb := identity.business_for_email(receipt_email.business);
  shown jsonb := identity.business_for_receipt(receipt_email.business);
  facts jsonb;
  email text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_email.business, receipt_email.job);
  if facts is null or facts ->> 'eventId' is distinct from receipt_email.event::text then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if documents.invoice_emailed(receipt_email.business, receipt_email.job) then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'invoiced');
  end if;
  email := customers.email_of(receipt_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'inbox', encode(messaging.email_hash(email), 'hex'),
    'customerName', customers.person_name_of(receipt_email.business, (facts ->> 'customerId')::uuid),
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'taxCents', (facts -> 'taxCents'),
    'lines', facts -> 'lines',
    'paymentMethod', facts ->> 'paymentMethod',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

create or replace function jobs.job_money(business uuid, job uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
AS $$
declare
  saved jobs.jobs;
begin
  if not platform.can(job_money.business, 'job.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_money.job and j.business_id = job_money.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status <> 'done' or saved.amount_cents is null or saved.import_id is not null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'found', 'money', jsonb_build_object(
    'amount_cents', saved.amount_cents,
    'tax_basis_points', saved.tax_basis_points, 'tax_cents', coalesce(saved.tax_cents, 0),
    'payment_method', saved.payment_method,
    'paid_to', saved.paid_to, 'tech_percent', saved.tech_percent,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'business_name', identity.business_name(saved.business_id),
    'tech_share_cents', saved.tech_share_cents,
    'business_share_cents', saved.business_share_cents,
    'customer_lines', jobs.customer_lines(saved, saved.amount_cents),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.quantity, 'cost_cents', p.cost_cents,
                                                           'paid_by', p.paid_by, 'customer_cents', p.customer_cents)
                                        order by p.line)
                         from jobs.job_parts p
                        where p.business_id = saved.business_id and p.job_id = saved.id), '[]'),
    'parts_by_tech_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                             where p.business_id = saved.business_id and p.job_id = saved.id
                               and p.paid_by = 'tech'),
    'parts_by_business_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                                 where p.business_id = saved.business_id and p.job_id = saved.id
                                   and p.paid_by = 'business'),
    'receipt_sent_at', messaging.receipt_sent_at(saved.business_id, saved.id)));
end
$$;

create or replace function jobs.invoice_job(business uuid, job uuid, lock boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
AS $$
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
    'customer_lines', case when current.status = 'done' then jobs.customer_lines(current,
      coalesce(current.amount_cents, (jobs.not_paid(current) ->> 'amount_cents')::bigint)) end,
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

-- An invoice's first lines from the job's customer lines: one line when they are more than an invoice holds. Null: none.
create function documents.lines_of_close(job_now jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_array_length(l.lines) <= 50 then l.lines
              else jsonb_build_array(jsonb_set(l.lines -> 0, '{unit_cents}', lines_of_close.job_now -> 'price_cents')) end
    from (select jsonb_build_array(jsonb_build_object(
                   'text', pg_catalog.left(lines_of_close.job_now ->> 'title', 200), 'quantity', 1,
                   'unit_cents', c.lines -> 'job_cents'))
                 || case when c.lines -> 'service_fee_cents' = '0' then '[]'::jsonb
                         else jsonb_build_array(jsonb_build_object('text', 'Service fee', 'quantity', 1,
                                                                   'unit_cents', c.lines -> 'service_fee_cents')) end
                 || coalesce((
                      select jsonb_agg(case when p.cents % p.quantity = 0
                                            then jsonb_build_object('text', p.name, 'quantity', p.quantity,
                                                                    'unit_cents', p.cents / p.quantity)
                                            else jsonb_build_object('text', p.name || ' x' || p.quantity, 'quantity', 1,
                                                                    'unit_cents', p.cents) end order by p.n)
                        from (select e.line ->> 'name' as name, (e.line ->> 'quantity')::integer as quantity,
                                     (e.line ->> 'customer_cents')::bigint as cents, e.n
                                from pg_catalog.jsonb_array_elements(c.lines -> 'parts') with ordinality as e(line, n)) p),
                    '[]') as lines
            from (select lines_of_close.job_now -> 'customer_lines' as lines) c
           where jsonb_typeof(c.lines) = 'object') l
$$;

create or replace function documents.create_invoice(business uuid, job uuid, input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
AS $$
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
  elsif documents.lines_of_close(job_now) is not null then
    -- What the receipt says too, so it beats the estimate.
    lines := documents.lines_of_close(job_now);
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

revoke all on function jobs.customer_lines(jobs.jobs, bigint), documents.lines_of_close(jsonb)
  from public, anon, authenticated, service_role, jovi_api;
