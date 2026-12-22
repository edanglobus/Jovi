-- B335 slice 1: invoices (light F16). A job has one invoice (one number) in versions; a sent
-- version is frozen and a fix is a new version. Paid is marked by hand and never touches the
-- ledger or the job's money. Sending writes InvoiceSent; nothing is emailed yet.
-- Replaces customers.erase and customers.re_erase, so an erase clears invoices too.
-- Spec: agent-os/specs/2026-12-22-1802-invoice-api

create schema documents;
grant usage on schema documents to authenticated, service_role, jovi_api;
alter default privileges in schema documents revoke execute on functions from public;

-- Tables -----------------------------------------------------------------------------------------

-- One row per version. Money in bigint cents, worked out once by the function that saves.
create table documents.invoices (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  -- Per business from 1001, the same on every version of a job's invoice.
  number integer not null check (number > 0),
  version integer not null check (version >= 1),
  previous_version_id uuid,
  status text not null check (status in ('draft', 'sent', 'paid', 'replaced')),
  -- The approved estimate its lines were copied from.
  estimate_number integer,
  -- 825 is 8.25%.
  tax_basis_points integer not null check (tax_basis_points between 0 and 10000),
  note text check (char_length(note) between 1 and 1000),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  tax_cents bigint not null check (tax_cents >= 0),
  total_cents bigint not null check (total_cents >= 0),
  -- The details as they were at the send. Null on a draft, which shows the live ones.
  business_name text,
  business_phone text,
  business_address jsonb,
  customer_name text,
  job_address text,
  sent_to text,
  created_by uuid not null references identity.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  paid_at timestamptz,
  paid_by uuid references identity.users (id),
  payment_method text check (payment_method in ('cash', 'card', 'check', 'zelle', 'venmo')),
  deleted_at timestamptz,
  constraint invoices_business_id unique (business_id, id),
  constraint invoices_job_version unique (business_id, job_id, version),
  constraint invoices_number_version unique (business_id, number, version),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  foreign key (business_id, previous_version_id) references documents.invoices (business_id, id),
  -- Tax rounds half up to a cent; the total is subtotal plus tax.
  check (tax_cents = (subtotal_cents * tax_basis_points + 5000) / 10000),
  check (total_cents = subtotal_cents + tax_cents),
  check ((version = 1) = (previous_version_id is null)),
  check ((status = 'draft') = (sent_at is null) and (sent_at is null) = (business_name is null)),
  check ((status = 'paid') = (paid_at is not null)
         and num_nulls(paid_at, paid_by, payment_method) in (0, 3))
);
-- One paid version per job. The functions check it under the job's lock; this stops any other write.
create unique index invoices_one_paid on documents.invoices (business_id, job_id)
  where status = 'paid';
create index invoices_previous_version on documents.invoices (business_id, previous_version_id);
create index invoices_created_by on documents.invoices (created_by);
create index invoices_paid_by on documents.invoices (paid_by);

-- The lines of one version, in `position` order. No deleted_at: a draft's lines are replaced
-- whole on edit (the audit log keeps the old ones) and a sent version's lines never change.
create table documents.invoice_lines (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  invoice_id uuid not null,
  position integer not null check (position between 1 and 50),
  text text not null check (char_length(text) between 1 and 200 and text !~ '[[:cntrl:]]'),
  quantity integer not null check (quantity between 1 and 999),
  unit_cents bigint not null check (unit_cents between 0 and 10000000),
  total_cents bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, invoice_id) references documents.invoices (business_id, id),
  constraint invoice_lines_position unique (invoice_id, position),
  check (total_cents = quantity * unit_cents)
);
create index invoice_lines_business_invoice on documents.invoice_lines (business_id, invoice_id);

create trigger set_updated_at before update on documents.invoices
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on documents.invoice_lines
  for each row execute function platform.set_updated_at();

create trigger audit after insert or update or delete on documents.invoices
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on documents.invoice_lines
  for each row execute function audit.capture_change();
-- ADR 0011: the note and line text may name the customer; the business's details may be a
-- person's (a sole owner's name, phone and home address).
insert into audit.columns (table_name, column_name, personal) values
  ('documents.invoices', 'id', false),
  ('documents.invoices', 'business_id', false),
  ('documents.invoices', 'job_id', false),
  ('documents.invoices', 'number', false),
  ('documents.invoices', 'version', false),
  ('documents.invoices', 'previous_version_id', false),
  ('documents.invoices', 'status', false),
  ('documents.invoices', 'estimate_number', false),
  ('documents.invoices', 'tax_basis_points', false),
  ('documents.invoices', 'note', true),
  ('documents.invoices', 'subtotal_cents', false),
  ('documents.invoices', 'tax_cents', false),
  ('documents.invoices', 'total_cents', false),
  ('documents.invoices', 'business_name', true),
  ('documents.invoices', 'business_phone', true),
  ('documents.invoices', 'business_address', true),
  ('documents.invoices', 'customer_name', true),
  ('documents.invoices', 'job_address', true),
  ('documents.invoices', 'sent_to', true),
  ('documents.invoices', 'created_by', false),
  ('documents.invoices', 'created_at', false),
  ('documents.invoices', 'updated_at', false),
  ('documents.invoices', 'sent_at', false),
  ('documents.invoices', 'paid_at', false),
  ('documents.invoices', 'paid_by', false),
  ('documents.invoices', 'payment_method', false),
  ('documents.invoices', 'deleted_at', false),
  ('documents.invoice_lines', 'id', false),
  ('documents.invoice_lines', 'business_id', false),
  ('documents.invoice_lines', 'invoice_id', false),
  ('documents.invoice_lines', 'position', false),
  ('documents.invoice_lines', 'text', true),
  ('documents.invoice_lines', 'quantity', false),
  ('documents.invoice_lines', 'unit_cents', false),
  ('documents.invoice_lines', 'total_cents', false),
  ('documents.invoice_lines', 'created_at', false),
  ('documents.invoice_lines', 'updated_at', false);

-- Only the definer functions below read and write them: RLS on, no policy, no grant.
alter table documents.invoices enable row level security;
alter table documents.invoice_lines enable row level security;
revoke all on documents.invoices, documents.invoice_lines
  from public, anon, authenticated, service_role, jovi_api;

-- Customer erase ---------------------------------------------------------------------------------

-- Door for customers: clears the customer's details, the note and the line text on every version
-- of their jobs' invoices. Number, amounts and dates stay: business records. Granted to no one.
create function documents.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  job_ids uuid[] := jobs.customer_job_ids(erase_customer_details.business, erase_customer_details.customer);
begin
  -- No exception handler may wrap this: an error must end the transaction, or the flag would
  -- stay on after it.
  perform pg_catalog.set_config('documents.erasing', 'on', true);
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
  perform pg_catalog.set_config('documents.erasing', '', true);
end
$$;

-- True inside the customer erase only: the flag is on and it runs as the owner of the erase
-- function (its definer), so no one else can set the flag and edit.
create function documents.erasing() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(current_setting('documents.erasing', true), '') = 'on'
     and current_user = (select r.rolname from pg_catalog.pg_proc p
                           join pg_catalog.pg_roles r on r.oid = p.proowner
                          where p.oid = 'documents.erase_customer_details(uuid,uuid)'::pg_catalog.regprocedure)
$$;

-- Frozen copy ------------------------------------------------------------------------------------

-- A draft may only stay a draft or go out sent or paid. After the send only these move: sent -> paid (with the paid fields), sent -> replaced,
-- deleted_at, and the erase's columns to null. Every other column, a new one too, is frozen.
create function documents.keep_invoice_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  may_change text[] := array['updated_at', 'deleted_at'];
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
create trigger keep_invoice_frozen before update or delete on documents.invoices
  for each row execute function documents.keep_invoice_frozen();

-- Lines change only while their invoice is a draft. The customer erase may set a line's text to
-- 'erased' and change nothing else.
create function documents.keep_invoice_lines_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.text = 'erased' and documents.erasing()
     and (to_jsonb(new) - 'text' - 'updated_at') = (to_jsonb(old) - 'text' - 'updated_at') then
    return new;
  end if;
  if exists (select 1 from documents.invoices i
              where i.status <> 'draft'
                and ((tg_op <> 'INSERT' and i.id = old.invoice_id)
                     or (tg_op <> 'DELETE' and i.id = new.invoice_id))) then
    raise exception 'a sent invoice''s lines are frozen' using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger keep_invoice_lines_frozen before insert or update or delete on documents.invoice_lines
  for each row execute function documents.keep_invoice_lines_frozen();

-- Door of jobs -----------------------------------------------------------------------------------

-- What an invoice needs of a job the caller may price, or null (not found). jobs.estimate_job
-- checks the right (42501) and the own-job rule live, and locks the job row with `lock`. price is
-- the amount of a done job, else the quoted price. address is null once the customer is erased.
-- show_details: a tech reads the customer's details as in jobs.estimate_note_shown. Granted to
-- no one.
create function jobs.invoice_job(business uuid, job uuid, lock boolean) returns jsonb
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
    'price_cents', case when current.status = 'done' then current.amount_cents
                        else current.quoted_price_cents end,
    'show_details', jobs.estimate_note_shown(current),
    'approved_estimate', (
      select jsonb_build_object(
               'number', e.number, 'tax_basis_points', e.tax_basis_points,
               'total_cents', e.total_cents,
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

-- Helpers, granted to no one ---------------------------------------------------------------------

-- The business's {name, phone, address} now; address null when not set.
create function documents.business_now(business uuid) returns jsonb
language sql stable set search_path = '' as $$
  select identity.business_for_email(business_now.business)
      || jsonb_build_object('phone', identity.business_for_receipt(business_now.business) -> 'phone')
$$;

-- The answer (contract invoiceSchema, snake case) for the caller. job is jobs.invoice_job's
-- answer. A draft shows the live details, a sent copy its own. bill_to is null when the details
-- are hidden from this caller or erased.
create function documents.invoice_answer(saved documents.invoices, job jsonb) returns jsonb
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
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method)
    from (select (invoice_answer.job ->> 'show_details')::boolean as shown) s
   cross join lateral (
      select case when saved.status = 'draft'
                  then customers.name_of(saved.business_id, (invoice_answer.job ->> 'customer_id')::uuid)
                  else saved.customer_name end as name,
             case when saved.status = 'draft' then invoice_answer.job ->> 'address'
                  else saved.job_address end as address) b
$$;

-- A live version of the business by id, rights not checked (null when none). Callers check the
-- rights on its job with jobs.invoice_job.
create function documents.find_invoice(business uuid, invoice_id uuid) returns documents.invoices
language sql stable set search_path = '' as $$
  select i from documents.invoices i
   where i.id = find_invoice.invoice_id and i.business_id = find_invoice.business
     and i.deleted_at is null
$$;

-- True when a version of the job's invoice is paid: no version may change any more. Callers hold
-- the job's lock.
create function documents.invoice_paid(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from documents.invoices i
                  where i.business_id = invoice_paid.business and i.job_id = invoice_paid.job
                    and i.status = 'paid')
$$;

-- Saves lines given as jsonb [{text, quantity, unit_cents}] in their order. Callers check them
-- first with jobs.estimate_lines_subtotal; the table checks refuse bad text (23514).
create function documents.put_invoice_lines(business uuid, invoice uuid, lines jsonb) returns void
language sql set search_path = '' as $$
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity,
                                       unit_cents, total_cents)
  select put_invoice_lines.business, put_invoice_lines.invoice, e.position,
         pg_catalog.btrim(e.line ->> 'text'), (e.line ->> 'quantity')::integer,
         (e.line ->> 'unit_cents')::bigint,
         (e.line ->> 'quantity')::bigint * (e.line ->> 'unit_cents')::bigint
    from pg_catalog.jsonb_array_elements(put_invoice_lines.lines)
         with ordinality as e(line, position)
$$;

-- Doors for the API (jovi_api, as the caller) ----------------------------------------------------
-- create, edit, send and revise answer not_found once the job's customer is erased: a second
-- erase returns early, so a note or line text saved after the first would stay for good.
-- Each answers {outcome, invoice?}. Every write locks the job row first, then reads the invoice
-- again, so a write that waited sees the one before it. Totals above 10000000 cents
-- (MAX_QUOTED_PRICE_CENTS) answer total_too_large and save nothing.

-- Starts the job's invoice as a draft. input: {lines?, tax_basis_points?, note?}. With no lines
-- key it copies the approved estimate (lines, rate, number), else one line with the job's type
-- and price, else none. A done job's invoice must equal what was charged: its estimate is copied
-- only when the total is the job's amount. Answers created | not_found | job_canceled | invoice_exists |
-- total_too_large.
create function documents.create_invoice(business uuid, job uuid, input jsonb) returns jsonb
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
              where i.business_id = create_invoice.business and i.job_id = create_invoice.job) then
    return jsonb_build_object('outcome', 'invoice_exists');
  end if;
  if create_invoice.input ? 'lines' then
    lines := create_invoice.input -> 'lines';
  elsif jsonb_typeof(job_now -> 'approved_estimate') = 'object'
        and (job_now ->> 'status' <> 'done'
             or job_now -> 'approved_estimate' -> 'total_cents' = job_now -> 'price_cents') then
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
                   (estimate ->> 'tax_basis_points')::integer, 0);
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

-- The job's paid version when there is one (an unfinished fix never hides it), else its newest.
-- Answers found | not_found (also: no invoice yet).
create function documents.job_invoice(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  job_now jsonb := jobs.invoice_job(job_invoice.business, job_invoice.job, false);
  saved documents.invoices;
begin
  if job_now is not null then
    select * into saved from documents.invoices i
     where i.business_id = job_invoice.business and i.job_id = job_invoice.job
       and i.deleted_at is null
     order by (i.status = 'paid') desc, i.version desc limit 1;
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- One version, older ones too. Answers found | not_found.
create function documents.invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(invoice.business, invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(invoice.business, current.job_id, false);
begin
  if job_now is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'invoice', documents.invoice_answer(current, job_now));
end
$$;

-- Changes a draft. changes: {lines?, tax_basis_points?, note?}; a key left out keeps the saved
-- value, lines replace every line, an empty note clears it. Answers edited | not_found |
-- job_canceled | invoice_frozen | invoice_paid | total_too_large.
create function documents.edit_invoice(business uuid, invoice_id uuid, changes jsonb) returns jsonb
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
  current := documents.find_invoice(edit_invoice.business, edit_invoice.invoice_id);
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'invoice_frozen');
  end if;
  if documents.invoice_paid(edit_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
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

-- Freezes a draft with the business and customer details as they are now; the sent version before
-- it becomes replaced, and InvoiceSent {invoiceId} goes to the outbox in the same transaction (no
-- listener until slice 2). With payment_method the customer paid already: it goes out paid.
-- Answers sent | not_found | job_canceled | invoice_frozen | invoice_paid | no_lines |
-- no_customer_email | no_business_address.
create function documents.send_invoice(business uuid, invoice_id uuid, payment_method text) returns jsonb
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
  current := documents.find_invoice(send_invoice.business, send_invoice.invoice_id);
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
  email := customers.email_of(send_invoice.business, customer);
  if email is null then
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
         sent_at = now(), sent_to = email,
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
  return jsonb_build_object('outcome', 'sent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- A new draft version from the newest one when it is sent: same number, version + 1, a copy of
-- its lines, rate, note and estimate number. Answers revised | not_found | job_canceled |
-- invoice_paid | invoice_draft | not_newest.
create function documents.revise_invoice(business uuid, invoice_id uuid) returns jsonb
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
  if job_now ->> 'status' = 'canceled' then
    return jsonb_build_object('outcome', 'job_canceled');
  end if;
  if documents.invoice_paid(revise_invoice.business, current.job_id) then
    return jsonb_build_object('outcome', 'invoice_paid');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'invoice_draft');
  end if;
  if exists (select 1 from documents.invoices i
              where i.business_id = revise_invoice.business and i.job_id = current.job_id
                and i.version > current.version) then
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

-- Marks a sent invoice paid by hand. Writes only the invoice row: no ledger row, no job change.
-- Allowed on a job canceled after the send (a call-out fee can still be paid). Answers paid |
-- not_found | invoice_paid (any version of it) | invoice_draft | invoice_replaced.
create function documents.pay_invoice(business uuid, invoice_id uuid, payment_method text) returns jsonb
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

-- Default privileges revoke only from public, and jobs has its own: name every role.
revoke execute on function jobs.invoice_job(uuid, uuid, boolean)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on all functions in schema documents
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function documents.create_invoice(uuid, uuid, jsonb),
  documents.job_invoice(uuid, uuid), documents.invoice(uuid, uuid),
  documents.edit_invoice(uuid, uuid, jsonb), documents.send_invoice(uuid, uuid, text),
  documents.revise_invoice(uuid, uuid), documents.pay_invoice(uuid, uuid, text)
  to jovi_api;

-- Customers: erase and re-erase clear invoices too ------------------------------------------------

-- Same as 20261219020000, plus the invoices. After jobs.erase_customer_details, which waits for a
-- send holding the job's lock, so an invoice sent during the erase is cleared too.
create or replace function customers.erase(business uuid, customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  customer_row customers.customers;
begin
  if not platform.can(erase.business, 'customer.erase') then
    raise exception 'only someone who erases customers can erase one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into customer_row from customers.customers c
   where c.id = erase.customer and c.business_id = erase.business
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if customer_row.phone is null then
    return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                              'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
  end if;
  if jobs.customer_has_open_job(erase.business, erase.customer) then
    return jsonb_build_object('outcome', 'has_open_job');
  end if;

  update customers.customers c
     set phone = null, name = null, last_address = null, email = null,
         deleted_at = coalesce(c.deleted_at, now())
   where c.id = erase.customer and c.business_id = erase.business
  returning * into customer_row;
  perform platform.remember_erased(erase.business, erase.customer, now());
  perform jobs.erase_customer_details(erase.business, erase.customer);
  perform documents.erase_customer_details(erase.business, erase.customer);
  perform platform.forget_answers(erase.business,
                                  jobs.customer_job_ids(erase.business, erase.customer) || erase.customer);
  return jsonb_build_object('outcome', 'erased', 'id', customer_row.id,
                            'business_id', customer_row.business_id, 'erased_at', customer_row.deleted_at);
end
$$;

-- Same as 20261219020000, plus the invoices.
create or replace function customers.re_erase(business uuid, customer uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  changed boolean;
begin
  perform 1 from customers.customers c
   where c.id = re_erase.customer and c.business_id = re_erase.business
     for update;
  if not found then
    return false;
  end if;
  update customers.customers c
     set phone = null, name = null, last_address = null, email = null,
         deleted_at = coalesce(c.deleted_at, re_erase.at)
   where c.id = re_erase.customer and c.business_id = re_erase.business
     and (c.phone, c.name, c.email, c.last_address) is distinct from (null, null, null, null);
  changed := found;
  perform jobs.erase_customer_details(re_erase.business, re_erase.customer);
  perform documents.erase_customer_details(re_erase.business, re_erase.customer);
  perform platform.forget_answers(re_erase.business,
                                  jobs.customer_job_ids(re_erase.business, re_erase.customer) || re_erase.customer);
  return changed;
end
$$;

