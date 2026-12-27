-- B855: past jobs come in from an owner's Excel or CSV file, each on its own day with the file's
-- amounts. An import can be taken back whole.
-- Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
-- An imported job has no tech, no payment method and no percent: nobody owes anything for it.
-- Next: 20261231090100 (indexes), 20261231090200 (validates the constraints).

set local lock_timeout = '5s';

-- 1. Tables and columns.

create table jobs.imports (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  file_name text not null check (length(btrim(file_name)) between 1 and 200),
  created_by uuid not null references identity.users (id),
  jobs integer not null check (jobs > 0),
  charged_cents bigint not null check (charged_cents >= 0),
  left_out_rows integer not null check (left_out_rows >= 0),
  new_customers integer not null check (new_customers >= 0),
  first_day date not null,
  last_day date not null check (last_day >= first_day),
  -- Job types this import added, to take back with it.
  new_type_ids uuid[] not null default '{}',
  undone_at timestamptz,
  undone_by uuid references identity.users (id),
  undone_customers integer check (undone_customers >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (business_id, id),
  check (num_nulls(undone_at, undone_by, undone_customers) in (0, 3))
);
create index imports_created_by on jobs.imports (created_by);
create index imports_undone_by on jobs.imports (undone_by);
-- Only the API's functions read it.
alter table jobs.imports enable row level security;
create trigger set_updated_at before update on jobs.imports
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.imports
  for each row execute function audit.capture_change();

alter table jobs.jobs
  add column import_id uuid,
  add column import_sheet text,
  add column import_row integer,
  -- The file's name for who paid, when there is no phone to make a customer of.
  add column imported_customer_name text,
  add column imported_tech_name text,
  add constraint jobs_import_fkey foreign key (business_id, import_id)
    references jobs.imports (business_id, id) not valid,
  add constraint jobs_import_columns check (import_id is not null
    or num_nonnulls(import_sheet, import_row, imported_customer_name, imported_tech_name) = 0) not valid,
  add constraint jobs_imported_names check (length(imported_customer_name) <= 80
    and length(imported_tech_name) <= 80) not valid,
  -- As jobs_close_money, and for an imported job: its amount, nobody who took it, and both shares
  -- or none (the file did not say).
  add constraint jobs_done_money check (case when import_id is null
    then num_nulls(amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                   business_share_cents) in (0, 6)
    else status = 'done' and amount_cents is not null and closed_at is not null and not is_copy
         and num_nonnulls(payment_method, paid_to, tech_percent, tech_id, tax_basis_points) = 0
         and num_nulls(tech_share_cents, business_share_cents) in (0, 2) end
    and (amount_cents is null or tech_share_cents is null
         or tech_share_cents + business_share_cents = amount_cents)) not valid;
-- Its rule is in jobs_done_money, which every new row must meet from now on.
alter table jobs.jobs drop constraint jobs_close_money;

alter table analytics.monthly_stats
  add column jobs_share_unknown integer not null default 0,
  add constraint monthly_stats_share_unknown check (jobs_share_unknown >= 0) not valid;

insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'import_id', false),
  ('jobs.jobs', 'import_sheet', false),
  ('jobs.jobs', 'import_row', false),
  ('jobs.jobs', 'imported_customer_name', true),
  ('jobs.jobs', 'imported_tech_name', true),
  ('jobs.imports', 'id', false),
  ('jobs.imports', 'business_id', false),
  ('jobs.imports', 'file_name', true),
  ('jobs.imports', 'created_by', false),
  ('jobs.imports', 'jobs', false),
  ('jobs.imports', 'charged_cents', false),
  ('jobs.imports', 'left_out_rows', false),
  ('jobs.imports', 'new_customers', false),
  ('jobs.imports', 'first_day', false),
  ('jobs.imports', 'last_day', false),
  ('jobs.imports', 'new_type_ids', false),
  ('jobs.imports', 'undone_at', false),
  ('jobs.imports', 'undone_by', false),
  ('jobs.imports', 'undone_customers', false),
  ('jobs.imports', 'created_at', false),
  ('jobs.imports', 'updated_at', false),
  ('jobs.imports', 'deleted_at', false);

-- 2. Customers of an import. All three are granted to no one: the jobs functions call them.

create function customers.known_phones(business uuid, phones text[]) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(c.phone order by c.phone), '{}') from customers.customers c
   where c.business_id = known_phones.business and c.phone = any (known_phones.phones)
     and c.deleted_at is null and not c.passed
$$;

-- Each row of `people` is {key, phone, name, address, jobs}. A known phone keeps its customer as they
-- are. No phone: a row nobody sees, as a job needs one.
create function customers.save_imported(business uuid, people jsonb)
returns table (key text, id uuid, added boolean)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with asked as materialized (
    select p.key, p.phone, p.name, p.address, p.jobs, platform.uuid_v7() as new_id
      from jsonb_to_recordset(save_imported.people)
             as p(key text, phone text, name text, address text, jobs integer)
  ), seen as (
    -- In one order, so two writers never wait for each other.
    insert into customers.customers as c (id, business_id, phone, name, last_address, job_count)
    select a.new_id, save_imported.business, a.phone, a.name, a.address, a.jobs
      from asked a where a.phone is not null order by a.phone
    on conflict (business_id, phone) where deleted_at is null and not passed do update
      set job_count = c.job_count + excluded.job_count
    returning c.id, c.phone
  ), hidden as (
    insert into customers.customers as c (id, business_id, job_count, deleted_at)
    select a.new_id, save_imported.business, a.jobs, now() from asked a where a.phone is null
    returning c.id
  )
  select a.key, s.id, s.id = a.new_id from asked a join seen s on s.phone = a.phone
  union all
  select a.key, h.id, false from asked a join hidden h on h.id = a.new_id;
end
$$;

-- In one order, so two callers never wait for each other.
create function customers.lock_customers(business uuid, ids uuid[]) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from customers.customers c
   where c.business_id = lock_customers.business and c.id = any (lock_customers.ids)
   order by c.id for no key update;
end
$$;

-- Takes back `people` ({id, jobs, has_other_jobs}) of an import. Who came with an import at one of
-- `made_at`, was never changed by hand and has no other job goes, with what we knew of them. Answers how many.
create function customers.remove_imported(business uuid, people jsonb, made_at timestamptz[])
returns integer
language plpgsql set search_path = '' as $$
declare
  removed integer;
  -- Lists, not joins: right after a big import Postgres guesses one row and would compare all with all.
  everyone uuid[];
  no_other_jobs uuid[];
  job_counts jsonb;
begin
  select array_agg(p.id), array_agg(p.id) filter (where not p.has_other_jobs), jsonb_object_agg(p.id, p.jobs)
    into everyone, no_other_jobs, job_counts
    from jsonb_to_recordset(remove_imported.people) as p(id uuid, jobs integer, has_other_jobs boolean);
  update customers.customers c
     set phone = null, name = null, last_address = null, job_count = 0, deleted_at = now()
   where c.business_id = remove_imported.business and c.id = any (no_other_jobs)
     and c.deleted_at is null and c.created_at = any (remove_imported.made_at)
     -- Another import or undo changes only the count. The action names the table: a condition on
     -- table_name can make a new database read the business's whole log for each customer.
     and not exists (select 1 from audit.log l
                      where l.business_id = remove_imported.business and l.row_id = c.id
                        and l.action = 'customers.customers.update'
                        and not l.changed_columns <@ array['job_count', 'updated_at']);
  get diagnostics removed = row_count;
  update customers.customers c
     set job_count = greatest(c.job_count - (job_counts ->> c.id::text)::integer, 0)
   where c.business_id = remove_imported.business and c.id = any (everyone) and c.deleted_at is null;
  return removed;
end
$$;
revoke all on function customers.known_phones(uuid, text[]) from public;
revoke all on function customers.save_imported(uuid, jsonb) from public;
revoke all on function customers.lock_customers(uuid, uuid[]) from public;
revoke all on function customers.remove_imported(uuid, jsonb, timestamptz[]) from public;

-- 3. What the functions below need. Granted to no one.

-- The door for other modules: one writer at a time per business, until the transaction ends.
create function identity.lock_business(business uuid) returns void
language sql set search_path = '' as $$
  select 1 from identity.businesses b where b.id = lock_business.business for no key update
$$;
revoke all on function identity.lock_business(uuid) from public;

create function jobs.first_imported_month(business uuid, zone text) returns date
language sql stable set search_path = '' as $$
  select date_trunc('month', min(j.closed_at) at time zone first_imported_month.zone)::date
    from jobs.jobs j
   where j.business_id = first_imported_month.business and j.import_id is not null
     and j.deleted_at is null
$$;

create function jobs.imported_in(business uuid, from_at timestamptz, to_at timestamptz) returns bigint
language sql stable set search_path = '' as $$
  select count(*) from jobs.jobs j
   where j.business_id = imported_in.business and j.import_id is not null and j.deleted_at is null
     and j.closed_at >= imported_in.from_at and j.closed_at < imported_in.to_at
$$;
revoke all on function jobs.imported_in(uuid, timestamptz, timestamptz) from public;

-- The owner's view of where a job came from; null for a job made here. The caller checks job.view_all.
create function jobs.imported_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'file_name', i.file_name, 'sheet', saved.import_sheet, 'row', saved.import_row,
    'imported_at', i.created_at,
    'day', (saved.closed_at at time zone identity.business_time_zone(saved.business_id))::date,
    'customer_name', case when s.sees then saved.imported_customer_name end,
    'address', case when s.sees then nullif(nullif(saved.address, 'No address'), 'erased') end,
    'notes', case when s.sees then saved.notes end,
    'amount_cents', saved.amount_cents,
    'parts_cents', p.cents,
    -- What the tech was paid, with the parts they bought in it, as the file has it.
    'tech_pay_cents', saved.tech_share_cents,
    'kept_cents', saved.business_share_cents - p.by_business)
    from jobs.imports i
    cross join lateral (select platform.can(saved.business_id, 'customer.view') as sees) s
    cross join lateral (
      -- Null: the file doesn't say.
      select sum(x.cost_cents)::bigint as cents,
             coalesce(sum(x.cost_cents) filter (where x.paid_by = 'business'), 0)::bigint as by_business
        from jobs.job_parts x
       where x.business_id = saved.business_id and x.job_id = saved.id) p
   where i.business_id = saved.business_id and i.id = saved.import_id
$$;
revoke all on function jobs.first_imported_month(uuid, text) from public;
revoke all on function jobs.imported_answer(jobs.jobs) from public;


-- 4. Who reads jobs. Each function is as it was, but for what its comment says.

-- No event for an imported job: it was done long ago, and an event writes emails and reminders.
create or replace function jobs.record_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  point jsonb := nullif(current_setting('jobs.event_point', true), '')::jsonb;
begin
  if new.import_id is not null then
    return null;
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m)
    values (new.business_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            platform.acting_user_id(), (point ->> 'lat')::float8, (point ->> 'lng')::float8,
            (point ->> 'accuracy_m')::float8);
  end if;
  return null;
end
$$;

-- An imported job's name when it has no customer, and the tech's name of the file.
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
    -- Only when the job stands somewhere else than planned.
    'planned_start', nullif(jobs.job_start(job.scheduled_at, job.created_at), start),
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'tax_cents', case when job.status = 'done' then coalesce(job.tax_cents, 0) end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid,
    -- For the export, never in an answer to the apps.
    'is_copy', job.is_copy)
$$;

-- Adds `imported`: where the job came from and the money of the file.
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
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;

-- The money of an imported job has no payer and no percent: the app reads it in `imported`.
create or replace function jobs.job_money(business uuid, job uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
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
    'parts_by_tech_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                             where p.business_id = saved.business_id and p.job_id = saved.id
                               and p.paid_by = 'tech'),
    'parts_by_business_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                                 where p.business_id = saved.business_id and p.job_id = saved.id
                                   and p.paid_by = 'business'),
    'receipt_sent_at', messaging.receipt_sent_at(saved.business_id, saved.id)));
end
$$;

-- An imported job keeps the money of its file: no correction, estimate, invoice or receipt.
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
  if current.status <> 'done' or current.import_id is not null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Waits for a "Close week" of this tech in flight, so the correction lands wholly before the
  -- close (and is settled by it) or after it (open week), never half in.
  perform ledger.lock_tech_week(correct_check.business, current.tech_id);
  return jsonb_build_object('outcome', 'ok');
end
$$;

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
  if saved.status <> 'done' or saved.import_id is not null then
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

create or replace function jobs.estimate_job(business uuid, job uuid, lock boolean)
returns jobs.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  current jobs.jobs;
begin
  if auth.uid() is null or not (estimate_job.business = any (platform.my_business_ids())) then
    return null;
  end if;
  if not platform.can(estimate_job.business, 'job.close') then
    raise exception 'only someone who prices jobs can work on estimates'
      using errcode = 'insufficient_privilege';
  end if;
  if estimate_job.lock then
    select * into current from jobs.jobs j
     where j.id = estimate_job.job and j.business_id = estimate_job.business and j.deleted_at is null
       and j.import_id is null
       and (j.tech_id is not distinct from auth.uid()
            or (select platform.can(estimate_job.business, 'job.view_all')))
       for update;
  else
    select * into current from jobs.jobs j
     where j.id = estimate_job.job and j.business_id = estimate_job.business and j.deleted_at is null
       and j.import_id is null
       and (j.tech_id is not distinct from auth.uid()
            or (select platform.can(estimate_job.business, 'job.view_all')));
  end if;
  if not found then
    return null;
  end if;
  return current;
end
$$;

create or replace function jobs.receipt_job(business uuid, job uuid)
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'number', j.number,
           'title', (select t.name from jobs.job_types t
                      where t.business_id = j.business_id and t.id = j.job_type_id),
           'address', j.address, 'amountCents', j.amount_cents,
           'taxBasisPoints', coalesce(j.tax_basis_points, 0), 'taxCents', coalesce(j.tax_cents, 0),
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

-- Importing is not making a job, and a type an import added is not a setup.
create or replace function jobs.get_started_signals(business uuid)
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'job_types_saved',
      exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = get_started_signals.business
                 and l.table_name = 'jobs.job_types'
                 and l.occurred_at > b.created_at
                 -- An edit's new version copies trade_pack, but the edit's update counts.
                 and not (l.action = 'jobs.job_types.insert' and l.after ->> 'trade_pack' is not null)
                 and not exists (select 1 from jobs.imports i
                                  where i.business_id = l.business_id and l.row_id = any (i.new_type_ids))),
    'create_job',
      exists (select 1 from jobs.jobs j where j.business_id = get_started_signals.business and j.import_id is null),
    'close_job',
      exists (select 1 from jobs.jobs j
               where j.business_id = get_started_signals.business and j.status = 'done'
                 and j.import_id is null))
$$;

-- Finds the names an imported job holds itself.
create or replace function jobs.matching_jobs(business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid, methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz, lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz, done_to timestamptz, cancel_kinds text[], canceled_from timestamptz, canceled_to timestamptz)
returns TABLE(job jobs.jobs, start timestamptz, contact boolean)
language plpgsql
stable
set search_path = ''
as $$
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
    select j as job, jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone) as start,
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
            or (j.customer_id = matching_jobs.customer and not j.is_copy
                and not exists (select 1 from typed t where t.job_id = j.id)))
       and (matching_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (matching_jobs.methods)))
       and (matching_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= matching_jobs.min_cents))
       and (matching_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= matching_jobs.max_cents))
       and (matching_jobs.from_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) >= matching_jobs.from_at)
       -- A job done early stands before its planned start, never after it: the filter above
       -- keeps the index, this one lets the early ones in.
       and (matching_jobs.from_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              >= matching_jobs.from_at)
       and (matching_jobs.to_at is null or jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)
                                              < matching_jobs.to_at)
       -- The same again on plain columns, so the end of the range uses an index too.
       and (matching_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < matching_jobs.to_at
            or (j.status = 'done' and j.closed_at < matching_jobs.to_at))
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
       and (matching_jobs.cancel_kinds is null
            or (j.status = 'canceled'
                and jobs.cancel_kind(j.cancel_reason) = any (matching_jobs.cancel_kinds)))
       and (matching_jobs.canceled_from is null
            or (j.status = 'canceled' and j.closed_at >= matching_jobs.canceled_from))
       and (matching_jobs.canceled_to is null
            or (j.status = 'canceled' and j.closed_at < matching_jobs.canceled_to))
  )
  select s.job, s.start, s.contact from seen s
    left join typed on typed.job_id = (s.job).id
   where matching_jobs.term is null
      -- The number is not personal data: it matches without contact, exactly (not contains).
      or (s.job).number = wanted
      -- A word finds a copy by nothing else: its customer is in no search.
      or (s.contact and not (s.job).is_copy
          and ((s.job).address ilike pattern or (s.job).notes ilike pattern
               or typed.name ilike pattern
               or (s.job).imported_customer_name ilike pattern
               or (s.job).imported_tech_name ilike pattern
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

-- An imported job has a day but no time, so it is in no calendar.
create or replace function jobs.calendar(business uuid, from_day date, days integer, include_canceled boolean DEFAULT false)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  zone text;
  range_start timestamptz;
  range_end timestamptz;
  found jsonb;
  see_names boolean := platform.can(calendar.business, 'customer.view');
  see_customers uuid[] := platform.my_business_ids_with('customer.view');
  see_phones boolean := platform.can(calendar.business, 'team.manage');
begin
  if not platform.can(calendar.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the calendar'
      using errcode = 'insufficient_privilege';
  end if;
  if calendar.days not between 1 and 7 then
    raise exception 'days is 1 to 7' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(calendar.business);
  range_start := calendar.from_day::timestamp at time zone zone;
  range_end := (calendar.from_day + calendar.days)::timestamp at time zone zone;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', j.id, 'status', j.status, 'urgent', j.urgent, 'tech_id', j.tech_id,
           'job_type', jsonb_build_object('name', t.name, 'icon', t.icon),
           'address', case when jobs.sees_customer(j, see_customers) then j.address else '' end,
           'start', s.start, 'planned_start', nullif(jobs.job_start(j.scheduled_at, j.created_at), s.start),
           'minutes', j.duration_minutes,
           'quoted_price_cents', j.quoted_price_cents,
           'offered_to', case when j.status = 'offered'
                              then cardinality(dispatch.open_offer_tech_ids(j.business_id, j.id))
                              else 0 end,
           'customer_name', case when see_names
             then customers.contact_by_id(j.business_id, j.customer_id) ->> 'name' end,
           'late_since', jobs.late_since(j.status, jobs.job_start(j.scheduled_at, j.created_at),
                                         j.status_changed_at, now()),
           'tech_phone', case when see_phones and j.status in ('accepted', 'on_the_way', 'arrived')
             then identity.member_phone(j.business_id, j.tech_id) end)
         order by s.start, j.id), '[]')
    into found
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    cross join lateral (select jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone)) s(start)
   where j.business_id = calendar.business and j.deleted_at is null and j.import_id is null
     and (calendar.include_canceled or j.status <> 'canceled')
     -- Nothing stands after its planned start, so this and the next keep the index.
     and jobs.job_start(j.scheduled_at, j.created_at) >= range_start
     and (jobs.job_start(j.scheduled_at, j.created_at) < range_end
          or (j.status = 'done' and j.closed_at < range_end))
     and s.start >= range_start and s.start < range_end;

  return jsonb_build_object(
    'time_zone', zone,
    'from', calendar.from_day,
    'days', calendar.days,
    'techs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)
                                        order by x.name, x.id), '[]')
                from (select ids.id, coalesce(identity.member_name(calendar.business, ids.id), '') as name
                        from (select unnest(identity.permission_holder_ids(calendar.business, 'job.accept'))
                              union
                              select (r ->> 'tech_id')::uuid from jsonb_array_elements(found) r
                               where r ->> 'tech_id' is not null) ids(id)) x),
    'jobs', found);
end
$$;


-- An imported job with no address says nothing about the area.
create or replace function jobs.usual_area(business uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  middle jsonb;
begin
  if not jobs.can_make_jobs(usual_area.business) then
    raise exception 'only someone who creates jobs can look up addresses'
      using errcode = 'insufficient_privilege';
  end if;
  -- The median, not the mean: one job in another state must not move the middle.
  select jsonb_build_object(
           'lat', percentile_cont(0.5) within group (order by p.lat),
           'lng', percentile_cont(0.5) within group (order by p.lng), 'text', null)
    into middle
    from (select l.lat, l.lng from jobs.job_places l
            join jobs.jobs j on j.business_id = l.business_id and j.id = l.job_id
           where l.business_id = usual_area.business and not j.is_copy
           order by l.saved_at desc limit 100) p
  having count(*) > 0;
  return coalesce(middle, jsonb_build_object('lat', null, 'lng', null, 'text', coalesce(
    identity.business_address_line(usual_area.business),
    (select nullif(btrim(j.address), '') from jobs.jobs j
      where j.business_id = usual_area.business and j.deleted_at is null and not j.is_copy
        -- What an erased customer's job and an imported one with no address hold in its place.
        and j.address not in ('erased', 'No address')
      order by j.created_at desc limit 1))));
end
$$;

-- 5. Sums. A job with unknown shares counts as 0, its parts too, and is counted beside: nobody adds up a guess.

-- Dropped and made again: a function can't get one more answer column. Nobody is granted it.
drop function jobs.closed_rows_in(uuid, timestamptz, timestamptz);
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
     and j.status in ('done', 'canceled')
     and j.closed_at >= closed_rows_in.from_at and j.closed_at < closed_rows_in.to_at
$$;
revoke all on function jobs.closed_rows_in(uuid, timestamptz, timestamptz) from public;

-- `start_at` is null for an imported job: its noon is not a time anybody worked.
-- Dropped and made again: a function can't get one more answer column. Nobody is granted it.
drop function jobs.insight_rows_in(uuid, timestamptz, timestamptz);
create or replace function jobs.insight_rows_in(business uuid, from_at timestamptz, to_at timestamptz)
returns TABLE(id uuid, status text, closed_at timestamptz, start_at timestamptz, tech_id uuid, job_type_id uuid, charged_cents bigint, kept_cents bigint, tech_pay_cents bigint, parts_cents bigint, payment_method text, paid_to text, lead_source text, area text, quoted_price_cents bigint, cancel_kind text, share_unknown boolean)
language sql
stable
set search_path = ''
as $$
  select c.id, c.status, c.closed_at, case when j.import_id is null then jobs.job_start(j.scheduled_at, j.created_at) end, c.tech_id,
         c.job_type_id, c.amount_cents, c.business_share_cents - c.parts_business_cents,
         c.tech_share_cents - c.parts_tech_cents, c.parts_business_cents + c.parts_tech_cents,
         j.payment_method, j.paid_to, j.lead_source, coalesce(p.city, p.postal_code),
         j.quoted_price_cents,
         case when c.status = 'canceled' then jobs.cancel_kind(j.cancel_reason) end, c.share_unknown
    from jobs.closed_rows_in(insight_rows_in.business, insight_rows_in.from_at, insight_rows_in.to_at) c
    join jobs.jobs j on j.business_id = insight_rows_in.business and j.id = c.id
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
$$;
revoke all on function jobs.insight_rows_in(uuid, timestamptz, timestamptz) from public;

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
     and j.closed_at >= done_in.from_at and j.closed_at < done_in.to_at
$$;

-- What a day or month says of jobs whose kept money is not known; nothing when there are none.
create function analytics.unknown_jobs(jobs bigint) returns jsonb
language sql immutable set search_path = '' as $$
  select case when unknown_jobs.jobs > 0 then jsonb_build_object('kept_unknown_jobs', unknown_jobs.jobs)
              else '{}' end
$$;
revoke all on function analytics.unknown_jobs(bigint) from public;

-- Busy hours leave out jobs with no time; `kept_unknown_jobs` says how many jobs "kept" leaves out.
create or replace function analytics.owner_insights_on(business uuid, month text, tech uuid, today date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  zone text := identity.business_time_zone(owner_insights_on.business);
  first_day date := to_date(owner_insights_on.month, 'YYYY-MM');
  next_month date := (first_day + interval '1 month')::date;
  is_running boolean := date_trunc('month', owner_insights_on.today)::date = first_day;
  percents jsonb := identity.split_percents(owner_insights_on.business, owner_insights_on.tech);
  jobs_ever bigint;
  first_jobs jsonb := '[]';
  booked jsonb := '[]';
  sums jsonb;
begin
  select coalesce(sum(s.jobs_done), 0) into jobs_ever
    from analytics.monthly_stats s where s.business_id = owner_insights_on.business;

  -- Under 10 (the contract's MIN_JOBS_FOR_CHARTS) the page shows these jobs, whatever the month.
  if jobs_ever < 10 and owner_insights_on.tech is null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'job_id', c.id, 'job_type_name', l.latest_name, 'tech_id', c.tech_id,
             'tech_name', identity.member_name(owner_insights_on.business, c.tech_id),
             'closed_at', c.closed_at, 'charged_cents', c.charged_cents, 'kept_cents', c.kept_cents,
             'kept_unknown', c.share_unknown)), '[]')
      into first_jobs
      from jobs.insight_rows_in(owner_insights_on.business, '-infinity', 'infinity') c
      join jobs.latest_job_types(owner_insights_on.business) l on l.id = c.job_type_id
     where c.status = 'done';
  end if;

  if is_running then
    select coalesce(jsonb_agg(jsonb_build_object(
             'day', extract(day from b.start_at at time zone zone)::int,
             'quoted_price_cents', b.quoted_price_cents, 'job_percent', b.job_percent,
             'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent,
             'tax_basis_points', b.tax_basis_points, 'tech_shares_tax', b.tech_shares_tax)), '[]')
      into booked
      from jobs.booked_in(owner_insights_on.business, first_day::timestamp at time zone zone,
                          next_month::timestamp at time zone zone) b
     where owner_insights_on.tech is null or b.tech_id = owner_insights_on.tech;
  end if;

  with closed as materialized (
    select c.*, (c.closed_at at time zone zone)::date as closed_day,
           c.start_at at time zone zone as local_start, c.status = 'done' as is_done,
           owner_insights_on.tech is null or c.tech_id is not distinct from owner_insights_on.tech as is_mine
      from jobs.insight_rows_in(owner_insights_on.business,
             (first_day - interval '2 months')::timestamp at time zone zone,
             next_month::timestamp at time zone zone) c
  ), this_month as (
    select * from closed where closed_day >= first_day
  ), my_month as (
    select * from this_month where is_mine
  ), day_sums as (
    select closed_day, jsonb_build_object(
             'day', extract(day from closed_day)::int,
             'charged_cents', coalesce(sum(charged_cents) filter (where is_done), 0),
             'kept_cents', coalesce(sum(kept_cents) filter (where is_done), 0),
             'tech_pay_cents', coalesce(sum(tech_pay_cents) filter (where is_done), 0),
             'parts_cents', coalesce(sum(parts_cents) filter (where is_done), 0),
             'jobs_done', count(*) filter (where is_done),
             'jobs_canceled', count(*) filter (where not is_done))
             || analytics.unknown_jobs(count(*) filter (where share_unknown)) as item
      from closed
     where is_mine and closed_day >= first_day - interval '1 month'
     group by closed_day
  ), month_sums as (
    select m.first, jsonb_build_object(
             'month', to_char(m.first, 'YYYY-MM'),
             'charged_cents', coalesce(sum(s.revenue_cents), 0),
             'kept_cents', coalesce(sum(s.business_share_cents - s.parts_business_cents), 0),
             'tech_pay_cents', coalesce(sum(s.tech_share_cents - s.parts_tech_cents), 0),
             'parts_cents', coalesce(sum(s.parts_business_cents + s.parts_tech_cents), 0),
             'jobs_done', coalesce(sum(s.jobs_done), 0),
             'jobs_canceled', coalesce(sum(s.jobs_canceled), 0))
             || analytics.unknown_jobs(sum(s.jobs_share_unknown)) as item
      from (select (first_day - make_interval(months => n))::date as first from generate_series(0, 5) n) m
      left join analytics.monthly_stats s
        on s.business_id = owner_insights_on.business and s.month = m.first
       and (owner_insights_on.tech is null or s.tech_id = owner_insights_on.tech)
     group by m.first
  ), type_sums as (
    -- For one tech the row also holds the other techs' jobs of the type, for the same job prices.
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select jsonb_build_object(
             'job_type_id', l.latest_id, 'name', l.latest_name,
             'jobs_done', count(*) filter (where t.is_mine),
             'charged_cents', sum(t.charged_cents) filter (where t.is_mine),
             'kept_cents', sum(t.kept_cents) filter (where t.is_mine),
             'kept_unknown_jobs', count(*) filter (where t.is_mine and t.share_unknown),
             'others_jobs_done', count(*) filter (where not t.is_mine and t.tech_id is not null),
             'others_charged_cents',
               coalesce(sum(t.charged_cents) filter (where not t.is_mine and t.tech_id is not null), 0)) as item
      from this_month t
      join jobs.latest_job_types(owner_insights_on.business) l on l.id = t.job_type_id
     where t.is_done
     group by l.latest_id, l.latest_name
    having count(*) filter (where t.is_mine) > 0
  ), tech_sums as (
    -- Always every tech: one tech is shown next to the others.
    select tech_id, jsonb_build_object(
             'tech_id', tech_id, 'name', identity.member_name(owner_insights_on.business, tech_id),
             'charged_cents', coalesce(sum(charged_cents) filter (where is_done), 0),
             'kept_cents', coalesce(sum(kept_cents) filter (where is_done), 0),
             'tech_pay_cents', coalesce(sum(tech_pay_cents) filter (where is_done), 0),
             'parts_cents', coalesce(sum(parts_cents) filter (where is_done), 0),
             'jobs_done', count(*) filter (where is_done),
             'jobs_canceled', count(*) filter (where not is_done)) as item
      from this_month
     group by tech_id
  ), busy as (
    -- 2-hour blocks (the contract's BUSY_BLOCK_HOURS) of the start, for jobs closed in the 3 months.
    select jsonb_build_object(
             'weekday', extract(dow from local_start)::int,
             'start_hour', extract(hour from local_start)::int / 2 * 2,
             'jobs', count(*), 'jobs_in_month', count(*) filter (where closed_day >= first_day)) as item
      from closed
     where is_mine and is_done and local_start is not null
     group by extract(dow from local_start)::int, extract(hour from local_start)::int / 2 * 2
  ), got_away as (
    select jsonb_build_object(
             'reason', cancel_kind, 'jobs', count(*), 'quoted_cents', coalesce(sum(quoted_price_cents), 0),
             'jobs_without_price', count(*) filter (where quoted_price_cents is null)) as item
      from my_month
     where not is_done and cancel_kind <> 'made_by_mistake'
     group by cancel_kind
  ), areas as (
    select jsonb_build_object('area', area, 'jobs_done', count(*), 'charged_cents', sum(charged_cents),
                              'kept_cents', sum(kept_cents),
                              'kept_unknown_jobs', count(*) filter (where share_unknown)) as item
      from my_month where is_done group by area
  ), sources as (
    select jsonb_build_object('lead_source', lead_source, 'jobs_done', count(*),
                              'charged_cents', sum(charged_cents)) as item
      from my_month where is_done group by lead_source
  ), payments as (
    select jsonb_build_object('method', payment_method, 'paid_to', paid_to, 'jobs_done', count(*),
                              'charged_cents', sum(charged_cents)) as item
      -- An imported job has no start, and its file doesn't say who took the money.
      from my_month where is_done and start_at is not null group by payment_method, paid_to
  )
  select jsonb_build_object(
      'kept_unknown_jobs', (select count(*) from my_month where share_unknown),
      'days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_sums where closed_day >= first_day),
      'before_days', (select coalesce(jsonb_agg(item order by closed_day), '[]') from day_sums where closed_day < first_day),
      'months', (select jsonb_agg(item order by first) from month_sums),
      'job_types', (select coalesce(jsonb_agg(item), '[]') from type_sums),
      'techs', (select coalesce(jsonb_agg(item order by tech_id), '[]') from tech_sums),
      'busy', (select coalesce(jsonb_agg(item), '[]') from busy),
      'got_away', (select coalesce(jsonb_agg(item), '[]') from got_away),
      'areas', (select coalesce(jsonb_agg(item), '[]') from areas),
      'lead_sources', (select coalesce(jsonb_agg(item), '[]') from sources),
      'payments', (select coalesce(jsonb_agg(item), '[]') from payments))
    into sums;

  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'is_running', is_running,
    'through_day', extract(day from case when is_running then owner_insights_on.today else next_month - 1 end)::int,
    'business_percent', percents -> 'business_percent',
    'tech', case when owner_insights_on.tech is not null then jsonb_build_object(
              'tech_id', owner_insights_on.tech,
              'name', identity.member_name(owner_insights_on.business, owner_insights_on.tech),
              'tech_percent', percents -> 'tech_percent') end,
    'tax_to_hand_over_cents', case when owner_insights_on.tech is null then
      jobs.tax_in(owner_insights_on.business, first_day::timestamp at time zone zone,
                  next_month::timestamp at time zone zone) end,
    'booked', booked,
    'jobs_ever', jobs_ever,
    'first_jobs', first_jobs) || sums;
end
$$;

create or replace function analytics.refresh_monthly_stats(business uuid, month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
-- Column names (month) win over the parameter of the same name; the parameter is always qualified.
#variable_conflict use_column
declare
  zone text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('analytics.monthly_stats ' || refresh_monthly_stats.business::text),
    refresh_monthly_stats.month - date '2000-01-01');
  zone := identity.business_time_zone(refresh_monthly_stats.business);

  insert into analytics.monthly_stats as s (business_id, month, tech_id, job_type_id, jobs_done, jobs_canceled,
         revenue_cents, tech_share_cents, business_share_cents, parts_business_cents, parts_tech_cents, jobs_share_unknown)
  select refresh_monthly_stats.business, refresh_monthly_stats.month, c.tech_id, c.job_type_id,
         count(*) filter (where c.status = 'done'),
         count(*) filter (where c.status = 'canceled'),
         coalesce(sum(c.amount_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.tech_share_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.business_share_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.parts_business_cents) filter (where c.status = 'done'), 0),
         coalesce(sum(c.parts_tech_cents) filter (where c.status = 'done'), 0),
         count(*) filter (where c.share_unknown)
    from jobs.closed_rows_in(refresh_monthly_stats.business,
           refresh_monthly_stats.month::timestamp at time zone zone,
           (refresh_monthly_stats.month + interval '1 month')::timestamp at time zone zone) c
   group by c.tech_id, c.job_type_id
  on conflict (business_id, month, tech_id, job_type_id) do update
     set jobs_done = excluded.jobs_done, jobs_canceled = excluded.jobs_canceled,
         revenue_cents = excluded.revenue_cents, tech_share_cents = excluded.tech_share_cents,
         business_share_cents = excluded.business_share_cents,
         parts_business_cents = excluded.parts_business_cents, parts_tech_cents = excluded.parts_tech_cents,
         jobs_share_unknown = excluded.jobs_share_unknown
   where (s.jobs_done, s.jobs_canceled, s.revenue_cents, s.tech_share_cents, s.business_share_cents,
          s.parts_business_cents, s.parts_tech_cents, s.jobs_share_unknown)
         is distinct from
         (excluded.jobs_done, excluded.jobs_canceled, excluded.revenue_cents, excluded.tech_share_cents,
          excluded.business_share_cents, excluded.parts_business_cents, excluded.parts_tech_cents,
          excluded.jobs_share_unknown);

  update analytics.monthly_stats s
     set jobs_done = 0, jobs_canceled = 0, revenue_cents = 0, tech_share_cents = 0,
         business_share_cents = 0, parts_business_cents = 0, parts_tech_cents = 0, jobs_share_unknown = 0
   where s.business_id = refresh_monthly_stats.business and s.month = refresh_monthly_stats.month
     and (s.jobs_done, s.jobs_canceled, s.revenue_cents, s.tech_share_cents, s.business_share_cents,
          s.parts_business_cents, s.parts_tech_cents, s.jobs_share_unknown) <> (0, 0, 0, 0, 0, 0, 0, 0)
     and not exists (
       select 1 from jobs.closed_rows_in(refresh_monthly_stats.business,
                       refresh_monthly_stats.month::timestamp at time zone zone,
                       (refresh_monthly_stats.month + interval '1 month')::timestamp at time zone zone) c
        where c.tech_id is not distinct from s.tech_id and c.job_type_id = s.job_type_id);
end
$$;

create or replace function analytics.check_monthly_stats()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  business record;
  first_day date;
  zone text;
  checked integer := 0;
  drifted integer := 0;
  drifted_businesses integer := 0;
  business_drifted boolean;
begin
  for business in select b.id from identity.businesses b order by b.id loop
    checked := checked + 1;
    business_drifted := false;
    zone := identity.business_time_zone(business.id);
    -- Summary minus live per key: any key whose sums are not all 0 differs.
    for first_day in
      select distinct d.month
        from (select s.month, s.tech_id, s.job_type_id, s.jobs_done::bigint as jobs_done,
                     s.jobs_canceled::bigint as jobs_canceled, s.revenue_cents, s.tech_share_cents,
                     s.business_share_cents, s.parts_business_cents, s.parts_tech_cents,
                     s.jobs_share_unknown::bigint as jobs_share_unknown
                from analytics.monthly_stats s where s.business_id = business.id
              union all
              select date_trunc('month', c.closed_at at time zone zone)::date, c.tech_id, c.job_type_id,
                     -(c.status = 'done')::int, -(c.status = 'canceled')::int,
                     case when c.status = 'done' then -c.amount_cents else 0 end,
                     case when c.status = 'done' then -c.tech_share_cents else 0 end,
                     case when c.status = 'done' then -c.business_share_cents else 0 end,
                     case when c.status = 'done' then -c.parts_business_cents else 0 end,
                     case when c.status = 'done' then -c.parts_tech_cents else 0 end,
                     -(c.share_unknown)::int
                from jobs.closed_rows_in(business.id, '-infinity', 'infinity') c) d
       group by d.month, d.tech_id, d.job_type_id
      having (sum(d.jobs_done), sum(d.jobs_canceled), coalesce(sum(d.revenue_cents), 0),
              coalesce(sum(d.tech_share_cents), 0), coalesce(sum(d.business_share_cents), 0),
              sum(d.parts_business_cents), sum(d.parts_tech_cents), sum(d.jobs_share_unknown))
             <> (0, 0, 0, 0, 0, 0, 0, 0)
       order by d.month
    loop
      perform analytics.refresh_monthly_stats(business.id, first_day);
      drifted := drifted + 1;
      business_drifted := true;
    end loop;
    if business_drifted then
      drifted_businesses := drifted_businesses + 1;
    end if;
  end loop;

  if drifted > 0 then
    raise warning 'monthly stats check: % drifted months in % businesses', drifted, drifted_businesses;
  end if;

  return jsonb_build_object('businesses_checked', checked, 'drifted_months', drifted);
end
$$;

-- One job with an unknown share makes the month's profit unknown, not lower.
create or replace function analytics.stats_numbers(business uuid, first_day date, tech uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with sums as (
    select coalesce(sum(s.jobs_done), 0) as done,
           coalesce(sum(s.jobs_canceled), 0) as canceled,
           coalesce(sum(s.revenue_cents), 0) as revenue,
           coalesce(sum(s.business_share_cents - s.parts_business_cents), 0) as profit,
           coalesce(sum(s.tech_share_cents - s.parts_tech_cents), 0) as earnings,
           coalesce(sum(s.jobs_share_unknown), 0) as unknown
      from analytics.monthly_stats s
     where s.business_id = stats_numbers.business and s.month = stats_numbers.first_day
       and (stats_numbers.tech is null or s.tech_id = stats_numbers.tech)
  )
  select jsonb_build_object(
    'revenue_cents', revenue,
    'jobs_done', done,
    'jobs_canceled', canceled,
    'average_cents', case when done > 0 then round(revenue::numeric / done)::bigint end,
    'cancel_rate_basis_points',
      case when done + canceled > 0 then round(canceled * 10000::numeric / (done + canceled))::bigint end,
    'business_profit_cents', case when stats_numbers.tech is null and unknown = 0 then profit end,
    'earnings_cents', case when stats_numbers.tech is not null then earnings end)
  from sums
$$;

-- As 20261227170000, plus how many jobs "kept" leaves out.
create or replace function analytics.returning_customers_on(business uuid, month text, sees_customers boolean, today date)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(returning_customers_on.business);
  first_day date := to_date(returning_customers_on.month, 'YYYY-MM');
  next_month date := (first_day + interval '1 month')::date;
  month_end timestamptz := next_month::timestamp at time zone zone;
  is_running boolean := date_trunc('month', returning_customers_on.today)::date = first_day;
  sums jsonb;
begin
  with done as materialized (
    -- nth 1 is the customer's first finished job; every later one came back.
    select d.*, row_number() over jobs_of_customer as nth,
           lead(d.closed_at) over jobs_of_customer as next_closed_at
      from jobs.done_by_customer(returning_customers_on.business, month_end) d
    window jobs_of_customer as (partition by d.customer_id order by d.closed_at, d.id)
  ), day_sums as (
    -- The money comes from the same rows as analytics.owner_insights_on, so the two always match.
    select (c.closed_at at time zone zone)::date as closed_day, d.nth > 1 as came_back,
           count(*) as jobs_done, sum(c.amount_cents) as charged_cents,
           sum(c.business_share_cents - c.parts_business_cents) as kept_cents,
           count(*) filter (where c.share_unknown) as kept_unknown_jobs
      from jobs.closed_rows_in(returning_customers_on.business,
             (first_day - interval '1 month')::timestamp at time zone zone, month_end) c
      join done d on d.id = c.id
     group by 1, 2
  ), day_items as (
    select s.closed_day, s.came_back, jsonb_build_object(
             'day', extract(day from s.closed_day)::int, 'came_back', s.came_back, 'jobs_done', s.jobs_done,
             'charged_cents', s.charged_cents, 'kept_cents', s.kept_cents,
             'kept_unknown_jobs', s.kept_unknown_jobs) as item
      from day_sums s
  ), month_counts as (
    select date_trunc('month', d.closed_at at time zone zone)::date as first,
           count(*) filter (where d.nth > 1) as came_back, count(*) filter (where d.nth = 1) as new
      from done d
     where d.closed_at >= (first_day - interval '5 months')::timestamp at time zone zone
     group by 1
  ), first_jobs as (
    -- 3 months of first jobs that end 3 months before the asked one, so each had its 2 months to
    -- come back (the contract's COME_BACK_RATE_MONTHS and COME_BACK_MONTHS). Whole days count.
    select f.tech_id, f.job_type_id,
           coalesce((f.next_closed_at at time zone zone)::date
                      <= ((f.closed_at at time zone zone)::date + interval '2 months')::date, false) as came_back
      from done f
     where f.nth = 1
       and f.closed_at >= (first_day - interval '5 months')::timestamp at time zone zone
       and f.closed_at < (first_day - interval '2 months')::timestamp at time zone zone
  ), type_counts as (
    -- B238: every version of a renamed type is one row, under its newest id and name.
    select l.latest_id, l.latest_name, count(*) as first_jobs, count(*) filter (where f.came_back) as came_back
      from first_jobs f
      join jobs.latest_job_types(returning_customers_on.business) l on l.id = f.job_type_id
     group by l.latest_id, l.latest_name
  ), tech_counts as (
    select f.tech_id, count(*) as first_jobs, count(*) filter (where f.came_back) as came_back
      from first_jobs f
     group by f.tech_id
  ), good_customers as materialized (
    select d.customer_id, count(*) as jobs_done, sum(d.charged_cents) as charged_cents,
           max(d.closed_at) as last_job_at
      from done d
     where returning_customers_on.sees_customers
     group by d.customer_id
    having count(*) >= 2
  ), best as (
    select c.name, g.*
      from good_customers g
      join customers.contacts_of(returning_customers_on.business,
             (select array_agg(good_customers.customer_id) from good_customers)) c on c.id = g.customer_id
     order by g.jobs_done desc, g.charged_cents desc, g.customer_id
     limit 5
  )
  select jsonb_build_object(
      'days', (select coalesce(jsonb_agg(item order by closed_day, came_back), '[]')
                 from day_items where closed_day >= first_day),
      'before_days', (select coalesce(jsonb_agg(item order by closed_day, came_back), '[]')
                        from day_items where closed_day < first_day),
      'months', (select jsonb_agg(jsonb_build_object(
                          'month', to_char(m.first, 'YYYY-MM'), 'came_back', coalesce(c.came_back, 0),
                          'new', coalesce(c.new, 0)) order by m.first)
                   from (select (first_day - make_interval(months => n))::date as first
                           from generate_series(0, 5) n) m
                   left join month_counts c on c.first = m.first),
      'job_types', (select coalesce(jsonb_agg(jsonb_build_object(
                             'job_type_id', latest_id, 'name', latest_name, 'first_jobs', first_jobs,
                             'came_back', came_back)), '[]') from type_counts),
      'techs', (select coalesce(jsonb_agg(jsonb_build_object(
                         'tech_id', tech_id,
                         'name', identity.member_name(returning_customers_on.business, tech_id),
                         'first_jobs', first_jobs, 'came_back', came_back)), '[]') from tech_counts),
      -- A booked job is a past customer's when they have a finished job by now.
      'booked', case when is_running then
                  (select coalesce(jsonb_agg(jsonb_build_object(
                            'day', extract(day from b.start_at at time zone zone)::int,
                            'quoted_price_cents', b.quoted_price_cents, 'job_percent', b.job_percent,
                            'job_type_percent', b.job_type_percent, 'tech_percent', b.tech_percent,
                            'tax_basis_points', b.tax_basis_points, 'tech_shares_tax', b.tech_shares_tax)
                            order by b.start_at), '[]')
                     from jobs.booked_in(returning_customers_on.business,
                            first_day::timestamp at time zone zone, month_end) b
                    where b.customer_id in (select d.customer_id from done d where d.nth = 1))
                else '[]' end,
      'best_customers', case when returning_customers_on.sees_customers then
                          (select coalesce(jsonb_agg(jsonb_build_object(
                                    'customer_id', customer_id, 'name', name, 'jobs_done', jobs_done,
                                    'charged_cents', charged_cents, 'last_job_at', last_job_at)
                                    order by jobs_done desc, charged_cents desc, customer_id), '[]')
                             from best) end)
    into sums;

  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'is_running', is_running,
    'through_day', extract(day from case when is_running then returning_customers_on.today else next_month - 1 end)::int,
    'business_percent', identity.split_percents(returning_customers_on.business, null) -> 'business_percent',
    'jobs_ever', (select coalesce(sum(s.jobs_done), 0) from analytics.monthly_stats s
                   where s.business_id = returning_customers_on.business),
    'call_again', (select count(*) from analytics.customers_to_call(returning_customers_on.business,
                                                                    returning_customers_on.today))) || sums;
end
$$;

-- Starts at the oldest imported job when that is before the business joined.
create or replace function analytics.history_months(business uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  zone text;
  this_month date;
  first_month date;
  tech uuid;
begin
  if not coalesce(history_months.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its months'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(history_months.business);
  this_month := date_trunc('month', now() at time zone zone)::date;
  if not platform.can(history_months.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  -- A tech's own numbers hold no imported jobs, so they get no empty months for them.
  select greatest(least(date_trunc('month', b.created_at at time zone zone)::date,
                        case when tech is null then
                          jobs.first_imported_month(history_months.business, zone) end),
                  (this_month - interval '119 months')::date)
    into first_month
    from identity.businesses b where b.id = history_months.business;
  return jsonb_build_object(
    'time_zone', zone,
    'settle_up_weekday', (select b.settle_up_weekday from identity.businesses b
                           where b.id = history_months.business),
    'scope', case when tech is null then 'business' else 'own' end,
    'months', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'month', to_char(m.first_day, 'YYYY-MM'),
                 'revenue_cents', n.numbers -> 'revenue_cents',
                 'jobs_done', n.numbers -> 'jobs_done',
                 'average_cents', n.numbers -> 'average_cents',
                 'business_profit_cents', n.numbers -> 'business_profit_cents',
                 'earnings_cents', n.numbers -> 'earnings_cents',
                 'imported_jobs', case when tech is null then
                   jobs.imported_in(history_months.business, m.from_at, m.to_at) end,
                 'settlement',
                   case when m.first_day = this_month
                          or ledger.unsettled_in(history_months.business, m.from_at, m.to_at, tech)
                        then 'open' else 'closed' end)
               order by m.first_day desc)
        from (select d::date as first_day,
                     d::timestamp at time zone zone as from_at,
                     (d + interval '1 month')::timestamp at time zone zone as to_at
                from generate_series(this_month, first_month, interval '-1 month') d) m
        cross join lateral (
          select analytics.stats_numbers(history_months.business, m.first_day, tech) as numbers) n),
      '[]'));
end
$$;

-- An import refreshes each month once, at its end, not once per job.
create or replace function analytics.job_changed_monthly_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  months jsonb := '[]';
  key record;
begin
  if platform.mark_is_open('jobs.importing', null) then
    return null;
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.status in ('done', 'canceled') and old.closed_at is not null then
    months := months || jsonb_build_object('business', old.business_id,
      'month', date_trunc('month', old.closed_at at time zone identity.business_time_zone(old.business_id))::date);
  end if;
  if tg_op in ('UPDATE', 'INSERT') and new.status in ('done', 'canceled') and new.closed_at is not null then
    months := months || jsonb_build_object('business', new.business_id,
      'month', date_trunc('month', new.closed_at at time zone identity.business_time_zone(new.business_id))::date);
  end if;
  -- Why ordered: locks in a fixed (business, month) order, so no deadlock with another close.
  for key in
    select distinct (m ->> 'business')::uuid as business_id, (m ->> 'month')::date as month
      from jsonb_array_elements(months) m
     order by 1, 2
  loop
    perform analytics.refresh_monthly_stats(key.business_id, key.month);
  end loop;
  return null;
end
$$;

create or replace function analytics.parts_added_monthly_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key record;
begin
  if platform.mark_is_open('jobs.importing', null) then
    return null;
  end if;
  for key in
    select distinct c.business_id,
           date_trunc('month', c.closed_at at time zone identity.business_time_zone(c.business_id))::date as month
      from (select a.business_id, jobs.closed_at_of(a.business_id, a.job_id) as closed_at from added a) c
     where c.closed_at is not null
     -- Why ordered: fixed (business, month) lock order, see refresh_monthly_stats.
     order by 1, 2
  loop
    perform analytics.refresh_monthly_stats(key.business_id, key.month);
  end loop;
  return null;
end
$$;

-- 6. Check, save, list and undo.

create function jobs.import_answer(saved jobs.imports) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'file_name', saved.file_name, 'jobs', saved.jobs,
    'charged_cents', saved.charged_cents, 'new_customers', saved.new_customers,
    'left_out_rows', saved.left_out_rows, 'first_day', saved.first_day, 'last_day', saved.last_day,
    'created_at', saved.created_at,
    'created_by_name', identity.member_name(saved.business_id, saved.created_by))
$$;

-- Changes with every import and every undo, so a check that is out of date is noticed.
create function jobs.imports_version(business uuid) returns bigint
language sql stable set search_path = '' as $$
  select count(*) + count(i.undone_at) from jobs.imports i where i.business_id = imports_version.business
$$;

-- What the API compares a file with: the team, job types, known phones and the jobs of those days.
create function jobs.import_facts(business uuid, phones text[], first_day date, last_day date)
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
         where j.business_id = import_facts.business and j.deleted_at is null and j.status = 'done'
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

-- Rows of one phone are one customer; with no phone, of one name.
create function jobs.import_who(phone text, customer text, n integer) returns text
language sql immutable set search_path = '' as $$
  select coalesce(import_who.phone, 'name:' || lower(btrim(import_who.customer)), 'row:' || import_who.n)
$$;

-- Saves the jobs of a file, all or none. `file` is {file_name, left_out_rows, version}; `rows` are
-- {n, sheet, row, day, amount_cents, quoted_cents, job_type_id, new_type_name, phone, customer,
--  address, notes, tech_name, tech_share_cents, parts_cents, parts_by}, checked by the API.
create function jobs.save_import(new_id uuid, business uuid, file jsonb, rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.imports;
  zone text;
  type_ids uuid[];
  people jsonb;
  new_people integer;
  last_number integer;
  one_month date;
begin
  if not platform.can(save_import.business, 'import.run') then
    raise exception 'only someone who may import saves an import' using errcode = 'insufficient_privilege';
  end if;
  -- One import or undo at a time per business.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('job_import:' || save_import.business::text, 0));
  select * into saved from jobs.imports i where i.id = new_id;
  if found then
    if saved.business_id <> save_import.business or saved.undone_at is not null then
      return jsonb_build_object('outcome', 'id_taken');
    end if;
    return jsonb_build_object('outcome', 'saved', 'import', jobs.import_answer(saved));
  end if;
  if jobs.imports_version(save_import.business) <> (save_import.file ->> 'version')::bigint then
    return jsonb_build_object('outcome', 'changed');
  end if;
  zone := identity.business_time_zone(save_import.business);
  if exists (select 1 from jsonb_to_recordset(save_import.rows) as r(day date)
              where r.day >= (now() at time zone zone)::date) then
    return jsonb_build_object('outcome', 'changed');
  end if;
  -- The type may have been archived since the check.
  if exists (select 1 from jsonb_to_recordset(save_import.rows) as r(job_type_id uuid)
              where r.job_type_id is not null
                and not exists (select 1 from jobs.job_types t
                                 where t.business_id = save_import.business and t.id = r.job_type_id
                                   and t.deleted_at is null)) then
    return jsonb_build_object('outcome', 'changed');
  end if;

  -- Closed again below. No exception handler between the two: an error must end the transaction.
  perform platform.open_mark('jobs.importing', null);
  type_ids := jobs.add_imported_types(save_import.business, array(
    select distinct on (lower(btrim(r.new_type_name))) btrim(r.new_type_name)
      from jsonb_to_recordset(save_import.rows) as r(job_type_id uuid, new_type_name text)
     where r.job_type_id is null order by lower(btrim(r.new_type_name))));

  insert into jobs.imports (id, business_id, file_name, created_by, jobs, charged_cents, left_out_rows,
                            new_customers, first_day, last_day, new_type_ids)
  select new_id, save_import.business, save_import.file ->> 'file_name', auth.uid(), count(*),
         sum(r.amount_cents), (save_import.file ->> 'left_out_rows')::integer, 0, min(r.day), max(r.day), type_ids
    from jsonb_to_recordset(save_import.rows) as r(day date, amount_cents bigint);

  -- Customers before the number, as jobs.create_job takes them, so the two never wait for each other.
  select jsonb_object_agg(k.key, k.id), count(*) filter (where k.added) into people, new_people
    from customers.save_imported(save_import.business, (
      -- The newest name and address the file has for them.
      select jsonb_agg(jsonb_build_object('key', p.who, 'phone', p.phone, 'name', p.name,
                                          'address', p.address, 'jobs', p.jobs))
        from (select jobs.import_who(r.phone, r.customer, r.n) as who, min(r.phone) as phone, count(*) as jobs,
                     (array_agg(r.customer order by r.day desc, r.n desc) filter (where r.customer is not null))[1] as name,
                     (array_agg(r.address order by r.day desc, r.n desc) filter (where r.address is not null))[1] as address
                from jsonb_to_recordset(save_import.rows)
                       as r(n integer, day date, phone text, customer text, address text)
               group by 1) p)) k;
  update jobs.imports i set new_customers = new_people where i.id = new_id;

  -- As jobs.set_job_number does, once for all: the numbers go on, the oldest job first.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('job_number:' || save_import.business::text, 0));
  select coalesce(max(j.number), 1000) into last_number
    from jobs.jobs j where j.business_id = save_import.business;

  with asked as materialized (
    select r.*, platform.uuid_v7() as id, row_number() over (order by r.day, r.n) as place
      from jsonb_to_recordset(save_import.rows) as r(
        n integer, sheet text, "row" integer, day date, amount_cents bigint, quoted_cents integer,
        job_type_id uuid, new_type_name text, phone text, customer text, address text, notes text,
        tech_name text, tech_share_cents bigint, parts_cents bigint, parts_by text)
  ), made as (
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, quoted_price_cents,
                           status, scheduled_at, closed_at, status_changed_at, created_by, closed_by, number,
                           duration_minutes, amount_cents, tech_share_cents, business_share_cents,
                           import_id, import_sheet, import_row, imported_customer_name, imported_tech_name)
    select a.id, save_import.business, (people ->> jobs.import_who(a.phone, a.customer, a.n))::uuid, t.id,
           coalesce(a.address, 'No address'), a.notes, a.quoted_cents,
           -- Noon: the file has no time, and no time zone moves noon to another day.
           'done', x.noon, x.noon, x.noon, auth.uid(), auth.uid(), last_number + a.place,
           t.duration_minutes, a.amount_cents, a.tech_share_cents, a.amount_cents - a.tech_share_cents,
           new_id, a.sheet, a."row", case when a.phone is null then a.customer end, a.tech_name
      from asked a
      join jobs.job_types t on t.business_id = save_import.business and t.deleted_at is null
       and (t.id = a.job_type_id
            or (a.job_type_id is null and lower(btrim(t.name)) = lower(btrim(a.new_type_name))))
      cross join lateral (select (a.day + time '12:00') at time zone zone as noon) x
     order by a.place
  )
  -- Also $0 of parts: the file says so. No line: it doesn't say.
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  select save_import.business, a.id, 1, 'Parts', 1, a.parts_cents, a.parts_by from asked a
   where a.parts_cents is not null;
  if (select count(*) from jobs.jobs j where j.business_id = save_import.business and j.import_id = new_id)
     <> jsonb_array_length(save_import.rows) then
    raise exception 'an import saves every row or none' using errcode = 'data_exception';
  end if;
  for one_month in
    select distinct date_trunc('month', r.day)::date
      from jsonb_to_recordset(save_import.rows) as r(day date) order by 1
  loop
    perform analytics.refresh_monthly_stats(save_import.business, one_month);
  end loop;
  perform platform.close_mark('jobs.importing');
  select * into saved from jobs.imports i where i.id = new_id;
  return jsonb_build_object('outcome', 'saved', 'import', jobs.import_answer(saved));
end
$$;

-- Adds the job types that aren't there yet and answers their ids.
create function jobs.add_imported_types(business uuid, names text[]) returns uuid[]
language plpgsql set search_path = '' as $$
declare
  one_name text;
  one_id uuid;
  ids uuid[] := '{}';
begin
  -- One add at a time per business, as jobs.add_job_type does.
  perform identity.lock_business(add_imported_types.business);
  foreach one_name in array add_imported_types.names loop
    continue when jobs.job_type_name_taken(add_imported_types.business, one_name, null);
    insert into jobs.job_types (business_id, key, name, icon, duration_minutes, sort)
    values (add_imported_types.business, jobs.free_job_type_key(add_imported_types.business, one_name),
            one_name, 'wrench', 60,
            coalesce((select max(t.sort) + 1 from jobs.job_types t
                       where t.business_id = add_imported_types.business and t.deleted_at is null), 0))
    returning id into one_id;
    ids := ids || one_id;
  end loop;
  return ids;
end
$$;

create function jobs.list_imports(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(list_imports.business, 'import.run') then
    raise exception 'only someone who may import lists imports' using errcode = 'insufficient_privilege';
  end if;
  return coalesce((
    select jsonb_agg(jobs.import_answer(i) order by i.created_at desc, i.id desc)
      from (select x.* from jobs.imports x
             where x.business_id = list_imports.business and x.undone_at is null and x.deleted_at is null
             order by x.created_at desc, x.id desc limit 50) i), '[]');
end
$$;

-- Takes an import back: its jobs, what they held, and what came only with it.
create function jobs.undo_import(business uuid, import uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.imports;
  zone text;
  people jsonb;
  with_other_jobs uuid[];
  customers_removed integer;
  one_month date;
begin
  if not platform.can(undo_import.business, 'import.run') then
    raise exception 'only someone who may import takes one back' using errcode = 'insufficient_privilege';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('job_import:' || undo_import.business::text, 0));
  select * into current from jobs.imports i
   where i.id = undo_import.import and i.business_id = undo_import.business for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.undone_at is not null then
    return jsonb_build_object('outcome', 'undone', 'jobs', current.jobs, 'customers', current.undone_customers);
  end if;

  -- Customers before jobs, as jobs.create_job and customers.erase take them. The sums below then see a job
  -- or a change that got in first.
  perform customers.lock_customers(undo_import.business, array(
    select distinct j.customer_id from jobs.jobs j
     where j.business_id = undo_import.business and j.import_id = current.id));
  -- One list, as in customers.remove_imported.
  with_other_jobs := array(
    select distinct o.customer_id from jobs.jobs o
     where o.business_id = undo_import.business and o.customer_id is not null and o.deleted_at is null
       and o.import_id is distinct from current.id);
  perform platform.open_mark('jobs.importing', null);
  with gone as (
    update jobs.jobs j
       set deleted_at = now(), address = 'erased', notes = null, imported_customer_name = null,
           imported_tech_name = null
     where j.business_id = undo_import.business and j.import_id = current.id and j.deleted_at is null
    returning j.id, j.customer_id
  )
  select jsonb_agg(jsonb_build_object('id', g.customer_id, 'jobs', g.jobs, 'has_other_jobs', g.customer_id = any (with_other_jobs)))
    into people
    from (select x.customer_id, count(*) as jobs from gone x group by x.customer_id) g;
  customers_removed := customers.remove_imported(undo_import.business, people, array(
    select i.created_at from jobs.imports i
     where i.business_id = undo_import.business and (i.id = current.id or i.undone_at is not null)));

  -- Also a type of an import undone before, if this one was the last to use it.
  update jobs.job_types t set deleted_at = now()
   where t.business_id = undo_import.business and t.deleted_at is null and t.updated_at = t.created_at
     and exists (select 1 from jobs.imports i
                  where i.business_id = undo_import.business and t.id = any (i.new_type_ids)
                    and (i.id = current.id or i.undone_at is not null))
     and not exists (select 1 from jobs.jobs j
                      where j.business_id = undo_import.business and j.job_type_id = t.id and j.deleted_at is null);
  zone := identity.business_time_zone(undo_import.business);
  for one_month in
    select distinct date_trunc('month', j.closed_at at time zone zone)::date from jobs.jobs j
     where j.business_id = undo_import.business and j.import_id = current.id order by 1
  loop
    perform analytics.refresh_monthly_stats(undo_import.business, one_month);
  end loop;
  perform platform.close_mark('jobs.importing');
  update jobs.imports i
     set undone_at = now(), undone_by = auth.uid(), undone_customers = customers_removed
   where i.id = current.id;
  return jsonb_build_object('outcome', 'undone', 'jobs', current.jobs, 'customers', customers_removed);
end
$$;

revoke all on function jobs.import_answer(jobs.imports) from public;
revoke all on function jobs.imports_version(uuid) from public;
revoke all on function jobs.import_who(text, text, integer) from public;
revoke all on function jobs.add_imported_types(uuid, text[]) from public;
revoke all on function jobs.import_facts(uuid, text[], date, date) from public;
revoke all on function jobs.save_import(uuid, uuid, jsonb, jsonb) from public;
revoke all on function jobs.list_imports(uuid) from public;
revoke all on function jobs.undo_import(uuid, uuid) from public;
grant execute on function jobs.import_facts(uuid, text[], date, date) to jovi_api;
grant execute on function jobs.save_import(uuid, uuid, jsonb, jsonb) to jovi_api;
grant execute on function jobs.list_imports(uuid) to jovi_api;
grant execute on function jobs.undo_import(uuid, uuid) to jovi_api;

-- 7. An erased member's name goes from imported jobs too: they hold it as text, not as a person.
create function jobs.forget_imported_tech(business uuid, tech_name text) returns void
language sql set search_path = '' as $$
  update jobs.jobs j set imported_tech_name = null
   where j.business_id = forget_imported_tech.business and j.import_id is not null
     and lower(btrim(j.imported_tech_name)) = lower(btrim(forget_imported_tech.tech_name))
$$;
revoke all on function jobs.forget_imported_tech(uuid, text) from public;

-- An account that goes loses its name first, on many ways and with many businesses: caught at the name.
create function identity.forget_imported_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform jobs.forget_imported_tech(m.business_id, old.name)
     from (select distinct x.business_id from identity.memberships x where x.user_id = old.id) m;
  return null;
end
$$;
revoke all on function identity.forget_imported_name() from public;
create trigger forget_imported_name after update of name on identity.users
  for each row when (new.name is null and old.name is not null)
  execute function identity.forget_imported_name();

-- As it was, plus the name on imported jobs: a person can be erased here and keep their login.
create or replace function identity.erase_member_data(
  business uuid, person uuid, at timestamptz, as_of timestamptz default 'infinity') returns void
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  kept_phone text;
  kept_email text;
  wiped boolean;
  kept_name text := identity.member_name(erase_member_data.business, erase_member_data.person);
begin
  -- The newest membership of the person here, live or ended.
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member_data.business and m.user_id = erase_member_data.person
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  -- Read before the login may go below.
  select u.phone, l.email into kept_phone, kept_email
    from identity.users u left join identity.user_logins l on l.user_id = u.id
   where u.id = erase_member_data.person;

  -- The answer goes on the list, so a replay in an older or newer copy decides the same (B412).
  wiped := identity.wipes_login(erase_member_data.business, erase_member_data.person,
                                erase_member_data.at, erase_member_data.as_of);
  if wiped then
    perform identity.erase_login(erase_member_data.person, erase_member_data.at);
  end if;

  if membership.deleted_at is null then
    update identity.memberships m set active = false, deleted_at = erase_member_data.at
     where m.id = membership.id;
  end if;
  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = erase_member_data.at
   where i.business_id = erase_member_data.business
     and (i.phone = kept_phone or i.email = kept_email)
     and i.created_at <= erase_member_data.as_of and i.deleted_at is null and i.used_at is null;
  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(erase_member_data.business, erase_member_data.person);
  perform dispatch.unassign_not_started(erase_member_data.business, erase_member_data.person);
  perform identity.end_sessions_if_no_business(erase_member_data.person);

  perform jobs.erase_member_points(erase_member_data.business, erase_member_data.person);
  perform jobs.forget_imported_tech(erase_member_data.business, kept_name);

  -- The person's other personal values here (audit.columns personal, rows that may change).
  update ledger.fix_requests f set note = null
   where f.business_id = erase_member_data.business and f.tech_id = erase_member_data.person
     and f.note is not null;
  delete from jobs.picked_places p
   where p.business_id = erase_member_data.business and p.user_id = erase_member_data.person;
  delete from identity.member_notes n
   where n.business_id = erase_member_data.business and n.user_id = erase_member_data.person;
  delete from identity.time_off t
   where t.business_id = erase_member_data.business and t.user_id = erase_member_data.person;
  delete from messaging.quiet_hours q
   where q.business_id = erase_member_data.business and q.user_id = erase_member_data.person;
  -- B327: feedback text and device are personal. Kept rows stay findable by sender id.
  update support.feedback f set text = 'Removed', device = 'Removed'
   where f.business_id = erase_member_data.business and f.user_id = erase_member_data.person
     and (f.text <> 'Removed' or f.device <> 'Removed');

  insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at, wiped)
  on conflict do nothing;
end
$$;
