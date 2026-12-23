-- What a tech reads on a job they added themselves (B435). The rule: nothing tells them whether the
-- business already knew this phone. So they get back what they typed, never what was saved, and no
-- customer id. This file has the table and every read; the add and the undo come next.
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job

-- One row per job a tech added: what they typed, and what the add changed on the customer (for the
-- undo). undone_at instead of deleted_at: an undone add keeps its row, so its id is never used again.
create table jobs.tech_adds (
  -- id: the audit log names each row by it.
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  added_by uuid not null references identity.users (id) on delete restrict,
  customer_name text,
  customer_address text,
  customer_email text,
  customer_made boolean not null default false,
  filled text[] not null default '{}' check (filled <@ array['name', 'last_address', 'email']),
  customer_had_open_job boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  undone_at timestamptz,
  -- One add per job; leads with business_id like every index, and serves lookups by job.
  unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id) on delete restrict
);
create index tech_adds_added_by on jobs.tech_adds (added_by);

-- No policy and no grant: only definer functions read it. A tech who could read customer_made would
-- know what every answer below hides.
alter table jobs.tech_adds enable row level security;
revoke all on jobs.tech_adds from public, anon, authenticated, service_role;

create trigger set_updated_at before update on jobs.tech_adds
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.tech_adds
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.tech_adds', 'id', false),
  ('jobs.tech_adds', 'business_id', false),
  ('jobs.tech_adds', 'job_id', false),
  ('jobs.tech_adds', 'added_by', false),
  ('jobs.tech_adds', 'customer_name', true),
  ('jobs.tech_adds', 'customer_address', true),
  ('jobs.tech_adds', 'customer_email', true),
  ('jobs.tech_adds', 'customer_made', false),
  ('jobs.tech_adds', 'filled', false),
  ('jobs.tech_adds', 'customer_had_open_job', false),
  ('jobs.tech_adds', 'created_at', false),
  ('jobs.tech_adds', 'updated_at', false),
  ('jobs.tech_adds', 'undone_at', false);

-- The one rule: the jobs whose saved customer is hidden from the caller, with what they typed. Jobs
-- they added, in businesses where they lack customer.view (read live). No `set`, so a query inlines it.
create function jobs.my_typed_contacts()
returns table (business_id uuid, job_id uuid, name text, email text)
language sql stable as $$
  select a.business_id, a.job_id, a.customer_name, a.customer_email
    from jobs.tech_adds a
   where a.added_by = auth.uid()
     and a.business_id <> all ((select platform.my_business_ids_with('customer.view'))::uuid[])
$$;

-- The job's customer id as the caller may see it: all zeros on a job they added (the same id on two
-- jobs, or one from before, would tell).
create function jobs.customer_id_seen(job jobs.jobs) returns uuid
language sql stable set search_path = '' as $$
  select case when exists (select 1 from jobs.my_typed_contacts() t
                            where t.business_id = job.business_id and t.job_id = job.id)
              then '00000000-0000-0000-0000-000000000000'::uuid else job.customer_id end
$$;

-- The job's contact as the caller may see it: {name, phone, email}, as typed on a job they added,
-- else as saved. Null when the customer is gone. Whether they may see a contact at all is asked
-- before (jobs.sees_customer).
create function jobs.contact_seen(job jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select case when t.job_id is not null
              then jsonb_build_object('name', t.name, 'phone', c.saved -> 'phone', 'email', t.email)
              else c.saved || jsonb_build_object(
                     'email', customers.email_of(job.business_id, job.customer_id)) end
    from (select customers.contact_by_id(job.business_id, job.customer_id) as saved) c
    left join jobs.my_typed_contacts() t on t.business_id = job.business_id and t.job_id = job.id
   where c.saved is not null
$$;

-- Door of jobs for dispatch: the name and phone of a job the caller holds.
create function jobs.held_contact(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jobs.contact_seen(j) - 'email' from jobs.jobs j
   where j.business_id = held_contact.business and j.id = held_contact.job and j.deleted_at is null
     and j.tech_id = auth.uid()
$$;

-- The app never reads this table straight (its schema is not in the Data API), but the row has the
-- real customer_id, so a job the caller made themselves is not theirs to read here either.
alter policy jobs_read_given on jobs.jobs
  using (deleted_at is null
         and tech_id = (select auth.uid())
         and created_by <> (select auth.uid())
         and status in ('accepted', 'on_the_way', 'arrived')
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- As 20261223204000, with the customer id the caller may see.
create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'number', saved.number,
    'customer_id', jobs.customer_id_seen(saved), 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', case when seen.customer then saved.address else '' end,
    'scheduled_at', saved.scheduled_at,
    'duration_minutes', saved.duration_minutes,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source,
    'notes', case when seen.customer then saved.notes end,
    'custom_fields', case when seen.customer then saved.custom_fields else '{}' end,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
    from (select jobs.sees_customer(saved, platform.my_business_ids_with('customer.view')) as customer) seen
$$;

-- As 20261222183000, with the customer id and name the caller may see.
create or replace function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', job.id, 'business_id', job.business_id, 'number', job.number, 'status', job.status,
    'urgent', job.urgent,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                   from jobs.job_types t
                  where t.business_id = job.business_id and t.id = job.job_type_id),
    'customer_id', jobs.customer_id_seen(job),
    'customer_name', case when contact
      then jobs.contact_seen(job) ->> 'name' end,
    'address', case when contact then job.address end,
    'tech_id', job.tech_id,
    'tech_name', case when job.tech_id is not null
      then identity.member_name(job.business_id, job.tech_id) end,
    'start', start, 'closed_at', job.closed_at,
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'payment_method', case when job.status = 'done' then job.payment_method end)
$$;

-- As 20261223204000, but a job the caller added is found by what they typed, not by the saved name
-- or the customer id.
create or replace function jobs.matching_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz,
  done_to timestamptz
) returns table (job jobs.jobs, start timestamptz, contact boolean)
language plpgsql stable set search_path = '' as $$
declare
  me uuid := auth.uid();
  targets uuid[];
  see_all uuid[] := platform.my_business_ids_with('job.view_all');
  see_customers uuid[] := platform.my_business_ids_with('customer.view');
  -- Own jobs need the live action for working them, as jobs.work_view does (a held job alone
  -- is not a right: the role may have lost it since).
  see_own uuid[] := platform.my_business_ids_with('job.update_status');
  pattern text;
  digits text;
  -- The job number `term` names: digits with an optional leading # (1042, #1042, # 1042).
  wanted integer;
begin
  if matching_jobs.business is null then
    targets := platform.my_business_ids();
  elsif matching_jobs.business = any (platform.my_business_ids()) then
    targets := array[matching_jobs.business];
  else
    raise exception 'not a member of this business' using errcode = 'insufficient_privilege';
  end if;
  if matching_jobs.term is not null then
    pattern := platform.like_contains(matching_jobs.term);
    digits := nullif(regexp_replace(matching_jobs.term, '[^0-9]', '', 'g'), '');
    -- Keep in sync with PHONE_SEARCH_MIN_DIGITS (@jovi/shared; job-search.repo.test.ts checks).
    if length(digits) < 4 then
      digits := null;
    end if;
    if btrim(matching_jobs.term) ~ '^#?\s*[0-9]{1,9}$' then
      wanted := regexp_replace(matching_jobs.term, '[^0-9]', '', 'g')::integer;
    end if;
  end if;

  return query
  with zones as materialized (
    -- One time zone lookup per target business, not per row.
    select t.b as business_id, identity.business_time_zone(t.b) as zone from unnest(targets) t(b)
  ),
  wanted_types as materialized (
    -- Per business, every type row whose newest version is the newest version of a given id.
    select t.b as business_id, l.id
      from unnest(targets) t(b), jobs.latest_job_types(t.b) l
     where matching_jobs.job_type_ids is not null
       and l.latest_id in (select k.latest_id from jobs.latest_job_types(t.b) k
                            where k.id = any (matching_jobs.job_type_ids))
  ),
  found_customers as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, matching_jobs.term, digits) ids(id)
     where matching_jobs.term is not null
  ),
  typed as materialized (
    -- Jobs the caller added (B435): the saved name and the customer id must not find them.
    select t.* from jobs.my_typed_contacts() t
     where matching_jobs.term is not null or matching_jobs.customer is not null
  ),
  found_phones as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, null, digits) ids(id)
     where digits is not null and exists (select 1 from typed)
  ),
  seen as (
    select j as job, jobs.job_start(j.scheduled_at, j.created_at) as start,
           jobs.sees_customer(j, see_customers) as contact
      from jobs.jobs j
      join zones z on z.business_id = j.business_id
     where j.deleted_at is null
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (matching_jobs.statuses is null or j.status = any (matching_jobs.statuses))
       and (matching_jobs.tech_ids is null or j.tech_id = any (matching_jobs.tech_ids))
       and (matching_jobs.job_type_ids is null
            or exists (select 1 from wanted_types w
                        where w.business_id = j.business_id and w.id = j.job_type_id))
       and (matching_jobs.customer is null
            or (j.customer_id = matching_jobs.customer
                and not exists (select 1 from typed t where t.job_id = j.id)))
       and (matching_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (matching_jobs.methods)))
       and (matching_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= matching_jobs.min_cents))
       and (matching_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= matching_jobs.max_cents))
       and (matching_jobs.from_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) >= matching_jobs.from_at)
       and (matching_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < matching_jobs.to_at)
       and (matching_jobs.lead_sources is null or j.lead_source = any (matching_jobs.lead_sources))
       and (matching_jobs.weekdays is null
            or extract(dow from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (matching_jobs.weekdays))
       and (matching_jobs.hours is null
            or extract(hour from jobs.job_start(j.scheduled_at, j.created_at) at time zone z.zone)::integer
               = any (matching_jobs.hours))
       and (matching_jobs.done_from is null
            or (j.status = 'done' and j.closed_at >= matching_jobs.done_from))
       and (matching_jobs.done_to is null
            or (j.status = 'done' and j.closed_at < matching_jobs.done_to))
  )
  select s.job, s.start, s.contact from seen s
    left join typed on typed.job_id = (s.job).id
   where matching_jobs.term is null
      -- The number is not personal data: it matches without contact, exactly (not contains).
      or (s.job).number = wanted
      or (s.contact
          and ((s.job).address ilike pattern or (s.job).notes ilike pattern
               or typed.name ilike pattern
               or (typed.job_id is null
                   and exists (select 1 from found_customers f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))
               or (typed.job_id is not null
                   and exists (select 1 from found_phones f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))));
end
$$;

-- As 20261222200000, with the contact the caller may see.
create or replace function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := jobs.contact_seen(mine);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.created_by is distinct from auth.uid() then
    contact := contact || '{"email": null}';
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'custom_field_list', jobs.custom_field_list(mine),
    'customer', contact);
end
$$;

-- As 20261215170000, with the contact the caller may see (a job they added, gave back and took
-- again).
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer in ('declined', 'canceled', 'handed_back') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer(j) into given from jobs.jobs j
     where j.id = accept_offer.job and j.tech_id = auth.uid() and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    perform dispatch.lock_tech_time(accept_offer.business, auth.uid());
    given := jobs.give_to(accept_offer.job, auth.uid(), array['offered']);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer.job and o.answer is null;
    perform messaging.notify_job_taken(accept_offer.business, accept_offer.job, auth.uid());
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', jobs.held_contact(accept_offer.business, accept_offer.job));
end
$$;

-- As 20261222140000, with the email the caller may know of.
create or replace function jobs.send_estimate(business uuid, estimate_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(send_estimate.business, current.job_id, true);
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'estimate_frozen');
  end if;
  if jobs.estimate_approved(send_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  if not exists (select 1 from jobs.estimate_lines l
                  where l.business_id = send_estimate.business and l.estimate_id = current.id) then
    return jsonb_build_object('outcome', 'no_lines');
  end if;
  -- Yes or no only: the address never leaves the database here (a tech never sees it, B124).
  -- On a job the caller added only an email they typed counts: a saved one would tell (B435).
  if jobs.contact_seen(job_row) ->> 'email' is null then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  update jobs.estimates e set status = 'replaced'
   where e.business_id = send_estimate.business and e.id = current.previous_version_id
     and e.status = 'sent';
  update jobs.estimates e
     set status = 'sent', sent_at = now(),
         valid_until = now() + e.valid_days * interval '24 hours'
   where e.id = current.id
  returning * into saved;
  perform platform.add_event(send_estimate.business, 'EstimateSent', saved.sent_at,
                             jsonb_build_object('estimateId', saved.id));
  return jsonb_build_object('outcome', 'sent', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- As 20261222190000, plus `typed`.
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

-- As 20261222190000, with the typed name for the tech who added the job.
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
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method)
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

-- As 20261223070000, with the email the caller may know of.
create or replace function documents.send_invoice(business uuid, invoice_id uuid, payment_method text) returns jsonb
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

-- As 20261223070000, but not for the tech who added the job.
create or replace function documents.invoice_for_pdf(business uuid, invoice_id uuid) returns documents.invoices
language plpgsql stable set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(invoice_for_pdf.business, invoice_for_pdf.invoice_id);
  job_now jsonb := jobs.invoice_job(invoice_for_pdf.business, current.job_id, false);
begin
  -- The file has the saved name: not for the tech who added the job (B435).
  if job_now ->> 'address' is null or not (job_now ->> 'show_details')::boolean
     or jsonb_typeof(job_now -> 'typed') = 'object' then
    return null;
  end if;
  return current;
end
$$;

-- Door of customers: holds the customer until commit. Its own statement, so what the caller reads next
-- has every job saved before. Order: a job first, then its customer, then jobs.tech_adds. False when
-- the customer is gone. Granted to no one.
create function customers.lock_customer(business uuid, customer uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from customers.customers c
   where c.business_id = lock_customer.business and c.id = lock_customer.customer
     and c.deleted_at is null
     for update;
  return found;
end
$$;

-- Door of customers: the email, only where there is none. Granted to no one.
create function customers.fill_email(business uuid, customer uuid, email text) returns void
language sql set search_path = '' as $$
  update customers.customers c set email = fill_email.email
   where c.id = fill_email.customer and c.business_id = fill_email.business
     and c.deleted_at is null and c.email is null
$$;

-- An email someone saved again is theirs now, so an undo of the add that filled it keeps it. The
-- caller holds the customer. Granted to no one.
create function jobs.keep_saved_email(business uuid, customer uuid, email text) returns void
language sql set search_path = '' as $$
  update jobs.tech_adds a set filled = array_remove(a.filled, 'email')
    from jobs.jobs j
   where j.business_id = keep_saved_email.business and j.customer_id = keep_saved_email.customer
     and a.business_id = j.business_id and a.job_id = j.id and 'email' = any (a.filled)
     and customers.email_of(j.business_id, j.customer_id) = keep_saved_email.email
$$;

-- As 20261215181000, but on a job the caller added it fills only an empty email.
create or replace function jobs.save_customer_email(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
begin
  select * into saved from jobs.jobs j
   where j.id = save_customer_email.job and j.business_id = save_customer_email.business
     and j.deleted_at is null;
  if not (platform.can(save_customer_email.business, 'job.create')
          or (found and saved.status = 'done' and saved.closed_by = auth.uid()
              and saved.closed_at > now() - interval '24 hours'
              and platform.can(save_customer_email.business, 'job.close'))) then
    raise exception 'only someone who creates jobs or closed this job can save the email'
      using errcode = 'insufficient_privilege';
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- A tech who added the job (B435): their email fills only an empty one, else adding a job would let
  -- them change any customer's. It counts as typed, and the answer is the same either way.
  if exists (select 1 from jobs.my_typed_contacts() t
              where t.business_id = saved.business_id and t.job_id = saved.id) then
    -- An undo of another add may be emptying the email right now, or an erase just took them.
    if not customers.lock_customer(saved.business_id, saved.customer_id) then
      return jsonb_build_object('outcome', 'not_found');
    end if;
    update jobs.tech_adds a set customer_email = save_customer_email.email
     where a.business_id = saved.business_id and a.job_id = saved.id
       and save_customer_email.email is not null;
    perform customers.fill_email(saved.business_id, saved.customer_id, save_customer_email.email);
    perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
    return jsonb_build_object('outcome', 'saved');
  end if;
  customer := customers.set_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if customer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if not platform.can(save_customer_email.business, 'customer.view') then
    return jsonb_build_object('outcome', 'saved');
  end if;
  return jsonb_build_object('outcome', 'saved', 'customer', customer);
end
$$;

-- As 20261222140000, plus what a tech typed.
create or replace function jobs.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.erasing', 'on', true);
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields, j.cancel_reason)
         is distinct from ('erased', null, '{}'::jsonb, null);
  update jobs.estimates e
     set note = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.note is not null;
  update jobs.estimate_lines l
     set text = 'erased'
    from jobs.estimates e
    join jobs.jobs j on j.business_id = e.business_id and j.id = e.job_id
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and l.business_id = e.business_id
     and l.estimate_id = e.id
     and l.text <> 'erased';
  perform pg_catalog.set_config('jobs.erasing', '', true);

  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and a.business_id = j.business_id
     and a.job_id = j.id
     and num_nonnulls(a.customer_name, a.customer_address, a.customer_email) > 0;

  update jobs.job_events e
     set lat = null, lng = null, accuracy_m = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.lat is not null;  -- a check keeps accuracy_m null without a point

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;

revoke execute on function
  jobs.my_typed_contacts(), jobs.customer_id_seen(jobs.jobs), jobs.contact_seen(jobs.jobs),
  jobs.held_contact(uuid, uuid), customers.lock_customer(uuid, uuid),
  customers.fill_email(uuid, uuid, text), jobs.keep_saved_email(uuid, uuid, text)
  from public, anon, authenticated, service_role;
