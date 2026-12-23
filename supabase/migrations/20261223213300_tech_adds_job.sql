-- A tech adds a job for a business they work for and holds it at once, may undo it for 20 seconds,
-- and then the owners get a notice (B435).
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job

-- The technician role in every business there is; create_business below for new ones.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'job.add_own'
  from identity.roles r
 where r.key = 'technician' and r.deleted_at is null
on conflict do nothing;

-- As 20261222180100, plus job.add_own for the technician.
create or replace function identity.create_business(
  new_id uuid, new_name text, new_time_zone text, new_tech_percent smallint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved identity.businesses;
  person identity.users;
  verified_phone text;
  owner_role uuid;
  tech_role uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  -- Two taps with the same id wait here, so the second one answers existing, not a key error.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from identity.businesses b where b.id = new_id;
  if found then
    if saved.deleted_at is null and exists (
         select 1 from identity.memberships m
           join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
          where m.business_id = new_id and m.user_id = caller and r.key = 'owner'
            and m.deleted_at is null and r.deleted_at is null) then
      return jsonb_build_object('outcome', 'existing', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- At most 5 live businesses owned per person (see 20261214141000 for why the lock and read committed).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('create_business:caller:' || caller::text, 0));
  if (select count(*) from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
        join identity.businesses b on b.id = m.business_id
       where m.user_id = caller and r.key = 'owner'
         and m.deleted_at is null and r.deleted_at is null and b.deleted_at is null) >= 5 then
    return jsonb_build_object('outcome', 'business_limit_reached');
  end if;

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  -- B356: held until commit, so a delete of this person either comes first (we see deleted_at)
  -- or waits and then closes the business made here.
  select * into person from identity.users u where u.id = caller for share;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    -- B363: a create or delete that made the row first is waited for here, then read again.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
    select * into person from identity.users u where u.id = caller for share;
  end if;
  if person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;

  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (new_id, btrim(new_name), new_time_zone, new_tech_percent)
    returning * into saved;
  insert into identity.roles (business_id, key, name) values (new_id, 'owner', 'Owner')
    returning id into owner_role;
  insert into identity.roles (business_id, key, name) values (new_id, 'technician', 'Technician')
    returning id into tech_role;
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs, sees
  -- their own balance and adds a job for themself (B435).
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k
      from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own',
                        'job.add_own']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

-- Steps both kinds of new job share (jobs.create_job and jobs.add_own_job).

-- Someone who makes jobs: for others (job.create) or for themself (job.add_own). Checked live.
create function jobs.can_make_jobs(business uuid) returns boolean
language sql stable set search_path = '' as $$
  select platform.can(can_make_jobs.business, 'job.create')
      or platform.can(can_make_jobs.business, 'job.add_own')
$$;

-- Two sends with the same id wait here, so the second one answers existing.
create function jobs.lock_job_id(job uuid) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lock_job_id.job::text, 0))
$$;

-- Two new jobs for one phone at once: the second waits and then sees the first.
create function jobs.lock_customer_phone(business uuid, phone text) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(lock_customer_phone.business::text || lock_customer_phone.phone, 0))
$$;

-- Why a new job can't be saved, or null. 5 minutes of grace for a slow phone clock or network
-- (SCHEDULED_AT_GRACE_MINUTES).
create function jobs.new_job_problem(business uuid, job_type uuid, scheduled timestamptz) returns text
language sql stable set search_path = '' as $$
  select case
    when new_job_problem.scheduled < now() - interval '5 minutes' then 'scheduled_in_past'
    when not exists (select 1 from jobs.job_types t
                      where t.id = new_job_problem.job_type and t.business_id = new_job_problem.business
                        and t.deleted_at is null) then 'unknown_job_type' end
$$;

-- As 20261219190000, with the shared steps above.
create or replace function jobs.create_job(
  new_id uuid, business uuid, customer_phone text, customer_name text, job_address text,
  job_type uuid, scheduled timestamptz, is_urgent boolean, quoted_cents integer, lead text,
  job_notes text, fields jsonb, allow_open_job boolean, duration_minutes integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
  open_ids jsonb;
  problem text;
  sees_customers boolean;
begin
  if not platform.can(create_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can create one'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers := platform.can(create_job.business, 'customer.view');
  perform jobs.lock_job_id(new_id);

  select * into saved from jobs.jobs j where j.id = new_id;
  if found then
    if saved.business_id <> create_job.business or saved.created_by is distinct from auth.uid()
       or saved.deleted_at is not null then
      return jsonb_build_object('outcome', 'id_taken');
    end if;
    customer := case when sees_customers then customers.answer_by_id(saved.customer_id) end;
    return jsonb_build_object('outcome', 'existing', 'job', jobs.job_answer(saved), 'customer', customer);
  end if;

  -- After the replay check, so a retry of a saved job still answers existing.
  problem := jobs.new_job_problem(create_job.business, create_job.job_type, create_job.scheduled);
  if problem is not null then
    return jsonb_build_object('outcome', problem);
  end if;

  if not allow_open_job then
    perform jobs.lock_customer_phone(create_job.business, create_job.customer_phone);
    select jsonb_agg(j.id order by j.created_at) into open_ids from jobs.jobs j
     where j.customer_id = customers.id_for_phone(create_job.business, create_job.customer_phone)
       and j.business_id = create_job.business and j.deleted_at is null
       and j.status not in ('done', 'canceled');
    if open_ids is not null then
      return jsonb_build_object('outcome', 'open_job_exists', 'open_job_ids',
        case when platform.can(create_job.business, 'job.view_all') then open_ids else '[]'::jsonb end);
    end if;
  end if;

  customer := customers.save_for_job(create_job.business, create_job.customer_phone,
                                     create_job.customer_name, create_job.job_address);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, scheduled_at, urgent,
                         quoted_price_cents, lead_source, notes, custom_fields, created_by,
                         duration_minutes)
    values (new_id, create_job.business, (customer ->> 'id')::uuid, create_job.job_type,
            btrim(job_address), scheduled, is_urgent, quoted_cents, lead,
            nullif(btrim(job_notes), ''), fields, auth.uid(), create_job.duration_minutes)
    returning * into saved;
  return jsonb_build_object('outcome', 'created', 'job', jobs.job_answer(saved),
    'customer', case when sees_customers then customer end);
end
$$;

-- Writes a job's place. Granted to no one: jobs.save_place and jobs.add_own_job check first.
create function jobs.put_place(business uuid, job uuid, place jsonb) returns void
language sql set search_path = '' as $$
  insert into jobs.job_places as p (job_id, business_id, city, postal_code, lat, lng)
  values (put_place.job, put_place.business,
          nullif(btrim(put_place.place ->> 'city'), ''),
          nullif(btrim(put_place.place ->> 'postal_code'), ''),
          (put_place.place ->> 'lat')::double precision,
          (put_place.place ->> 'lng')::double precision)
  on conflict (business_id, job_id) do update
     set city = excluded.city, postal_code = excluded.postal_code, lat = excluded.lat,
         lng = excluded.lng, saved_at = now();
$$;

-- As 20261215114000, with the write in jobs.put_place.
create or replace function jobs.save_place(business uuid, job uuid, place jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(save_place.business, 'job.create') then
    raise exception 'only someone who creates jobs can save their place'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from jobs.jobs j
                  where j.id = save_place.job and j.business_id = save_place.business
                    and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if save_place.place is null or jsonb_typeof(save_place.place) = 'null' then
    delete from jobs.job_places p
     where p.job_id = save_place.job and p.business_id = save_place.business;
    return jsonb_build_object('outcome', 'saved');
  end if;
  perform jobs.put_place(save_place.business, save_place.job, save_place.place);
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- The five checks before a save take either action.
-- As 20261215053100, for job.add_own too.
create or replace function jobs.check_job_create(business uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not jobs.can_make_jobs(check_job_create.business) then
    raise exception 'only someone who creates jobs can look up addresses'
      using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- As 20261219150000, for job.add_own too.
create or replace function jobs.job_id_state(business uuid, job uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  owner_business uuid;
  gone boolean;
begin
  if not jobs.can_make_jobs(job_id_state.business) then
    raise exception 'only someone who creates jobs can check a job id'
      using errcode = 'insufficient_privilege';
  end if;
  select j.business_id, j.deleted_at is not null into owner_business, gone
    from jobs.jobs j where j.id = job_id_state.job;
  if not found then return 'free'; end if;
  if owner_business = job_id_state.business and not gone then return 'here'; end if;
  return 'taken';
end
$$;

-- As 20261219150000, for job.add_own too.
create or replace function jobs.remember_pick(business uuid, place_id text, place jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not jobs.can_make_jobs(remember_pick.business) then
    raise exception 'only someone who creates jobs can remember a pick'
      using errcode = 'insufficient_privilege';
  end if;
  insert into jobs.picked_places as p (business_id, user_id, place_id, city, postal_code, lat, lng)
  values (remember_pick.business, auth.uid(), remember_pick.place_id,
          nullif(btrim(remember_pick.place ->> 'city'), ''),
          nullif(btrim(remember_pick.place ->> 'postal_code'), ''),
          (remember_pick.place ->> 'lat')::double precision,
          (remember_pick.place ->> 'lng')::double precision)
  -- By name: the place_id argument would make the column list ambiguous.
  on conflict on constraint picked_places_one_per_caller do update
     set city = excluded.city, postal_code = excluded.postal_code, lat = excluded.lat,
         lng = excluded.lng, resolved_at = now();
end
$$;

-- As 20261219150000, for job.add_own too.
create or replace function jobs.picked_place(business uuid, place_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not jobs.can_make_jobs(picked_place.business) then
    raise exception 'only someone who creates jobs can read a pick'
      using errcode = 'insufficient_privilege';
  end if;
  return (select jsonb_build_object('city', p.city, 'postal_code', p.postal_code,
                                    'lat', p.lat, 'lng', p.lng)
            from jobs.picked_places p
           where p.business_id = picked_place.business and p.user_id = auth.uid()
             and p.place_id = picked_place.place_id
             and p.resolved_at > now() - interval '24 hours');
end
$$;

-- As 20261213223000, for job.add_own too.
create or replace function jobs.job_type_for_job(business uuid, job_type uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  type_fields jsonb;
begin
  if not jobs.can_make_jobs(job_type_for_job.business) then
    raise exception 'only someone who creates jobs can read a job type for one'
      using errcode = 'insufficient_privilege';
  end if;
  select t.fields into type_fields from jobs.job_types t
   where t.id = job_type_for_job.job_type and t.business_id = job_type_for_job.business
     and t.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'fields', type_fields);
end
$$;

-- The customer

-- Door of customers for an added job: joins the business's customer with this phone, or makes one.
-- Saved values stay; only empty ones are filled. Answers {id, made, filled}, for the undo only: never
-- pass it on to the tech. Granted to no one.
create function customers.fill_for_job(business uuid, customer_phone text, customer_name text,
                                       address text, customer_email text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  typed customers.customers;
  saved customers.customers;
  made boolean;
begin
  typed.name := nullif(btrim(fill_for_job.customer_name), '');
  typed.last_address := nullif(btrim(fill_for_job.address), '');
  typed.email := fill_for_job.customer_email;
  loop
    insert into customers.customers (business_id, phone)
    values (fill_for_job.business, fill_for_job.customer_phone)
    on conflict (business_id, phone) where deleted_at is null do nothing;
    made := found;
    select * into saved from customers.customers c
     where c.business_id = fill_for_job.business and c.phone = fill_for_job.customer_phone
       and c.deleted_at is null
       for update;
    -- Not found: an undo or an erase removed them since the insert. Try again.
    exit when found;
  end loop;
  update customers.customers c
     set name = coalesce(c.name, typed.name),
         last_address = coalesce(c.last_address, typed.last_address),
         email = coalesce(c.email, typed.email),
         job_count = c.job_count + 1
   where c.id = saved.id;
  return jsonb_build_object('id', saved.id, 'made', made, 'filled', to_jsonb(array_remove(array[
    case when saved.name is null and typed.name is not null then 'name' end,
    case when saved.last_address is null and typed.last_address is not null then 'last_address' end,
    case when saved.email is null and typed.email is not null then 'email' end], null)));
end
$$;

-- Door of customers for the undo: one job less, and each value in `filled` goes unless it changed
-- since; the one in `refill` takes its place, or it is empty. Answers the fields that went.
-- remove_empty: a customer with nothing left goes, phone too. The caller holds the customer
-- (customers.lock_customer). Granted to no one.
create function customers.unfill_for_job(business uuid, customer uuid, filled jsonb, refill jsonb,
                                         remove_empty boolean) returns text[]
language plpgsql set search_path = '' as $$
declare
  c customers.customers;
  went text[];
begin
  select * into c from customers.customers x
   where x.business_id = unfill_for_job.business and x.id = unfill_for_job.customer
     and x.deleted_at is null;
  if not found then
    return '{}';
  end if;
  went := array_remove(array[
    case when c.name = unfill_for_job.filled ->> 'name' then 'name' end,
    case when c.last_address = unfill_for_job.filled ->> 'last_address' then 'last_address' end,
    case when c.email = unfill_for_job.filled ->> 'email' then 'email' end], null);
  if 'name' = any (went) then c.name := unfill_for_job.refill ->> 'name'; end if;
  if 'last_address' = any (went) then
    c.last_address := unfill_for_job.refill ->> 'last_address';
  end if;
  if 'email' = any (went) then c.email := unfill_for_job.refill ->> 'email'; end if;
  if unfill_for_job.remove_empty and num_nonnulls(c.name, c.last_address, c.email) = 0 then
    c.phone := null;
    c.deleted_at := now();
  end if;
  update customers.customers x
     set phone = c.phone, name = c.name, last_address = c.last_address, email = c.email,
         job_count = greatest(x.job_count - 1, 0), deleted_at = c.deleted_at
   where x.id = c.id;
  return went;
end
$$;

-- The owner's notice

-- As 20261220204100, plus job_added.
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'job_added', 'evening_summary', 'new_device_login',
    'export_ready')
$$;

-- Door of messaging: plans the owner's notice for the second the undo ends (UNDO_ADD_TAKEN_SECONDS).
-- Inserts into platform.queue directly, as messaging.plan_stuck_alert. Granted to no one.
create function messaging.plan_job_added(business uuid, job uuid, added_at timestamptz) returns void
language sql set search_path = '' as $$
  insert into platform.queue (business_id, kind, payload, run_at)
  values (plan_job_added.business, 'messaging.job_added',
          jsonb_build_object('jobId', plan_job_added.job), plan_job_added.added_at + interval '20 seconds')
$$;

-- Door of jobs for the notice: who added this job, or null when it is gone. Share locks the job, so
-- an undo and the notice never both happen: the second one waits and sees the first.
create function jobs.lock_added_job(business uuid, job uuid) returns uuid
language plpgsql set search_path = '' as $$
begin
  perform 1 from jobs.jobs j
   where j.business_id = lock_added_job.business and j.id = lock_added_job.job and j.deleted_at is null
     for share;
  if not found then
    return null;
  end if;
  return (select a.added_by from jobs.tech_adds a
           where a.business_id = lock_added_job.business and a.job_id = lock_added_job.job);
end
$$;

-- Run by the queue worker with no caller: tells each person who sees every job, but the one who
-- added it. Once per person (notifications_one_added), so it is safe to repeat. Answers
-- {outcome: ok, notifications: n} with n new rows, or {outcome: skipped, reason: gone}.
create function messaging.tell_job_added(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  adder uuid;
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if auth.uid() is not null then
    raise exception 'only the queue tells of an added job' using errcode = 'insufficient_privilege';
  end if;
  adder := jobs.lock_added_job(tell_job_added.business, tell_job_added.job);
  if adder is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'gone');
  end if;
  foreach holder in array array_remove(
      identity.permission_holder_ids(tell_job_added.business, 'job.view_all'), adder) loop
    saved := messaging.record(tell_job_added.business, holder, 'job_added', tell_job_added.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object(
    'outcome', 'ok',
    'notifications', messaging.queue_pushes(jsonb_build_object('notifications', made)));
end
$$;

-- Door of messaging for the undo: true when someone was told of this added job.
create function messaging.job_added_told(job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from messaging.notifications n
                  where n.job_id = job_added_told.job and n.category = 'job_added')
$$;

-- Door of documents for the undo: true when the job has an invoice, a draft too.
create function documents.has_invoice(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from documents.invoices i
                  where i.business_id = has_invoice.business and i.job_id = has_invoice.job)
$$;

-- Door of files for the undo: soft deletes the job's files; the nightly cleanup (B174) removes the
-- bytes. Granted to no one.
create function files.remove_job_files(business uuid, job uuid) returns void
language sql set search_path = '' as $$
  update files.attachments a set deleted_at = now()
   where a.business_id = remove_job_files.business and a.job_id = remove_job_files.job
     and a.deleted_at is null
$$;

-- What a job_added row shows, only to who sees every job now; else null. Never the customer.
create function jobs.added_notice_seen_by_caller(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('tech_name', identity.member_name(a.business_id, a.added_by),
                            'starts_at', jobs.job_start(j.scheduled_at, j.created_at),
                            'customer_has_open_job', a.customer_had_open_job)
    from jobs.tech_adds a
    join jobs.jobs j on j.business_id = a.business_id and j.id = a.job_id
   where a.business_id = added_notice_seen_by_caller.business
     and a.job_id = added_notice_seen_by_caller.job
     and j.deleted_at is null
     and platform.can(a.business_id, 'job.view_all')
$$;

-- As 20261220204100, plus added_job on job_added rows.
create or replace function messaging.notifications_page(business uuid, before_at timestamptz,
                                                        before_id uuid, max_rows integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p)
                     || jsonb_build_object(
                          'business_name', identity.business_name(p.business_id),
                          'job_title', case when p.job_id is not null
                                            then jobs.title_seen_by_caller(p.business_id, p.job_id) end,
                          'job_number', c.seen -> 'number',
                          'amount_cents', c.seen -> 'amount_cents')
                     -- Only on rows about an export, so every other row answers as before.
                     || case when p.export_id is not null
                             then jsonb_build_object('export_id', p.export_id) else '{}' end
                     || case when p.category = 'job_added'
                             then jsonb_build_object('added_job',
                                    jobs.added_notice_seen_by_caller(p.business_id, p.job_id))
                             else '{}' end
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p
      cross join lateral (
        select case when p.category = 'job_closed' and p.job_id is not null
                    then jobs.closed_notice_seen_by_caller(p.business_id, p.job_id) end as seen) c),
    '[]'));
end
$$;

-- Add and undo

-- The caller adds a job and holds it: only ever for themself, so there is no tech argument. The same
-- id again answers the saved job while they hold it or closed it; else id_taken, so a late retry
-- never makes it again and never says who has it now. open_job_exists names only open jobs the
-- caller holds: one held by someone else would tell that the business knows this phone.
create function jobs.add_own_job(
  new_id uuid, business uuid, customer_phone text, customer_name text, customer_email text,
  job_address text, job_type uuid, scheduled timestamptz, quoted_cents integer, job_notes text,
  fields jsonb, allow_open_job boolean, place jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved jobs.jobs;
  problem text;
  known uuid;
  had_open_job boolean;
  open_ids jsonb;
  customer jsonb;
begin
  if not platform.can(add_own_job.business, 'job.add_own') then
    raise exception 'only someone who adds jobs for themself can add one'
      using errcode = 'insufficient_privilege';
  end if;
  perform jobs.lock_job_id(new_id);

  select * into saved from jobs.jobs j where j.id = new_id;
  if found then
    if saved.business_id = add_own_job.business and saved.deleted_at is null and saved.tech_id = me
       and exists (select 1 from jobs.tech_adds a
                    where a.business_id = saved.business_id and a.job_id = saved.id
                      and a.added_by = me) then
      return jsonb_build_object('outcome', 'existing', 'job', jobs.job_answer(saved));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- After the replay check, so a retry of a saved job still answers existing.
  problem := jobs.new_job_problem(add_own_job.business, add_own_job.job_type, add_own_job.scheduled);
  if problem is not null then
    return jsonb_build_object('outcome', problem);
  end if;

  perform jobs.lock_customer_phone(add_own_job.business, add_own_job.customer_phone);
  known := customers.id_for_phone(add_own_job.business, add_own_job.customer_phone);
  if not allow_open_job then
    select jsonb_agg(j.id order by j.created_at, j.id) into open_ids from jobs.jobs j
     where j.customer_id = known and j.business_id = add_own_job.business and j.deleted_at is null
       and j.tech_id = me and j.status in ('accepted', 'on_the_way', 'arrived');
    if open_ids is not null then
      return jsonb_build_object('outcome', 'open_job_exists', 'open_job_ids', open_ids);
    end if;
  end if;
  had_open_job := jobs.customer_has_open_job(add_own_job.business, known);

  -- An assign to this tech at the same moment waits, then sees this job. An overlap is allowed (#243).
  perform dispatch.lock_tech_time(add_own_job.business, me);
  customer := customers.fill_for_job(add_own_job.business, add_own_job.customer_phone,
                                     add_own_job.customer_name, add_own_job.job_address,
                                     add_own_job.customer_email);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, scheduled_at,
                         quoted_price_cents, notes, custom_fields, created_by, status, tech_id,
                         accepted_at)
  values (new_id, add_own_job.business, (customer ->> 'id')::uuid, add_own_job.job_type,
          btrim(job_address), scheduled, quoted_cents, nullif(btrim(job_notes), ''), fields, me,
          'accepted', me, now())
  returning * into saved;
  if jsonb_typeof(add_own_job.place) = 'object' then
    perform jobs.put_place(saved.business_id, saved.id, add_own_job.place);
  end if;
  insert into jobs.tech_adds (business_id, job_id, added_by, customer_name, customer_address,
                              customer_email, customer_made, filled, customer_had_open_job)
  values (saved.business_id, saved.id, me, nullif(btrim(add_own_job.customer_name), ''),
          nullif(btrim(add_own_job.job_address), ''), add_own_job.customer_email, (customer ->> 'made')::boolean,
          array(select jsonb_array_elements_text(customer -> 'filled')), had_open_job);
  perform messaging.plan_job_added(saved.business_id, saved.id, saved.created_at);
  return jsonb_build_object('outcome', 'created', 'job', jobs.job_answer(saved));
end
$$;

-- Takes an added job away: soft deleted with its details wiped, and the customer as before the add.
-- The caller has locked the job and checked who and when. Granted to no one (B439 uses it too).
create function jobs.remove_added_job(business uuid, job uuid) returns void
language plpgsql set search_path = '' as $$
declare
  was jobs.jobs;
  added jobs.tech_adds;
  owner_used boolean;
  filled jsonb;
  refill jsonb;
  refill_from jsonb;
  went text[];
begin
  select * into was from jobs.jobs j
   where j.business_id = remove_added_job.business and j.id = remove_added_job.job;
  -- Before every read below: a new job or another undo for this customer is seen whole or waits.
  perform customers.lock_customer(was.business_id, was.customer_id);
  select * into added from jobs.tech_adds a
   where a.business_id = remove_added_job.business and a.job_id = remove_added_job.job;

  update jobs.jobs j
     set deleted_at = now(), address = 'erased', notes = null, custom_fields = '{}'
   where j.id = was.id;
  delete from jobs.job_places p where p.business_id = was.business_id and p.job_id = was.id;
  perform files.remove_job_files(was.business_id, was.id);
  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null, undone_at = now()
   where a.id = added.id;

  -- The owner made a job for them since: the same name typed again is the owner's now. By number, the
  -- order they were saved in: created_at is when a call began, before it waited.
  owner_used := exists (
    select 1 from jobs.jobs j
     where j.business_id = was.business_id and j.customer_id = was.customer_id
       and j.deleted_at is null and j.number > was.number
       and not exists (select 1 from jobs.tech_adds a
                        where a.business_id = j.business_id and a.job_id = j.id));
  select coalesce(jsonb_object_agg(v.key, v.value), '{}') into filled
    from (values ('name', added.customer_name), ('last_address', added.customer_address),
                 ('email', added.customer_email)) v(key, value)
   where v.key = any (added.filled) and not owner_used;
  -- As if this add never was: the oldest other add that typed a field would have filled it. Left
  -- empty, the next answer would tell a new customer from a known one.
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'),
         coalesce(jsonb_object_agg(o.key, o.id), '{}')
    into refill, refill_from
    from (select distinct on (v.key) v.key, v.value, a.id
            from jobs.jobs j
            join jobs.tech_adds a on a.business_id = j.business_id and a.job_id = j.id
           cross join lateral (values ('name', a.customer_name), ('last_address', a.customer_address),
                                      ('email', a.customer_email)) v(key, value)
           where j.business_id = was.business_id and j.customer_id = was.customer_id
             and j.deleted_at is null and v.value is not null
           order by v.key, j.number) o;
  went := customers.unfill_for_job(
    was.business_id, was.customer_id, filled, refill,
    -- Only a customer an add made, with no job left.
    remove_empty => exists (
        select 1 from jobs.tech_adds a
          join jobs.jobs j on j.business_id = a.business_id and j.id = a.job_id
         where j.business_id = was.business_id and j.customer_id = was.customer_id and a.customer_made)
      and not exists (
        select 1 from jobs.jobs j
         where j.business_id = was.business_id and j.customer_id = was.customer_id
           and j.deleted_at is null));
  -- Its own undo takes them away again.
  update jobs.tech_adds a set filled = a.filled || o.keys
    from (select f.value::uuid as id, array_agg(f.key) as keys
            from jsonb_each_text(refill_from) f where f.key = any (went) group by f.value) o
   where a.id = o.id;
end
$$;

-- The caller takes back a job they just added, until 20 seconds after the save
-- (UNDO_ADD_TAKEN_SECONDS; the app shows Undo for 10). A repeat answers undone again.
create function jobs.undo_own_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  added jobs.tech_adds;
begin
  if not platform.can(undo_own_job.business, 'job.add_own') then
    raise exception 'only someone who adds jobs for themself can undo one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.business_id = undo_own_job.business and j.id = undo_own_job.job
     for update;
  select * into added from jobs.tech_adds a
   where a.business_id = undo_own_job.business and a.job_id = undo_own_job.job
     and a.added_by = auth.uid();
  if added.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if added.undone_at is not null then
    return jsonb_build_object('outcome', 'undone');
  end if;
  if saved.status <> 'accepted' or saved.tech_id is distinct from auth.uid()
     -- Given back and taken again: the owner knows of it.
     or saved.accepted_at is distinct from saved.created_at
     or now() >= saved.created_at + interval '20 seconds'
     -- An estimate or invoice may be with the customer already.
     or exists (select 1 from jobs.estimates e
                 where e.business_id = saved.business_id and e.job_id = saved.id)
     or documents.has_invoice(saved.business_id, saved.id)
     -- now() is when this call began: the notice may have gone out while it waited for the job.
     or messaging.job_added_told(saved.id) then
    return jsonb_build_object('outcome', 'too_late');
  end if;
  perform jobs.remove_added_job(saved.business_id, saved.id);
  return jsonb_build_object('outcome', 'undone');
end
$$;

revoke execute on function
  jobs.can_make_jobs(uuid), jobs.lock_job_id(uuid), jobs.lock_customer_phone(uuid, text),
  jobs.new_job_problem(uuid, uuid, timestamptz), jobs.put_place(uuid, uuid, jsonb),
  customers.fill_for_job(uuid, text, text, text, text),
  customers.unfill_for_job(uuid, uuid, jsonb, jsonb, boolean),
  messaging.plan_job_added(uuid, uuid, timestamptz), jobs.lock_added_job(uuid, uuid),
  messaging.tell_job_added(uuid, uuid), messaging.job_added_told(uuid),
  documents.has_invoice(uuid, uuid), files.remove_job_files(uuid, uuid),
  jobs.added_notice_seen_by_caller(uuid, uuid), jobs.remove_added_job(uuid, uuid),
  jobs.add_own_job(uuid, uuid, text, text, text, text, uuid, timestamptz, integer, text, jsonb,
                   boolean, jsonb),
  jobs.undo_own_job(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  jobs.add_own_job(uuid, uuid, text, text, text, text, uuid, timestamptz, integer, text, jsonb,
                   boolean, jsonb),
  jobs.undo_own_job(uuid, uuid), messaging.tell_job_added(uuid, uuid) to jovi_api;
