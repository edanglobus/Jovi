-- B332: estimates (light F16). A job has one estimate (one number) in versions; a sent version is
-- frozen and a fix is a new version. The customer approves or declines by email link (B333 calls
-- jobs.decide_estimate); the approved total becomes the job's quoted price.
-- Spec: agent-os/specs/2026-12-22-1400-estimates

-- Tables -----------------------------------------------------------------------------------------

-- One row per version. Money in bigint cents, worked out once by the function that saves and
-- stored, so a sent copy never changes. `expired` is never stored: a sent row past valid_until
-- reads as expired.
create table jobs.estimates (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  -- Per business from 1001, the same on every version of a job's estimate.
  number integer not null check (number > 0),
  version integer not null check (version >= 1),
  previous_version_id uuid,
  status text not null check (status in ('draft', 'sent', 'approved', 'declined', 'replaced')),
  -- 825 is 8.25%.
  tax_basis_points integer not null check (tax_basis_points between 0 and 10000),
  valid_days integer not null check (valid_days between 1 and 365),
  note text check (char_length(note) between 1 and 1000),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  tax_cents bigint not null check (tax_cents >= 0),
  total_cents bigint not null check (total_cents >= 0),
  created_by uuid not null references identity.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  valid_until timestamptz,
  decided_at timestamptz,
  deleted_at timestamptz,
  constraint estimates_business_id unique (business_id, id),
  constraint estimates_job_version unique (business_id, job_id, version),
  constraint estimates_number_version unique (business_id, number, version),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  foreign key (business_id, previous_version_id) references jobs.estimates (business_id, id),
  -- Tax rounds half up to a cent; the total is subtotal plus tax.
  check (tax_cents = (subtotal_cents * tax_basis_points + 5000) / 10000),
  check (total_cents = subtotal_cents + tax_cents),
  check ((version = 1) = (previous_version_id is null)),
  -- Sent fields are set exactly when the estimate is not a draft.
  check ((status = 'draft') = (sent_at is null) and (sent_at is null) = (valid_until is null)),
  check ((decided_at is not null) = (status in ('approved', 'declined')))
);
create index estimates_previous_version on jobs.estimates (business_id, previous_version_id);
create index estimates_created_by on jobs.estimates (created_by);

-- The lines of one version, in `position` order. No deleted_at: a draft's lines are replaced
-- whole on edit (the audit log keeps the old ones) and a sent version's lines never change.
create table jobs.estimate_lines (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  estimate_id uuid not null,
  position integer not null check (position between 1 and 50),
  text text not null check (char_length(text) between 1 and 200 and text !~ '[[:cntrl:]]'),
  quantity integer not null check (quantity between 1 and 999),
  unit_cents bigint not null check (unit_cents between 0 and 10000000),
  total_cents bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, estimate_id) references jobs.estimates (business_id, id),
  constraint estimate_lines_position unique (estimate_id, position),
  check (total_cents = quantity * unit_cents)
);
create index estimate_lines_business_estimate on jobs.estimate_lines (business_id, estimate_id);

create trigger set_updated_at before update on jobs.estimates
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on jobs.estimate_lines
  for each row execute function platform.set_updated_at();

create trigger audit after insert or update or delete on jobs.estimates
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on jobs.estimate_lines
  for each row execute function audit.capture_change();
-- ADR 0011: the note and the line text are free text that may name the customer.
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.estimates', 'id', false),
  ('jobs.estimates', 'business_id', false),
  ('jobs.estimates', 'job_id', false),
  ('jobs.estimates', 'number', false),
  ('jobs.estimates', 'version', false),
  ('jobs.estimates', 'previous_version_id', false),
  ('jobs.estimates', 'status', false),
  ('jobs.estimates', 'tax_basis_points', false),
  ('jobs.estimates', 'valid_days', false),
  ('jobs.estimates', 'note', true),
  ('jobs.estimates', 'subtotal_cents', false),
  ('jobs.estimates', 'tax_cents', false),
  ('jobs.estimates', 'total_cents', false),
  ('jobs.estimates', 'created_by', false),
  ('jobs.estimates', 'created_at', false),
  ('jobs.estimates', 'updated_at', false),
  ('jobs.estimates', 'sent_at', false),
  ('jobs.estimates', 'valid_until', false),
  ('jobs.estimates', 'decided_at', false),
  ('jobs.estimates', 'deleted_at', false),
  ('jobs.estimate_lines', 'id', false),
  ('jobs.estimate_lines', 'business_id', false),
  ('jobs.estimate_lines', 'estimate_id', false),
  ('jobs.estimate_lines', 'position', false),
  ('jobs.estimate_lines', 'text', true),
  ('jobs.estimate_lines', 'quantity', false),
  ('jobs.estimate_lines', 'unit_cents', false),
  ('jobs.estimate_lines', 'total_cents', false),
  ('jobs.estimate_lines', 'created_at', false),
  ('jobs.estimate_lines', 'updated_at', false);

-- Only the definer functions below read and write them: RLS on, no policy, no grant.
alter table jobs.estimates enable row level security;
alter table jobs.estimate_lines enable row level security;
revoke all on jobs.estimates, jobs.estimate_lines
  from public, anon, authenticated, service_role, jovi_api;

-- Frozen copy -------------------------------------------------------------------------------------

-- True inside the customer erase only: jobs.erasing on and running as the owner of
-- jobs.erase_customer_details (its definer), so no one else can set the flag and edit.
create function jobs.estimate_erasing() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(current_setting('jobs.erasing', true), '') = 'on'
     and current_user = (select r.rolname from pg_catalog.pg_proc p
                           join pg_catalog.pg_roles r on r.oid = p.proowner
                          where p.oid = 'jobs.erase_customer_details(uuid,uuid)'::pg_catalog.regprocedure)
$$;

-- A sent copy never changes: only the status moves sent -> approved | declined | replaced (with
-- decided_at), and deleted_at. The customer erase (jobs.estimate_erasing) may clear the note. A draft may only stay a draft or be sent.
create function jobs.keep_estimate_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'a sent estimate is never deleted' using errcode = 'check_violation';
    end if;
    return old;
  end if;
  if old.status = 'draft' then
    if new.status not in ('draft', 'sent') then
      raise exception 'a draft is sent before it is decided' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if (new.id, new.business_id, new.job_id, new.number, new.version, new.previous_version_id,
      new.tax_basis_points, new.valid_days, new.subtotal_cents, new.tax_cents, new.total_cents,
      new.created_by, new.created_at, new.sent_at, new.valid_until)
     is distinct from
     (old.id, old.business_id, old.job_id, old.number, old.version, old.previous_version_id,
      old.tax_basis_points, old.valid_days, old.subtotal_cents, old.tax_cents, old.total_cents,
      old.created_by, old.created_at, old.sent_at, old.valid_until)
     or (new.note is distinct from old.note
         and (new.note is not null or not jobs.estimate_erasing()))
     or (new.status is distinct from old.status
         and not (old.status = 'sent' and new.status in ('approved', 'declined', 'replaced'))) then
    raise exception 'a sent estimate is frozen: make a new version' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger keep_estimate_frozen before update or delete on jobs.estimates
  for each row execute function jobs.keep_estimate_frozen();

-- Lines change only while their estimate is a draft. The customer erase may set a line's text
-- to 'erased' and change nothing else.
create function jobs.keep_estimate_lines_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.text = 'erased' and jobs.estimate_erasing()
     and (to_jsonb(new) - 'text' - 'updated_at') = (to_jsonb(old) - 'text' - 'updated_at') then
    return new;
  end if;
  if exists (select 1 from jobs.estimates e
              where e.status <> 'draft'
                and ((tg_op <> 'INSERT' and e.id = old.estimate_id)
                     or (tg_op <> 'DELETE' and e.id = new.estimate_id))) then
    raise exception 'a sent estimate''s lines are frozen' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;
create trigger keep_estimate_lines_frozen before insert or update or delete on jobs.estimate_lines
  for each row execute function jobs.keep_estimate_lines_frozen();

revoke execute on function jobs.keep_estimate_frozen(), jobs.keep_estimate_lines_frozen(),
  jobs.estimate_erasing()
  from public, anon, authenticated, service_role, jovi_api;

-- Helpers, granted to no one ---------------------------------------------------------------------

-- The answer (contract estimateSchema, snake case). Status is read live: sent and past
-- valid_until is expired. show_note false answers the note as null (jobs.estimate_note_shown).
create function jobs.estimate_answer(saved jobs.estimates, show_note boolean default true) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id,
    'status', case when saved.status = 'sent' and now() >= saved.valid_until then 'expired'
                   else saved.status end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                           'unit_cents', l.unit_cents,
                                                           'total_cents', l.total_cents)
                                        order by l.position)
                         from jobs.estimate_lines l
                        where l.business_id = saved.business_id and l.estimate_id = saved.id), '[]'),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'valid_days', saved.valid_days,
    'note', case when estimate_answer.show_note then saved.note end,
    'created_at', saved.created_at, 'updated_at', saved.updated_at,
    'sent_at', saved.sent_at, 'valid_until', saved.valid_until, 'decided_at', saved.decided_at)
$$;

-- The job the caller may price, or null (not found). Live checks: a member now, job.close
-- (else 42501), a live job of the business, and the own-job rule (the owner any job, a tech
-- only a job assigned to them). `lock` locks the job row, so all writes on one job's estimate
-- (and its close) wait for each other.
create function jobs.estimate_job(business uuid, job uuid, lock boolean) returns jobs.jobs
language plpgsql security definer set search_path = '' as $$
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
       for update;
  else
    select * into current from jobs.jobs j
     where j.id = estimate_job.job and j.business_id = estimate_job.business and j.deleted_at is null;
  end if;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(estimate_job.business, 'job.view_all')) then
    return null;
  end if;
  return current;
end
$$;

-- The note may name the customer: a tech without job.view_all reads it like the customer's
-- details, only until their job closed 24 hours ago (TECH_CONTACT_HOURS in @jovi/shared, the
-- searchJobs rule). jobs.estimate_job lets no one else without job.view_all reach the job.
create function jobs.estimate_note_shown(job jobs.jobs) returns boolean
language sql stable set search_path = '' as $$
  select platform.can(job.business_id, 'job.view_all')
      or job.closed_at is null or job.closed_at > now() - interval '24 hours'
$$;

-- Subtotal of lines given as jsonb [{text, quantity, unit_cents}]. Checks the shape first, so a
-- bad list is refused (22023) instead of failing a cast: a list of at most 50 objects, text a
-- string, quantity a whole number 1-999, unit_cents a whole number 0-10000000.
create function jobs.estimate_lines_subtotal(lines jsonb) returns bigint
language plpgsql immutable set search_path = '' as $$
declare
  given jsonb := coalesce(estimate_lines_subtotal.lines, '[]');
begin
  if pg_catalog.jsonb_typeof(given) <> 'array' or pg_catalog.jsonb_array_length(given) > 50 then
    raise exception 'lines are a list of at most 50' using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(given) l
              where not case
                when pg_catalog.jsonb_typeof(l) = 'object'
                     and pg_catalog.jsonb_typeof(l -> 'text') = 'string'
                     and pg_catalog.jsonb_typeof(l -> 'quantity') = 'number'
                     and pg_catalog.jsonb_typeof(l -> 'unit_cents') = 'number'
                then (l ->> 'quantity')::numeric between 1 and 999
                     and (l ->> 'quantity')::numeric = trunc((l ->> 'quantity')::numeric)
                     and (l ->> 'unit_cents')::numeric between 0 and 10000000
                     and (l ->> 'unit_cents')::numeric = trunc((l ->> 'unit_cents')::numeric)
                else false end) then
    raise exception 'a line has text, a quantity 1-999 and unit_cents 0-10000000'
      using errcode = 'invalid_parameter_value';
  end if;
  return (select coalesce(sum((l ->> 'quantity')::bigint * (l ->> 'unit_cents')::bigint), 0)::bigint
            from pg_catalog.jsonb_array_elements(given) l);
end
$$;

-- Saves lines given as jsonb in their order. Callers check them first with
-- jobs.estimate_lines_subtotal; the table checks refuse bad text (23514).
create function jobs.put_estimate_lines(business uuid, estimate uuid, lines jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents,
                                   total_cents)
  select put_estimate_lines.business, put_estimate_lines.estimate, e.position,
         pg_catalog.btrim(e.line ->> 'text'), (e.line ->> 'quantity')::integer,
         (e.line ->> 'unit_cents')::bigint,
         (e.line ->> 'quantity')::bigint * (e.line ->> 'unit_cents')::bigint
    from pg_catalog.jsonb_array_elements(coalesce(put_estimate_lines.lines, '[]'))
         with ordinality as e(line, position);
end
$$;

revoke execute on function jobs.estimate_answer(jobs.estimates, boolean),
  jobs.estimate_note_shown(jobs.jobs), jobs.estimate_job(uuid, uuid, boolean),
  jobs.estimate_lines_subtotal(jsonb), jobs.put_estimate_lines(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role, jovi_api;

-- Doors for the API (jovi_api, as the caller) -----------------------------------------------------
-- Each answers {outcome, estimate?}. Totals above 10000000 cents (MAX_QUOTED_PRICE_CENTS: the
-- total may become the job's quoted price) answer total_too_large and save nothing.

-- Starts the job's estimate as a draft. input: {lines, tax_basis_points, valid_days, note}.
-- Answers created | not_found | job_closed | estimate_exists | total_too_large.
create function jobs.create_estimate(business uuid, job uuid, input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs := jobs.estimate_job(create_estimate.business, create_estimate.job, true);
  rate integer := coalesce((create_estimate.input ->> 'tax_basis_points')::integer, 0);
  subtotal bigint := jobs.estimate_lines_subtotal(create_estimate.input -> 'lines');
  tax bigint;
  next_number integer;
  saved jobs.estimates;
begin
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if exists (select 1 from jobs.estimates e
              where e.business_id = create_estimate.business and e.job_id = create_estimate.job) then
    return jsonb_build_object('outcome', 'estimate_exists');
  end if;
  tax := (subtotal * rate + 5000) / 10000;
  if subtotal + tax > 10000000 then
    return jsonb_build_object('outcome', 'total_too_large');
  end if;
  -- Creates in one business wait on this lock (as job numbers), so two at once get two numbers.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('estimate_number:' || create_estimate.business::text, 0));
  select coalesce(max(e.number), 1000) + 1 into next_number
    from jobs.estimates e where e.business_id = create_estimate.business;
  insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points,
                              valid_days, note, subtotal_cents, tax_cents, total_cents, created_by)
  values (create_estimate.business, create_estimate.job, next_number, 1, 'draft', rate,
          coalesce((create_estimate.input ->> 'valid_days')::integer, 30),
          nullif(pg_catalog.btrim(create_estimate.input ->> 'note'), ''),
          subtotal, tax, subtotal + tax, auth.uid())
  returning * into saved;
  perform jobs.put_estimate_lines(create_estimate.business, saved.id, create_estimate.input -> 'lines');
  return jsonb_build_object('outcome', 'created', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- The job's newest version. Answers found | not_found (also: no estimate yet).
create function jobs.job_estimate(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs := jobs.estimate_job(job_estimate.business, job_estimate.job, false);
  saved jobs.estimates;
begin
  if current.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from jobs.estimates e
   where e.business_id = job_estimate.business and e.job_id = job_estimate.job
     and e.deleted_at is null
   order by e.version desc limit 1;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found',
                            'estimate', jobs.estimate_answer(saved, jobs.estimate_note_shown(current)));
end
$$;

-- True when a version of the job's estimate is approved: its total is the job's quoted price, so
-- no other version may be sent, changed, revised or decided. Callers hold the job's lock.
create function jobs.estimate_approved(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.estimates e
                  where e.business_id = estimate_approved.business and e.job_id = estimate_approved.job
                    and e.status = 'approved')
$$;
revoke execute on function jobs.estimate_approved(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- A live estimate of the business by id, rights not checked (null when none). Callers check
-- the rights on its job with jobs.estimate_job.
create function jobs.find_estimate(business uuid, estimate_id uuid, lock boolean)
returns jobs.estimates
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.estimates;
begin
  if find_estimate.lock then
    select * into saved from jobs.estimates e
     where e.id = find_estimate.estimate_id and e.business_id = find_estimate.business
       and e.deleted_at is null
       for update;
  else
    select * into saved from jobs.estimates e
     where e.id = find_estimate.estimate_id and e.business_id = find_estimate.business
       and e.deleted_at is null;
  end if;
  return saved;
end
$$;
revoke execute on function jobs.find_estimate(uuid, uuid, boolean)
  from public, anon, authenticated, service_role, jovi_api;

-- One version, older ones too. Answers found | not_found.
create function jobs.estimate(business uuid, estimate_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(estimate.business, estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(estimate.business, current.job_id, false);
begin
  if current.id is null or job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found',
                            'estimate', jobs.estimate_answer(current, jobs.estimate_note_shown(job_row)));
end
$$;

-- Changes a draft. changes: {lines?, tax_basis_points?, valid_days?, note?}; a key left out keeps
-- the saved value, lines replace every line, an empty note clears it. Answers edited | not_found
-- | job_closed | estimate_frozen | estimate_approved | total_too_large.
create function jobs.edit_estimate(business uuid, estimate_id uuid, changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(edit_estimate.business, edit_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(edit_estimate.business, current.job_id, true);
  rate integer;
  subtotal bigint;
  tax bigint;
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(edit_estimate.business, edit_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'estimate_frozen');
  end if;
  if jobs.estimate_approved(edit_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  rate := coalesce((edit_estimate.changes ->> 'tax_basis_points')::integer, current.tax_basis_points);
  subtotal := case when edit_estimate.changes ? 'lines'
                   then jobs.estimate_lines_subtotal(edit_estimate.changes -> 'lines')
                   else current.subtotal_cents end;
  tax := (subtotal * rate + 5000) / 10000;
  if subtotal + tax > 10000000 then
    return jsonb_build_object('outcome', 'total_too_large');
  end if;
  if edit_estimate.changes ? 'lines' then
    delete from jobs.estimate_lines l
     where l.business_id = edit_estimate.business and l.estimate_id = current.id;
    perform jobs.put_estimate_lines(edit_estimate.business, current.id, edit_estimate.changes -> 'lines');
  end if;
  update jobs.estimates e
     set tax_basis_points = rate,
         valid_days = coalesce((edit_estimate.changes ->> 'valid_days')::integer, e.valid_days),
         note = case when edit_estimate.changes ? 'note'
                     then nullif(pg_catalog.btrim(edit_estimate.changes ->> 'note'), '')
                     else e.note end,
         subtotal_cents = subtotal, tax_cents = tax, total_cents = subtotal + tax
   where e.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'edited', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- Freezes a draft and sends it: sent_at now, valid_until sent_at + valid_days (in hours, so a
-- DST change moves nothing), the sent version before it becomes replaced, and EstimateSent
-- {estimateId} goes to the outbox in the same transaction (the email is B333). Answers sent |
-- not_found | job_closed | estimate_frozen | estimate_approved | no_lines | no_customer_email.
create function jobs.send_estimate(business uuid, estimate_id uuid) returns jsonb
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
  if customers.email_of(send_estimate.business, job_row.customer_id) is null then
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

-- A new draft version from the newest one when it is sent, declined or expired: same number,
-- version + 1, a copy of its lines, rate, note and valid days. No version of the job may be
-- approved. Answers revised | not_found | job_closed | estimate_approved | estimate_draft |
-- not_newest.
create function jobs.revise_estimate(business uuid, estimate_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(revise_estimate.business, revise_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(revise_estimate.business, current.job_id, true);
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(revise_estimate.business, revise_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if jobs.estimate_approved(revise_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'estimate_draft');
  end if;
  if exists (select 1 from jobs.estimates e
              where e.business_id = revise_estimate.business and e.job_id = current.job_id
                and e.version > current.version) then
    return jsonb_build_object('outcome', 'not_newest');
  end if;
  insert into jobs.estimates (business_id, job_id, number, version, previous_version_id, status,
                              tax_basis_points, valid_days, note, subtotal_cents, tax_cents,
                              total_cents, created_by)
  values (current.business_id, current.job_id, current.number, current.version + 1, current.id,
          'draft', current.tax_basis_points, current.valid_days, current.note,
          current.subtotal_cents, current.tax_cents, current.total_cents, auth.uid())
  returning * into saved;
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents,
                                   total_cents)
  select l.business_id, saved.id, l.position, l.text, l.quantity, l.unit_cents, l.total_cents
    from jobs.estimate_lines l
   where l.business_id = current.business_id and l.estimate_id = current.id;
  return jsonb_build_object('outcome', 'revised', 'estimate', jobs.estimate_answer(saved));
end
$$;

-- With no caller (the approve page, B333, after the API checked the link token). decision:
-- approved | declined. Approve sets the job's quoted price to the total in the same
-- transaction. Writes EstimateDecided {estimateId, decision}. Answers decided {estimate_id,
-- decision, decided_at} (the same decision again answers the same, no second event) |
-- already_decided (also: another version of the job is approved) | not_sent | replaced | expired | job_closed | not_found.
create function jobs.decide_estimate(business uuid, estimate_id uuid, decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates;
  job_row jobs.jobs;
  saved jobs.estimates;
begin
  if auth.uid() is not null then
    raise exception 'only the approve page decides an estimate' using errcode = 'insufficient_privilege';
  end if;
  if decide_estimate.decision is null or decide_estimate.decision not in ('approved', 'declined') then
    raise exception 'a decision is approved or declined' using errcode = 'invalid_parameter_value';
  end if;
  select e.* into current from jobs.estimates e
   where e.id = decide_estimate.estimate_id and e.business_id = decide_estimate.business
     and e.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select j.* into job_row from jobs.jobs j
   where j.business_id = current.business_id and j.id = current.job_id for update;
  select e.* into current from jobs.estimates e where e.id = current.id for update;
  if current.status in ('approved', 'declined') then
    if current.status = decide_estimate.decision then
      return jsonb_build_object('outcome', 'decided', 'estimate_id', current.id,
                                'decision', current.status, 'decided_at', current.decided_at);
    end if;
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  -- Another version approved: its total is the job's price already.
  if jobs.estimate_approved(current.business_id, current.job_id) then
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  if job_row.deleted_at is not null or job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'not_sent');
  end if;
  if current.status = 'replaced' then
    return jsonb_build_object('outcome', 'replaced');
  end if;
  if now() >= current.valid_until then
    return jsonb_build_object('outcome', 'expired');
  end if;
  update jobs.estimates e set status = decide_estimate.decision, decided_at = now()
   where e.id = current.id
  returning * into saved;
  if saved.status = 'approved' then
    update jobs.jobs j set quoted_price_cents = saved.total_cents::integer
     where j.business_id = saved.business_id and j.id = saved.job_id;
  end if;
  -- No caller, so not platform.add_event (it needs a member).
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (saved.business_id, 'EstimateDecided',
          jsonb_build_object('estimateId', saved.id, 'decision', saved.status), saved.decided_at);
  return jsonb_build_object('outcome', 'decided', 'estimate_id', saved.id,
                            'decision', saved.status, 'decided_at', saved.decided_at);
end
$$;

revoke execute on function jobs.create_estimate(uuid, uuid, jsonb), jobs.job_estimate(uuid, uuid),
  jobs.estimate(uuid, uuid), jobs.edit_estimate(uuid, uuid, jsonb), jobs.send_estimate(uuid, uuid),
  jobs.revise_estimate(uuid, uuid), jobs.decide_estimate(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function jobs.create_estimate(uuid, uuid, jsonb), jobs.job_estimate(uuid, uuid),
  jobs.estimate(uuid, uuid), jobs.edit_estimate(uuid, uuid, jsonb), jobs.send_estimate(uuid, uuid),
  jobs.revise_estimate(uuid, uuid), jobs.decide_estimate(uuid, uuid, text)
  to jovi_api;

-- Customer erase ---------------------------------------------------------------------------------

-- Same function as 20261215114000_offer_area.sql, plus: the note of the estimates on the erased
-- customer's jobs is cleared and their line text becomes 'erased' (free text that may name the
-- customer), inside the jobs.erasing window (the frozen triggers let only this function's owner
-- do it). Quantities and amounts stay: business records.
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

revoke execute on function jobs.erase_customer_details(uuid, uuid)
  from public, anon, authenticated, service_role;
