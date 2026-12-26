-- B718: tax on top of a job's price (Edan on #887). A job's price and amount stay before tax; the tax is a percent
-- on top, and the tech's move has it when the tech took the money.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- Who keeps the tax: false, the business keeps it all; true, the tech's percent counts on amount + tax.
alter table identity.businesses add column tech_shares_tax boolean not null default false;

-- tax_basis_points: null, nobody set a rate. tax_cents and tech_shares_tax are set at close; jobs closed before
-- have null, which counts as no tax. 20261227090100 validates the checks.
alter table jobs.jobs
  add column tax_basis_points integer,
  add column tax_cents bigint,
  add column tech_shares_tax boolean,
  add constraint jobs_tax_basis_points_check check (tax_basis_points between 0 and 10000) not valid,
  add constraint jobs_tax_cents_check check (
    (tax_cents is null) = (amount_cents is null or tax_basis_points is null)
    and (tax_cents is null or tax_cents = (amount_cents * tax_basis_points + 5000) / 10000)) not valid,
  add constraint jobs_tech_shares_tax_check check (tech_shares_tax is null or amount_cents is not null) not valid;

insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'tech_shares_tax', false),
  ('jobs.jobs', 'tax_basis_points', false),
  ('jobs.jobs', 'tax_cents', false),
  ('jobs.jobs', 'tech_shares_tax', false);

-- As 20261224120000, plus tech_shares_tax.
create or replace function identity.business_details_json(saved identity.businesses) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone,
    'address', case when saved.address_street is null then null else jsonb_build_object(
      'street', saved.address_street, 'unit', saved.address_unit, 'city', saved.address_city,
      'region', saved.address_region, 'postal_code', saved.address_postal_code,
      'country', saved.address_country) end,
    'google_place', case when saved.google_place_id is null then null else jsonb_build_object(
      'place_id', saved.google_place_id, 'name', saved.google_place_name,
      'address', saved.google_place_address) end,
    'settle_up_weekday', saved.settle_up_weekday,
    'trade', saved.trade, 'works_alone', saved.works_alone,
    'tax_basis_points', saved.tax_basis_points,
    'tech_shares_tax', saved.tech_shares_tax)
$$;

-- Dropped and made again in this one transaction. The new value has a default, so the API version still running
-- can go on calling it with 13 values.
drop function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean);

-- As 20261224120000, plus new_tech_shares_tax (null keeps it).
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean, new_google_place jsonb, clear_google_place boolean,
  new_settle_up_weekday smallint, new_works_alone boolean default null,
  new_tax_basis_points integer default null, clear_tax_basis_points boolean default false,
  new_tech_shares_tax boolean default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.businesses;
  wanted identity.businesses;
begin
  select * into saved from identity.businesses b
   where b.id = update_business.business and b.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(saved.id, 'business.manage') then
    raise exception 'only someone who manages the business can change its details'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks these too; here a direct caller gets an outcome, not a raw check error.
  if new_name is not null and length(btrim(new_name)) not between 1 and 80 then
    return jsonb_build_object('outcome', 'invalid_name');
  end if;
  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if new_time_zone is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;
  if new_tax_basis_points not between 0 and 10000 then
    return jsonb_build_object('outcome', 'invalid_tax_rate');
  end if;

  wanted := saved;
  wanted.name := coalesce(btrim(new_name), saved.name);
  wanted.phone := case when clear_phone then null else coalesce(new_phone, saved.phone) end;
  wanted.time_zone := coalesce(new_time_zone, saved.time_zone);
  wanted.settle_up_weekday := coalesce(new_settle_up_weekday, saved.settle_up_weekday);
  wanted.works_alone := coalesce(new_works_alone, saved.works_alone);
  wanted.tax_basis_points := case when clear_tax_basis_points then null
    else coalesce(new_tax_basis_points, saved.tax_basis_points) end;
  wanted.tech_shares_tax := coalesce(new_tech_shares_tax, saved.tech_shares_tax);
  if clear_address then
    wanted.address_street := null;
    wanted.address_unit := null;
    wanted.address_city := null;
    wanted.address_region := null;
    wanted.address_postal_code := null;
    wanted.address_country := null;
  elsif new_address is not null then
    wanted.address_street := nullif(btrim(new_address ->> 'street'), '');
    wanted.address_unit := nullif(btrim(new_address ->> 'unit'), '');
    wanted.address_city := nullif(btrim(new_address ->> 'city'), '');
    wanted.address_region := nullif(btrim(new_address ->> 'region'), '');
    wanted.address_postal_code := nullif(btrim(new_address ->> 'postal_code'), '');
    wanted.address_country := new_address ->> 'country';
    if num_nulls(wanted.address_street, wanted.address_city, wanted.address_region,
                 wanted.address_postal_code, wanted.address_country) > 0
       or length(wanted.address_street) > 200 or coalesce(length(wanted.address_unit), 0) > 50
       or length(wanted.address_city) > 100 or length(wanted.address_region) > 100
       or length(wanted.address_postal_code) > 20 or wanted.address_country !~ '^[A-Z]{2}$' then
      return jsonb_build_object('outcome', 'invalid_address');
    end if;
  end if;
  if clear_google_place then
    wanted.google_place_id := null;
    wanted.google_place_name := null;
    wanted.google_place_address := null;
  elsif new_google_place is not null then
    wanted.google_place_id := new_google_place ->> 'place_id';
    wanted.google_place_name := nullif(btrim(new_google_place ->> 'name'), '');
    wanted.google_place_address := nullif(btrim(new_google_place ->> 'address'), '');
    if wanted.google_place_id is null or wanted.google_place_id !~ '^[A-Za-z0-9_-]{1,255}$'
       or wanted.google_place_name is null or length(wanted.google_place_name) > 200
       or coalesce(length(wanted.google_place_address), 0) > 300 then
      return jsonb_build_object('outcome', 'invalid_google_place');
    end if;
  end if;

  if (wanted.name, wanted.phone, wanted.time_zone, wanted.address_street, wanted.address_unit,
      wanted.address_city, wanted.address_region, wanted.address_postal_code,
      wanted.address_country, wanted.google_place_id, wanted.google_place_name,
      wanted.google_place_address, wanted.settle_up_weekday, wanted.works_alone,
      wanted.tax_basis_points, wanted.tech_shares_tax)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country, saved.google_place_id, saved.google_place_name,
      saved.google_place_address, saved.settle_up_weekday, saved.works_alone,
      saved.tax_basis_points, saved.tech_shares_tax) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country,
           google_place_id = wanted.google_place_id,
           google_place_name = wanted.google_place_name,
           google_place_address = wanted.google_place_address,
           settle_up_weekday = wanted.settle_up_weekday,
           works_alone = wanted.works_alone,
           tax_basis_points = wanted.tax_basis_points,
           tech_shares_tax = wanted.tech_shares_tax
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean, boolean) from public;
grant execute on function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean, boolean) to jovi_api;

-- Door of identity: the business's saved rate, or null. Granted to no one; identity.business_tax_rate is the
-- caller's door.
create function identity.saved_tax_rate(business uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select b.tax_basis_points from identity.businesses b where b.id = saved_tax_rate.business
$$;
revoke execute on function identity.saved_tax_rate(uuid) from public;

-- As 20261226220100, plus tech_shares_tax.
create or replace function identity.split_percents(business uuid, tech uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'tech_percent', coalesce(m.tech_percent, o.tech_percent),
           'business_percent', b.default_tech_percent,
           'tech_shares_tax', b.tech_shares_tax,
           'tech_owns', coalesce(r.key = 'owner', false))
    from identity.businesses b
    left join identity.memberships m
      on m.business_id = b.id and m.user_id = split_percents.tech and m.deleted_at is null
    left join identity.roles r on r.id = m.role_id
    left join identity.outside_techs o
      on o.business_id = b.id and o.user_id = split_percents.tech
   where b.id = split_percents.business
$$;

-- As 20261226170000, plus tax_basis_points.
create or replace function jobs.job_answer_as(saved jobs.jobs, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(job_answer_as.person);
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'number', saved.number,
    'customer_id', jobs.customer_id_seen_as(saved, person), 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', case when seen.customer then saved.address else '' end,
    'scheduled_at', saved.scheduled_at,
    'duration_minutes', saved.duration_minutes,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'tax_basis_points', saved.tax_basis_points,
    'lead_source', saved.lead_source,
    'notes', case when seen.customer then saved.notes end,
    'custom_fields', case when seen.customer then saved.custom_fields else '{}' end,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
    from (select jobs.sees_customer_as(saved, person,
                                       platform.person_business_ids_with(person, 'customer.view')) as customer) seen
$$;

-- As 20261214040000, plus the tax.
create or replace function jobs.close_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'result', case saved.status when 'done' then 'done' else 'customer_canceled' end,
    'closed_at', saved.closed_at, 'closed_by', saved.closed_by,
    'cancel_reason', saved.cancel_reason,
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

-- As 20261227080000, plus tax_basis_points.
create or replace function jobs.job_detail(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'customer', case when contact is not null
                     then contact || jsonb_build_object('id', saved.customer_id,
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
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;

-- As 20261221112200, plus the tax.
create or replace function jobs.job_money(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
  if saved.status <> 'done' or saved.amount_cents is null then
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

-- As 20261220190000, plus tax_basis_points.
create or replace function jobs.job_percent_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(job_percent_peek.business, 'team.manage') then
    raise exception 'only someone who manages the team can preview a job percent'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_percent_peek.job and j.business_id = job_percent_peek.business
     and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object(
    'outcome', 'ready', 'job_percent', saved.job_percent,
    'job_type_percent', jobs.job_type_percent(saved.business_id, saved.job_type_id),
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'quoted_price_cents', saved.quoted_price_cents,
    'tax_basis_points', saved.tax_basis_points,
    'parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                     where p.business_id = saved.business_id and p.job_id = saved.id))
    || identity.split_percents(saved.business_id, saved.tech_id);
end
$$;

-- Dropped and made again in this one transaction. The new value has a default, so the API version still running
-- can go on calling it with 14 values.
drop function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer, text, text, jsonb, boolean, integer);

-- As 20261223213300, plus tax_basis_points (null: not set).
create function jobs.create_job(
  new_id uuid, business uuid, customer_phone text, customer_name text, job_address text,
  job_type uuid, scheduled timestamptz, is_urgent boolean, quoted_cents integer, lead text,
  job_notes text, fields jsonb, allow_open_job boolean, duration_minutes integer default null, tax_basis_points integer default null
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
                         duration_minutes, tax_basis_points)
    values (new_id, create_job.business, (customer ->> 'id')::uuid, create_job.job_type,
            btrim(job_address), scheduled, is_urgent, quoted_cents, lead,
            nullif(btrim(job_notes), ''), fields, auth.uid(), create_job.duration_minutes,
            create_job.tax_basis_points)
    returning * into saved;
  return jsonb_build_object('outcome', 'created', 'job', jobs.job_answer(saved),
    'customer', case when sees_customers then customer end);
end
$$;

revoke execute on function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer, text, text, jsonb, boolean, integer, integer) from public;
grant execute on function jobs.create_job(uuid, uuid, text, text, text, uuid, timestamptz, boolean, integer, text, text, jsonb, boolean, integer, integer) to jovi_api;

-- As 20261227000100, plus tax_basis_points (null clears it).
create or replace function jobs.edit_job(business uuid, job uuid, changes jsonb, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
  busy uuid[];
  time_moved boolean;
begin
  if not platform.can(edit_job.business, 'job.create')
     or not platform.can(edit_job.business, 'job.view_all') then
    raise exception 'only someone who creates jobs and sees every job can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = edit_job.job and j.business_id = edit_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  wanted := current;
  if changes ? 'address' then wanted.address := btrim(changes ->> 'address'); end if;
  if changes ? 'job_type_id' then wanted.job_type_id := (changes ->> 'job_type_id')::uuid; end if;
  if changes ? 'custom_fields' then wanted.custom_fields := changes -> 'custom_fields'; end if;
  if changes ? 'scheduled_at' then
    wanted.scheduled_at := (changes ->> 'scheduled_at')::timestamptz;
  end if;
  if changes ? 'urgent' then wanted.urgent := (changes ->> 'urgent')::boolean; end if;
  if changes ? 'quoted_price_cents' then
    wanted.quoted_price_cents := (changes ->> 'quoted_price_cents')::integer;
  end if;
  if changes ? 'tax_basis_points' then
    wanted.tax_basis_points := (changes ->> 'tax_basis_points')::integer;
  end if;
  if changes ? 'lead_source' then wanted.lead_source := changes ->> 'lead_source'; end if;
  if changes ? 'notes' then wanted.notes := nullif(btrim(changes ->> 'notes'), ''); end if;
  -- Whole minutes only: 90.5 fails the cast; the column check refuses outside 5 to 1440.
  if changes ? 'duration_minutes' then
    wanted.duration_minutes := (changes ->> 'duration_minutes')::smallint;
  end if;

  if changes ? 'job_type_id'
     and wanted.job_type_id is distinct from current.job_type_id
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- A new job type without a length takes that type's length (the length starts from the type).
  if wanted.job_type_id is distinct from current.job_type_id and not changes ? 'duration_minutes' then
    select t.duration_minutes into wanted.duration_minutes from jobs.job_types t
     where t.business_id = edit_job.business and t.id = wanted.job_type_id;
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes, wanted.duration_minutes,
      wanted.tax_basis_points)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes,
      current.duration_minutes, current.tax_basis_points) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  -- A taken job's new window (time or length): same overlap rule as assign.
  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and (wanted.scheduled_at is distinct from current.scheduled_at
          or wanted.duration_minutes is distinct from current.duration_minutes) then
    perform dispatch.lock_tech_time(edit_job.business, current.tech_id);
    if not coalesce(edit_job.allow_overlap, false) then
      busy := jobs.tech_busy_job_ids_at(edit_job.business, current.tech_id, edit_job.job,
                                        jobs.job_start(wanted.scheduled_at, current.created_at),
                                        wanted.duration_minutes);
      if cardinality(busy) > 0 then
        return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
      end if;
    end if;
  end if;

  time_moved := wanted.scheduled_at is distinct from current.scheduled_at;
  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes,
         duration_minutes = wanted.duration_minutes, tax_basis_points = wanted.tax_basis_points
   where j.id = edit_job.job
  returning * into current;
  if time_moved then
    perform dispatch.move_link_ends(edit_job.business, edit_job.job);
  end if;

  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(edit_job.business, edit_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

-- The tech's move after a close or a correction: whoever holds the money owes the other. The tech owes the business's
-- share and all the tax; the business owes the tech's share. The two shares add up to the amount before tax, so a tech
-- who shares the tax has their part of it inside their share. Granted to no one.
create function jobs.tech_move_cents(saved jobs.jobs) returns bigint
language sql immutable set search_path = '' as $$
  select case saved.paid_to when 'tech' then 0 - saved.business_share_cents - coalesce(saved.tax_cents, 0)
                            else saved.tech_share_cents end
$$;
revoke execute on function jobs.tech_move_cents(jobs.jobs) from public;

-- As 20261226170000, plus the job's tax rate.
create or replace function jobs.close_view_as(business uuid, job uuid, person uuid, result text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_view_as.business, close_view_as.job, close_view_as.person,
                                       close_view_as.result);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- close_check_as locked the row, so these are the percents the close will use.
  return (select jsonb_build_object('outcome', 'ready', 'tech_id', checked -> 'tech_id',
                                    'job_percent', j.job_percent,
                                    'tax_basis_points', j.tax_basis_points,
                                    'job_type_percent',
                                    jobs.job_type_percent(j.business_id, j.job_type_id))
            from jobs.jobs j where j.id = close_view_as.job)
         || identity.split_percents(close_view_as.business, (checked ->> 'tech_id')::uuid);
end
$$;

-- As 20261223227000, plus the job's tax rate.
create or replace function jobs.close_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_peek.business, 'job.close') then
    raise exception 'only someone who closes jobs can preview a close'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_peek.job and j.business_id = close_peek.business and j.deleted_at is null;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not jobs.can_close_done(current.status,
                             platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ready', 'tech_id', current.tech_id,
                            'job_percent', current.job_percent,
                            'tax_basis_points', current.tax_basis_points,
                            'job_type_percent',
                            jobs.job_type_percent(current.business_id, current.job_type_id))
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;

-- As 20261226170000, plus the tax. money without a tax rate (an API version from before) closes with no tax.
create or replace function jobs.close_job_as(
  business uuid, job uuid, person uuid, result text, money jsonb, cancel_reason text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_job_as.business, close_job_as.job, close_job_as.person, close_job_as.result);
  saved jobs.jobs;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  perform platform.act_as(close_job_as.person);
  if close_job_as.result = 'done' then
    if close_job_as.money is null or close_job_as.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    -- No exception handler may wrap this update: an error must end the transaction, or the flag
    -- would stay on after it.
    perform pg_catalog.set_config('jobs.closing_early', close_job_as.job::text, true);
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job_as.money ->> 'amount_cents')::bigint,
           payment_method = close_job_as.money ->> 'payment_method',
           paid_to = close_job_as.money ->> 'paid_to',
           tech_percent = (close_job_as.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job_as.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job_as.money ->> 'business_share_cents')::bigint,
           tax_basis_points = (close_job_as.money ->> 'tax_basis_points')::integer,
           tax_cents = (close_job_as.money ->> 'tax_cents')::bigint,
           tech_shares_tax = coalesce((close_job_as.money ->> 'tech_shares_tax')::boolean, false),
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
    perform pg_catalog.set_config('jobs.closing_early', '', true);
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job_as.business, close_job_as.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job_as.money -> 'parts', '[]')) with ordinality as e(p, line);
    -- The move must match the shares and the tax.
    if (close_job_as.money ->> 'balance_change_cents')::bigint is distinct from
       jobs.tech_move_cents(saved) then
      raise exception 'the ledger move does not match the shares and who was paid'
        using errcode = 'invalid_parameter_value';
    end if;
    perform ledger.record_job_close(close_job_as.business, saved.tech_id, close_job_as.job,
                                    (close_job_as.money ->> 'balance_change_cents')::bigint);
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

-- As 20261219120000, plus the tax: the rate changes only by a correction, who keeps it never.
create or replace function jobs.lock_closed_money() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  if (new.tech_id, new.payment_method, new.paid_to, new.closed_at, new.closed_by, new.tech_shares_tax)
     is distinct from (old.tech_id, old.payment_method, old.paid_to, old.closed_at, old.closed_by, old.tech_shares_tax)
     or (new.cancel_reason is distinct from old.cancel_reason
         and (new.cancel_reason is not null
              or coalesce(current_setting('jobs.erasing', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.erase_customer_details(uuid,uuid)'::pg_catalog.regprocedure)))
     or ((new.amount_cents, new.tech_percent, new.tech_share_cents, new.business_share_cents,
          new.tax_basis_points, new.tax_cents)
         is distinct from (old.amount_cents, old.tech_percent, old.tech_share_cents,
                           old.business_share_cents, old.tax_basis_points, old.tax_cents)
         and (coalesce(current_setting('jobs.correcting', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.correct_amount(uuid,uuid,jsonb)'::pg_catalog.regprocedure))) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;

-- As 20261214060000, plus the tax the job closed with.
create or replace function jobs.correct_view(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.correct_check(correct_view.business, correct_view.job);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  return (select jsonb_build_object(
            'outcome', 'ready', 'tech_percent', j.tech_percent, 'paid_to', j.paid_to,
            'tax_basis_points', j.tax_basis_points,
            'tech_shares_tax', coalesce(j.tech_shares_tax, false),
            'parts', coalesce((select jsonb_agg(jsonb_build_object('cost_cents', p.cost_cents,
                                                                   'paid_by', p.paid_by)
                                                order by p.line)
                                 from jobs.job_parts p where p.job_id = j.id), '[]'))
            from jobs.jobs j where j.id = correct_view.job);
end
$$;

-- As 20261218230000, plus the tax the job closed with.
create or replace function jobs.correction_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
  if saved.status <> 'done' then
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

-- As 20261219120000, plus the tax. money without tax_basis_points (an API version from before) keeps the rate.
create or replace function jobs.correct_amount(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  reason text := pg_catalog.btrim(correct_amount.money ->> 'reason');
  percent numeric := (correct_amount.money ->> 'tech_percent')::numeric;
  amount bigint := (correct_amount.money ->> 'amount_cents')::bigint;
  rate integer;
  checked jsonb;
  saved jobs.jobs;
  difference bigint;
begin
  if reason is null or pg_catalog.char_length(reason) not between 1 and 300 then
    raise exception 'a correction needs a reason of 1 to 300 characters'
      using errcode = 'invalid_parameter_value';
  end if;
  if percent is not null and (percent <> pg_catalog.trunc(percent) or percent not between 0 and 100) then
    raise exception 'the tech percent is a whole number from 0 to 100'
      using errcode = 'invalid_parameter_value';
  end if;
  checked := jobs.correct_check(correct_amount.business, correct_amount.job);
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  select case when correct_amount.money ? 'tax_basis_points'
              then (correct_amount.money ->> 'tax_basis_points')::integer else j.tax_basis_points end
    into rate from jobs.jobs j where j.id = correct_amount.job;
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.correcting', 'on', true);
  update jobs.jobs j set amount_cents = amount,
         tax_basis_points = rate, tax_cents = (amount * rate + 5000) / 10000,
         tech_percent = coalesce(percent::smallint, j.tech_percent),
         tech_share_cents = (correct_amount.money ->> 'tech_share_cents')::bigint,
         business_share_cents = (correct_amount.money ->> 'business_share_cents')::bigint
   where j.id = correct_amount.job
  returning * into saved;
  perform pg_catalog.set_config('jobs.correcting', '', true);
  -- The same rule as close.
  if (correct_amount.money ->> 'balance_change_cents')::bigint is distinct from
     jobs.tech_move_cents(saved) then
    raise exception 'the ledger move does not match the shares and who was paid'
      using errcode = 'invalid_parameter_value';
  end if;
  difference := (correct_amount.money ->> 'balance_change_cents')::bigint
                - coalesce(ledger.job_move_cents(correct_amount.job), 0);
  if difference <> 0 then
    perform ledger.record_job_correction(correct_amount.business, saved.tech_id,
                                         correct_amount.job, difference, reason);
  end if;
  return jsonb_build_object('outcome', 'corrected', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved), 'correction_cents', difference);
end
$$;

-- As 20261224100000, but the job takes the price before tax and the rate, not the total.
create or replace function jobs.save_estimate_decision(estimate_id uuid, decision text, how text)
returns jobs.estimates
language plpgsql set search_path = '' as $$
declare
  saved jobs.estimates;
begin
  update jobs.estimates e
     set status = save_estimate_decision.decision, decided_at = now(),
         decided_how = save_estimate_decision.how, decided_by = auth.uid()
   where e.id = save_estimate_decision.estimate_id
  returning * into saved;
  if saved.status = 'approved' then
    update jobs.jobs j set quoted_price_cents = saved.subtotal_cents::integer,
                           tax_basis_points = saved.tax_basis_points
     where j.business_id = saved.business_id and j.id = saved.job_id;
  end if;
  -- The link has no caller, so not platform.add_event (it needs a member).
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (saved.business_id, 'EstimateDecided',
          jsonb_build_object('estimateId', saved.id, 'decision', saved.status), saved.decided_at);
  perform messaging.notify_estimate_decided(saved.business_id, saved.job_id,
    (select j.tech_id from jobs.jobs j where j.business_id = saved.business_id and j.id = saved.job_id),
    saved.status, saved.decided_by);
  return saved;
end
$$;

-- Open jobs whose price is still an approved estimate's total: the same price before tax, with its rate, so nobody
-- is taxed twice. Closed jobs keep what was charged.
update jobs.jobs j
   set quoted_price_cents = e.subtotal_cents::integer, tax_basis_points = e.tax_basis_points
  from jobs.estimates e
 where e.business_id = j.business_id and e.job_id = j.id and e.status = 'approved' and e.deleted_at is null
   and j.quoted_price_cents = e.total_cents and j.status not in ('done', 'canceled') and j.deleted_at is null;

-- As 20261223213200, plus the job's tax rate and the estimate's price before tax.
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

-- As 20261222190000, plus the job's own rate. An open job without one takes the business's saved rate.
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
              where i.business_id = create_invoice.business and i.job_id = create_invoice.job) then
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

-- As 20261219095000, plus the tax.
create or replace function jobs.receipt_job(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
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
     and j.deleted_at is null and j.status = 'done'
$$;

-- As 20261227080000, plus the tax.
create or replace function messaging.receipt_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'taxCents', (facts -> 'taxCents'),
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

-- As 20261227080000, plus the tax.
create or replace function messaging.receipt_page(business uuid, job uuid, inbox text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid),
    'logoId', files.current_logo(receipt_page.business));
end
$$;
