-- B661 part a: a job accepted by link can be put in another business: a one-time code, the link between
-- the two businesses, the receiver's own copy, its hidden customer, and a wall around the copy.
-- No route makes a code yet, so no copy can exist: that comes with the button (B725).
-- Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md), ADR 0026.
-- Lock order: key, the receiver's business, person, the sender's job, offer, link, then the copy.
-- Next: 20261229130100 (indexes), 20261229130200 (validates the constraints).

set local lock_timeout = '5s';

-- 1. Columns.

-- The customer of a job another business sent: seen on that job, in no list, never matched by phone.
alter table customers.customers
  add column passed boolean not null default false,
  add constraint customers_passed_no_email check (not passed or email is null) not valid;
drop index customers.customers_business_phone;
create unique index customers_business_phone on customers.customers (business_id, phone)
  where deleted_at is null and not passed;
alter policy customers_read on customers.customers using (
  deleted_at is null and not passed
  and business_id = any ((select platform.my_business_ids_with('customer.view'))::uuid[]));

-- In the row, not asked from dispatch: lists read it per job.
alter table jobs.jobs add column is_copy boolean not null default false;

-- The business this outside person put jobs in.
alter table identity.outside_techs
  add column partner_business_id uuid,
  add constraint outside_techs_partner_fkey foreign key (partner_business_id)
    references identity.businesses (id) not valid,
  add constraint outside_techs_partner_other check (partner_business_id <> business_id) not valid;

-- SHA-256 of the one-time code; the code itself is never saved.
alter table dispatch.job_links
  add column pass_code_hash bytea,
  add column pass_code_ends_at timestamptz,
  add constraint job_links_pass_code_hash_check check (length(pass_code_hash) = 32) not valid,
  add constraint job_links_pass_code_ends check ((pass_code_hash is null) = (pass_code_ends_at is null)) not valid;

insert into audit.columns (table_name, column_name, personal) values
  ('customers.customers', 'passed', false),
  ('jobs.jobs', 'is_copy', false),
  -- The sender's log must not name the receiver.
  ('identity.outside_techs', 'partner_business_id', true),
  ('dispatch.job_links', 'pass_code_hash', true),
  ('dispatch.job_links', 'pass_code_ends_at', false);

-- 2. Customers: the two writers name the index, so they change with it.

-- As 20261213211500, the new index.
create or replace function customers.save_for_job(
  business uuid, customer_phone text, customer_name text, address text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(save_for_job.business, 'job.create') then
    raise exception 'only someone who creates jobs can save a customer'
      using errcode = 'insufficient_privilege';
  end if;
  insert into customers.customers as c (business_id, phone, name, last_address, job_count)
    values (save_for_job.business, save_for_job.customer_phone,
            nullif(btrim(save_for_job.customer_name), ''), nullif(btrim(save_for_job.address), ''), 1)
    on conflict (business_id, phone) where deleted_at is null and not passed do update
      set name = coalesce(excluded.name, c.name),
          last_address = coalesce(excluded.last_address, c.last_address),
          job_count = c.job_count + 1
    returning * into saved;
  return customers.answer(saved);
end
$$;

-- As 20261223213300, the new index.
create or replace function customers.fill_for_job(business uuid, customer_phone text, customer_name text,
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
    on conflict (business_id, phone) where deleted_at is null and not passed do nothing;
    made := found;
    select * into saved from customers.customers c
     where c.business_id = fill_for_job.business and c.phone = fill_for_job.customer_phone
       and c.deleted_at is null and not c.passed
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

-- 3. The readers that hide a passed customer. supabase/tests/passed_customers.sql sorts every reader.

-- As 20261226140000, a passed customer is hidden.
create or replace function customers.by_id(business uuid, customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(by_id.business, 'customer.view') then
    raise exception 'only someone who sees customers can open one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.id = by_id.customer and c.business_id = by_id.business and c.deleted_at is null and not c.passed;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved) || jsonb_build_object(
    'spent_cents', coalesce((select s.spent_cents
                               from jobs.customer_spent(saved.business_id, array[saved.id]) s), 0),
    'last_job', (select jsonb_build_object('start', l.start, 'job_type', l.job_type)
                   from jobs.customer_last_job(saved.business_id, array[saved.id]) l),
    'created_at', saved.created_at,
    'email_added_by', customers.email_added_by(saved));
end
$$;

-- As 20261226180000, a passed customer is hidden.
create or replace function customers.search(business uuid, term text, digits text, after_created timestamptz, after_id uuid, page_size integer, by_last_job boolean DEFAULT null)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  targets uuid[];
  pattern text;
  answer jsonb;
begin
  if search.business is null then
    targets := platform.my_business_ids_with('customer.view');
  elsif platform.can(search.business, 'customer.view') then
    targets := array[search.business];
  else
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who sees customers can list them'
      using errcode = 'insufficient_privilege';
  end if;
  if search.term is not null then
    pattern := platform.like_contains(search.term);
  end if;

  with matched as (
    select c.* from customers.customers c
     where c.business_id = any (targets) and c.deleted_at is null and not c.passed
       and (search.term is null
            or c.name ilike pattern or c.company ilike pattern or c.last_address ilike pattern
            or exists (select 1 from jsonb_array_elements(c.properties) p
                        where p ->> 'address' ilike pattern or p ->> 'label' ilike pattern)
            or (search.digits is not null and c.phone like platform.like_contains(search.digits)))
  ),
  -- Every matched customer, once per business: the page can be cut only after the order is known.
  started as (
    select b.business_id, l.customer_id, l.start
      from (select distinct m.business_id from matched m where search.by_last_job) b,
           lateral jobs.customer_last_start(b.business_id,
             array(select m.id from matched m where m.business_id = b.business_id)) l
  ),
  placed as (
    select m.*, coalesce(s.start, m.created_at) as at
      from matched m
      left join started s on s.business_id = m.business_id and s.customer_id = m.id
  ),
  page as (
    select m.* from placed m
     where search.after_created is null
        or (m.at, m.id) < (search.after_created, search.after_id)
     order by m.at desc, m.id desc
     limit least(greatest(search.page_size, 1), 101)
  ),
  spent as (
    select b.business_id, s.customer_id, s.spent_cents
      from (select distinct p.business_id from page p) b,
           lateral jobs.customer_spent(b.business_id,
             array(select p.id from page p where p.business_id = b.business_id)) s
  ),
  last_job as (
    select b.business_id, l.customer_id, l.start, l.job_type
      from (select distinct p.business_id from page p) b,
           lateral jobs.customer_last_job(b.business_id,
             array(select p.id from page p where p.business_id = b.business_id)) l
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'name', p.name, 'company', p.company,
                'phone', p.phone,
                'past_job_count', p.job_count,
                'spent_cents', coalesce((select s.spent_cents from spent s
                                          where s.business_id = p.business_id
                                            and s.customer_id = p.id), 0),
                'last_address', p.last_address,
                'last_job', (select jsonb_build_object('start', l.start, 'job_type', l.job_type)
                               from last_job l
                              where l.business_id = p.business_id and l.customer_id = p.id),
                'created_at', p.created_at, 'at', p.at)
              order by p.at desc, p.id desc), '[]') from page p),
    'total', (select count(*) from matched))
    into answer;
  return answer;
end
$function$;

-- As 20261225230000, a passed customer is hidden.
create or replace function customers.search_ids(business uuid, term text, digits text)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select c.id from customers.customers c
   where c.business_id = search_ids.business and c.deleted_at is null and not c.passed
     and ((search_ids.term is not null
           and (c.name ilike (select platform.like_contains(search_ids.term))
                or (c.company ilike (select platform.like_contains(search_ids.term))
                    and (c.name is null
                         or (select platform.can(search_ids.business, 'customer.view'))))))
       or (search_ids.digits is not null and c.phone like '%' || search_ids.digits || '%'))
$function$;

-- As 20261215181000, a passed customer is hidden.
create or replace function customers.set_email(business uuid, customer uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  select * into saved from customers.customers c
   where c.id = set_email.customer and c.business_id = set_email.business
     and c.deleted_at is null and not c.passed
     for update;
  if not found then
    return null;
  end if;
  if set_email.email is not null and saved.email is distinct from set_email.email then
    update customers.customers c set email = set_email.email
     where c.id = saved.id
    returning * into saved;
  end if;
  return customers.answer(saved);
end
$$;

-- As 20261223213200, a passed customer is hidden.
create or replace function customers.fill_email(business uuid, customer uuid, email text) returns void
language sql set search_path = '' as $$
  update customers.customers c set email = fill_email.email
   where c.id = fill_email.customer and c.business_id = fill_email.business
     and c.deleted_at is null and not c.passed and c.email is null
$$;

-- As 20261223213200, a passed customer is hidden.
create or replace function customers.lock_customer(business uuid, customer uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from customers.customers c
   where c.business_id = lock_customer.business and c.id = lock_customer.customer
     and c.deleted_at is null and not c.passed
     for update;
  return found;
end
$$;

-- As 20261219091000, a passed customer is hidden.
create or replace function customers.email_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.email from customers.customers c
   where c.id = email_of.customer and c.business_id = email_of.business
     and c.deleted_at is null and not c.passed
$$;

-- As 20261225230000, a passed customer is hidden.
create or replace function customers.name_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(c.name, c.company) from customers.customers c
   where c.id = name_of.customer and c.business_id = name_of.business and c.deleted_at is null and not c.passed
$$;

-- As 20261225230000, a passed customer is hidden.
create or replace function customers.person_name_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.name from customers.customers c
   where c.id = person_name_of.customer and c.business_id = person_name_of.business
     and c.deleted_at is null and not c.passed
$$;

-- As 20261213223000, a passed customer is hidden.
create or replace function customers.id_for_phone(business uuid, customer_phone text) returns uuid
language sql stable set search_path = '' as $$
  select c.id from customers.customers c
   where c.business_id = id_for_phone.business and c.phone = id_for_phone.customer_phone
     and c.deleted_at is null and not c.passed
$$;

-- As 20261214203200, a passed customer is hidden.
create or replace function customers.find_by_phone(business uuid, customer_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(find_by_phone.business, 'customer.view') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who sees customers can look one up'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.business_id = find_by_phone.business and c.phone = find_by_phone.customer_phone
     and c.deleted_at is null and not c.passed;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved)
    || jsonb_build_object('last_job_amount_cents',
                          case when platform.can(saved.business_id, 'job.view_all')
                               then jobs.last_done_amount(saved.business_id, saved.id) end);
end
$$;

-- As 20261213223000, a passed customer is hidden.
create or replace function customers.answer_by_id(customer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select customers.answer(c) from customers.customers c
   where c.id = answer_by_id.customer and c.deleted_at is null and not c.passed
$$;

-- As 20261225230000, a passed customer is hidden.
create or replace function customers.edit(business uuid, customer uuid, changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c customers.customers;
begin
  if not (platform.can(edit.business, 'customer.edit')
          and platform.can(edit.business, 'customer.view')) then
    raise exception 'only someone who edits and sees customers can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  -- Locked before the read, so an edit of another field at the same moment stays.
  select * into c from customers.customers x
   where x.business_id = edit.business and x.id = edit.customer and x.deleted_at is null and not x.passed
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if changes ? 'name' then c.name := nullif(btrim(changes ->> 'name'), ''); end if;
  if changes ? 'company' then c.company := nullif(btrim(changes ->> 'company'), ''); end if;
  if changes ? 'properties' then c.properties := changes -> 'properties'; end if;
  if changes ? 'phone' then c.phone := changes ->> 'phone'; end if;
  if changes ? 'email' then c.email := nullif(btrim(changes ->> 'email'), ''); end if;
  if changes ? 'last_address' then
    c.last_address := nullif(btrim(changes ->> 'last_address'), '');
  end if;
  begin
    -- Nothing new writes nothing, so the audit log gets no row.
    update customers.customers x
       set name = c.name, phone = c.phone, email = c.email, last_address = c.last_address,
           company = c.company, properties = c.properties
     where x.id = c.id
       and (x.name, x.phone, x.email, x.last_address, x.company, x.properties)
           is distinct from (c.name, c.phone, c.email, c.last_address, c.company, c.properties);
  exception when unique_violation then
    -- The index decides, not a read before: two edits may take one phone at the same moment.
    return jsonb_build_object('outcome', 'phone_taken');
  end;
  perform jobs.keep_saved_customer(c.business_id, c.id,
                                   array(select jsonb_object_keys(edit.changes)));
  return customers.by_id(c.business_id, c.id) || jsonb_build_object('outcome', 'edited');
end
$function$;

-- As 20261225230000, a passed customer is hidden.
create or replace function customers.erase(business uuid, customer uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  customer_row customers.customers;
begin
  if not platform.can(erase.business, 'customer.erase') then
    raise exception 'only someone who erases customers can erase one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into customer_row from customers.customers c
   where c.id = erase.customer and c.business_id = erase.business and not c.passed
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
     set phone = null, name = null, last_address = null, email = null, company = null, properties = '[]',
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
$function$;

-- 4. Jobs: what a copy answers, and what it does not send.

-- As 20261226170000, a copy answers zeros too.
create or replace function jobs.customer_id_seen_as(job jobs.jobs, person uuid) returns uuid
language sql stable set search_path = '' as $$
  select case when platform.need_person(person) is null then null
              -- The page of a passed customer never opens.
              when job.is_copy or exists (select 1 from jobs.typed_contacts_as(person) t
                            where t.business_id = job.business_id and t.job_id = job.id)
              then '00000000-0000-0000-0000-000000000000'::uuid else job.customer_id end
$$;

-- As 20261227090000, a copy answers zeros as the customer id.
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
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;

-- As 20261225210000, a copy matches a word only by its number.
create or replace function jobs.matching_jobs(business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid, methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz, lead_sources text[], weekdays integer[], hours integer[], done_from timestamptz, done_to timestamptz, cancel_kinds text[], canceled_from timestamptz, canceled_to timestamptz)
 RETURNS TABLE(job jobs.jobs, start timestamptz, contact boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
               or (typed.job_id is null
                   and exists (select 1 from found_customers f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))
               or (typed.job_id is not null
                   and exists (select 1 from found_phones f
                                where f.business_id = (s.job).business_id
                                  and f.id = (s.job).customer_id))));
end
$function$;

-- As 20261223203000, no copies.
create or replace function jobs.done_by_customer(business uuid, before timestamptz)
returns table (id uuid, customer_id uuid, tech_id uuid, job_type_id uuid, closed_at timestamptz,
               charged_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.customer_id, j.tech_id, j.job_type_id, j.closed_at, j.amount_cents
    from jobs.jobs j
   where j.business_id = done_by_customer.business and j.deleted_at is null and j.status = 'done'
     and not j.is_copy
     and j.closed_at < done_by_customer.before
$$;

-- As 20261223203000, no copies.
create or replace function jobs.customers_with_open_job(business uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select distinct j.customer_id
    from jobs.jobs j
   where j.business_id = customers_with_open_job.business and j.deleted_at is null and not j.is_copy
     and j.status not in ('done', 'canceled')
$$;

-- As 20261227170000, is_copy.
create or replace function jobs.list_row(job jobs.jobs, start timestamptz, contact boolean, unpaid jsonb)
 returns jsonb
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
    -- Only when the job stands somewhere else than planned.
    'planned_start', nullif(jobs.job_start(job.scheduled_at, job.created_at), start),
    'amount_cents', case when job.status = 'done' then job.amount_cents end,
    'tax_cents', case when job.status = 'done' then coalesce(job.tax_cents, 0) end,
    'payment_method', case when job.status = 'done' then job.payment_method end,
    'unpaid_invoice', unpaid,
    -- For the export, never in an answer to the apps.
    'is_copy', job.is_copy)
$$;

-- As 20261225220000, no copies: they are where another business works.
create or replace function jobs.usual_area(business uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
        -- An erased customer's jobs keep this word in place of the address.
        and j.address <> 'erased'
      order by j.created_at desc limit 1))));
end
$$;

-- As 20261226190000, nothing for a copy.
create or replace function jobs.queue_on_the_way() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  facts jsonb;
begin
  -- Only the business that got the customer writes to them.
  if jobs.is_copy(new.business_id, new.job_id) then
    return null;
  end if;
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (new.business_id, 'JobMovedOnTheWay',
          jsonb_build_object('jobId', new.job_id, 'eventId', new.id), new.occurred_at);
  begin
    facts := messaging.on_the_way_email(new.business_id, new.job_id, new.id);
    if facts ->> 'reason' = 'no_email' or (facts ->> 'outcome' = 'send'
         and ((facts ->> 'suppressed')::boolean or facts ->> 'address' is null)) then
      perform messaging.mark_untold(new.business_id, new.job_id, new.id);
    end if;
  exception when others then
    -- The code only: an error's words can hold personal data.
    raise warning 'the untold mark of event % was not saved: %', new.id, sqlstate;
  end;
  return null;
end
$$;

-- As 20261219101000, nothing for a copy.
create or replace function jobs.plan_review_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if jobs.is_copy(new.business_id, new.job_id) then
    return null;
  end if;
  perform messaging.plan_review_request(
    new.business_id, new.job_id,
    coalesce((select j.closed_at from jobs.jobs j
               where j.business_id = new.business_id and j.id = new.job_id),
             new.occurred_at));
  return null;
end
$$;

-- As 20261227080000, refused for a copy.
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
  if closed is null then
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

-- As 20261227000100, the linked business.
create or replace function identity.erase_outside_tech_data(business uuid, person uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- The order of erase_member_data: waiting offers close first, then accepted jobs go back.
  perform dispatch.end_links_of(erase_outside_tech_data.business, erase_outside_tech_data.person);
  perform dispatch.unassign_not_started(erase_outside_tech_data.business, erase_outside_tech_data.person);
  -- The last share stays: a number, no person.
  update identity.outside_techs o
     set name = null, phone = null, partner_business_id = null,
         deleted_at = coalesce(o.deleted_at, erase_outside_tech_data.at)
   where o.business_id = erase_outside_tech_data.business
     and o.user_id = erase_outside_tech_data.person;
  update identity.users u set deleted_at = coalesce(u.deleted_at, erase_outside_tech_data.at)
   where u.id = erase_outside_tech_data.person;
  insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
  values (erase_outside_tech_data.business, erase_outside_tech_data.person,
          erase_outside_tech_data.at, true)
  on conflict do nothing;
end
$$;

-- 5. The wall: a copy changes only between jobs.start_copying and jobs.stop_copying.
-- JV409: mapDbError answers 409 with the detail as the code.

create function jobs.is_copy(business uuid, job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select j.is_copy from jobs.jobs j
                    where j.business_id = is_copy.business and j.id = is_copy.job), false)
$$;

create function jobs.refuse_copy(business uuid, job uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if jobs.is_copy(refuse_copy.business, refuse_copy.job) then
    raise exception 'only the business that sent this job can do this'
      using errcode = 'JV409', detail = 'passed_job';
  end if;
end
$$;

-- The copy that is open. One row per transaction, gone before the function that opened it answers. A
-- table and not a setting: any role can set a setting, and inside a definer function the current user is
-- the owner whoever set it. No business_id, no audit trigger, no grant, like platform.acting_person.
create unlogged table jobs.copying (
  txid xid8 primary key,
  job_id uuid not null
);
alter table jobs.copying enable row level security;
revoke all on jobs.copying from public, anon, authenticated, service_role, jovi_api;

-- Right before the first write of a copy; stop_copying right after the last. Granted to no one.
create function jobs.start_copying(job uuid) returns void
language sql set search_path = '' as $$
  insert into jobs.copying (txid, job_id) values (pg_catalog.pg_current_xact_id(), start_copying.job)
$$;

create function jobs.stop_copying() returns void
language sql set search_path = '' as $$
  delete from jobs.copying c where c.txid = pg_catalog.pg_current_xact_id()
$$;

create function jobs.copy_is_open(job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.copying c
                  where c.txid = pg_catalog.pg_current_xact_id_if_assigned() and c.job_id = copy_is_open.job)
$$;

-- Definer, so a role with no right to read the mark gets the same refusal.
create function jobs.guard_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  erased jobs.jobs;
begin
  if tg_op = 'UPDATE' and new.is_copy = old.is_copy
     and coalesce(current_setting('jobs.erasing', true), '') = 'on' then
    -- Any role can set this one, so it lets through only what jobs.erase_customer_details leaves.
    erased := old;
    erased.address := 'erased';
    erased.notes := null;
    erased.custom_fields := '{}';
    erased.cancel_reason := null;
    if new is not distinct from erased then
      return new;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.is_copy is distinct from old.is_copy or not jobs.copy_is_open(new.id) then
    raise exception 'only the business that sent this job can do this'
      using errcode = 'JV409', detail = 'passed_job';
  end if;
  return new;
end
$$;
create trigger guard_copy_insert before insert on jobs.jobs
  for each row when (new.is_copy) execute function jobs.guard_copy();
create trigger guard_copy_update before update on jobs.jobs
  for each row when (old.is_copy or new.is_copy) execute function jobs.guard_copy();

create function jobs.guard_copy_place() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not jobs.copy_is_open(new.job_id) then
    perform jobs.refuse_copy(new.business_id, new.job_id);
  end if;
  return new;
end
$$;
create trigger guard_copy before insert or update on jobs.job_places
  for each row execute function jobs.guard_copy_place();

-- An estimate, invoice or receipt of a copy: never, whatever is open.
create function jobs.guard_copy_papers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform jobs.refuse_copy(new.business_id, new.job_id);
  return new;
end
$$;
create trigger guard_copy before insert on jobs.estimates
  for each row execute function jobs.guard_copy_papers();
create trigger guard_copy before insert on documents.invoices
  for each row execute function jobs.guard_copy_papers();
create trigger guard_copy before insert on messaging.receipt_sends
  for each row execute function jobs.guard_copy_papers();

-- 6. One job, two businesses. `business_id` and `job_id` are the sender's, so the audit row is theirs.

create table dispatch.passes (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  to_business_id uuid not null references identity.businesses (id),
  to_job_id uuid not null,
  -- The outside person of the sender who stands for the other business.
  tech_id uuid not null references identity.users (id),
  link_id uuid not null references dispatch.job_links (id),
  state text not null default 'live',
  ended_at timestamptz,
  end_reason text,
  -- What the sender gets: null until the job is closed (B723).
  sender_cents bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint passes_job_fkey foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  constraint passes_to_job_fkey foreign key (to_business_id, to_job_id) references jobs.jobs (business_id, id),
  constraint passes_to_job_key unique (to_business_id, to_job_id),
  constraint passes_two_sides check (business_id <> to_business_id and job_id <> to_job_id),
  constraint passes_state_check check (state in ('live', 'ended')),
  constraint passes_end_reason_check check (end_reason in ('taken_back', 'given_back', 'canceled')),
  constraint passes_ended check (
    (state = 'ended') = (ended_at is not null) and (state = 'ended') = (end_reason is not null))
);
create unique index passes_one_live on dispatch.passes (business_id, job_id) where state = 'live';
create index passes_business_job on dispatch.passes (business_id, job_id);
create index passes_tech on dispatch.passes (tech_id);
create index passes_link on dispatch.passes (link_id);

create trigger set_updated_at before update on dispatch.passes
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on dispatch.passes
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.passes', 'id', false),
  ('dispatch.passes', 'business_id', false),
  ('dispatch.passes', 'job_id', false),
  ('dispatch.passes', 'to_business_id', true),
  ('dispatch.passes', 'to_job_id', true),
  ('dispatch.passes', 'tech_id', false),
  ('dispatch.passes', 'link_id', false),
  ('dispatch.passes', 'state', false),
  ('dispatch.passes', 'ended_at', false),
  ('dispatch.passes', 'end_reason', false),
  ('dispatch.passes', 'sender_cents', false),
  ('dispatch.passes', 'created_at', false),
  ('dispatch.passes', 'updated_at', false);

-- A row holds ids of two businesses: no policy and no grant to any role, only the functions below.
alter table dispatch.passes enable row level security;
revoke all on dispatch.passes from public, anon, authenticated, service_role, jovi_api;

-- 7. The page of the link says where the job is.

-- As 20261228150000, says when the job was put in another business.
create or replace function dispatch.link_view(link dispatch.job_links, cookie_hash bytea) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  business jsonb := identity.business_for_receipt(link.business_id);
  job_status text;
  closed_at timestamptz;
  state text;
  percent smallint := link.tech_percent;
  held jsonb;
  money jsonb;
  taker dispatch.passes;
begin
  select j.status, j.closed_at into job_status, closed_at from jobs.jobs j
   where j.business_id = link.business_id and j.id = link.job_id and j.deleted_at is null;
  state := case
    when link.id is null then 'not_found'
    when business is null or job_status is null then 'ended'
    when link.ended_at is not null then link.end_reason
    -- Before the browser is looked at, so nobody learns that a job was done here. Hours: days follow DST.
    when job_status = 'done' and closed_at <= now() - interval '720 hours' then 'ended'
    -- Whatever the timer did.
    when link.ends_at <= now() then 'ran_out'
    when link.ends_at is not null then 'waiting'
    when link.cookie_hash is null and job_status = 'done' then 'ended'
    when link.cookie_hash is null then 'new_browser'
    when link.cookie_hash is distinct from link_view.cookie_hash then 'other_browser'
    when job_status = 'done' then 'done'
    else 'taken' end;
  if state in ('taken', 'done') then
    -- By the job and the person, not the link: a new link of the same job must not open it again.
    select * into taker from dispatch.passes p
     where p.business_id = link.business_id and p.job_id = link.job_id and p.tech_id = link.tech_id
       and p.state = 'live';
    if taker.id is not null then
      state := 'in_business';
    end if;
  end if;
  if state in ('not_found', 'ended') then
    business := null;
  end if;
  if state = 'taken' then
    -- After Accept the owner can change it on the job; the link keeps what was offered.
    percent := jobs.percent_now(link.business_id, link.job_id);
    held := jobs.held_job_as(link.business_id, link.job_id, link.tech_id)
            || jsonb_build_object('share_changed', percent is distinct from link.tech_percent);
  elsif state = 'done' then
    money := jobs.closed_money_as(link.business_id, link.job_id, link.tech_id)
             || jsonb_build_object('name', identity.member_name(link.business_id, link.tech_id),
                                   'time_zone', identity.business_time_zone(link.business_id));
  end if;
  return jsonb_build_object(
    'state', state,
    'business_id', case when business is not null then link.business_id end,
    'business', business,
    'logo_id', case when business is not null then files.current_logo(link.business_id) end,
    'facts', case when state in ('waiting', 'taken') then
               dispatch.link_facts(link.business_id, link.job_id) || jsonb_build_object(
                 'tech_percent', percent,
                 'name', identity.member_name(link.business_id, link.tech_id)) end,
    'job', held,
    'money', money,
    'in_business', case when state = 'in_business' then
                     identity.business_for_receipt(taker.to_business_id) ->> 'name' end,
    'was_taken', link.accepted_at is not null,
    'tries_left', null);
end
$$;

-- 8. Doors of the other modules. Granted to no one.

-- The id while the business is open; a close waits until the caller's transaction ends.
create function identity.hold_live_business(business uuid) returns uuid
language sql set search_path = '' as $$
  select b.id from identity.businesses b
   where b.id = hold_live_business.business and b.deleted_at is null
     for share
$$;

-- Locks the person; the business they stand for, null when none.
create function identity.hold_partner(business uuid, person uuid) returns uuid
language sql set search_path = '' as $$
  select o.partner_business_id from identity.outside_techs o
   where o.business_id = hold_partner.business and o.user_id = hold_partner.person
     for update
$$;

-- Links the person to a business for good. Null when it is, else why not.
create function identity.set_partner(business uuid, person uuid, partner uuid) returns text
language plpgsql set search_path = '' as $$
declare
  current uuid := identity.hold_partner(set_partner.business, set_partner.person);
begin
  if current <> set_partner.partner then
    return 'linked_elsewhere';
  end if;
  if current is null then
    update identity.outside_techs o set partner_business_id = set_partner.partner
     where o.business_id = set_partner.business and o.user_id = set_partner.person;
  end if;
  return null;
exception when unique_violation then
  -- The index decides, not a read before: two people of one sender may do this at the same moment.
  return 'already_linked';
end
$$;

-- The hidden customer of a copy. No email: only the sender writes to them.
create function customers.make_passed(business uuid, name text, phone text) returns uuid
language sql set search_path = '' as $$
  insert into customers.customers (business_id, name, phone, passed)
  values (make_passed.business, make_passed.name, make_passed.phone, true)
  returning id
$$;

create function jobs.number_of(business uuid, job uuid) returns integer
language sql stable set search_path = '' as $$
  select j.number from jobs.jobs j where j.business_id = number_of.business and j.id = number_of.job
$$;

-- The receiver's own job. What stays with the sender: lead source, job percent, prices and percent of
-- the type. `person` is who made it.
create function jobs.copy_job(business uuid, job uuid, to_business uuid, customer uuid, person uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  source jobs.jobs;
  source_type jobs.job_types;
  same_name jobs.job_types;
  type_id uuid;
  copy_id uuid := platform.uuid_v7();
begin
  select * into strict source from jobs.jobs j
   where j.business_id = copy_job.business and j.id = copy_job.job and j.deleted_at is null;
  select * into strict source_type from jobs.job_types t
   where t.business_id = source.business_id and t.id = source.job_type_id;
  select * into same_name from jobs.job_types t
   where t.business_id = copy_job.to_business and lower(btrim(t.name)) = lower(btrim(source_type.name))
     and t.deleted_at is null;
  if same_name.fields = source_type.fields then
    type_id := same_name.id;
  else
    -- An archived type: in no list, and `replaced_by` gives it the percent of the receiver's own type.
    select t.id into type_id from jobs.job_types t
     where t.business_id = copy_job.to_business and t.key = 'passed_job' and t.deleted_at is not null
       and (t.name, t.icon, t.fields) = (source_type.name, source_type.icon, source_type.fields)
       and t.tech_percent is null and t.replaced_by is not distinct from same_name.id
     order by t.id limit 1;
    if type_id is null then
      insert into jobs.job_types (business_id, key, name, icon, fields, duration_minutes, replaced_by, deleted_at)
      values (copy_job.to_business, 'passed_job', source_type.name, source_type.icon, source_type.fields,
              source_type.duration_minutes, same_name.id, now())
      returning id into type_id;
    end if;
  end if;

  perform jobs.start_copying(copy_id);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, scheduled_at, urgent,
                         quoted_price_cents, notes, custom_fields, created_by, duration_minutes,
                         tax_basis_points, is_copy)
  values (copy_id, copy_job.to_business, copy_job.customer, type_id, source.address, source.scheduled_at,
          source.urgent, source.quoted_price_cents, source.notes, source.custom_fields, copy_job.person,
          source.duration_minutes, source.tax_basis_points, true);
  insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
  select copy_job.to_business, copy_id, p.city, p.postal_code, p.lat, p.lng
    from jobs.job_places p
   where p.business_id = source.business_id and p.job_id = source.id;
  perform jobs.stop_copying();
  return copy_id;
end
$$;

-- 9. The code, look and take.

-- The link a code opens, and why it does not: one answer for unknown, used, old and gone.
create function dispatch.pass_of_code(code_hash bytea, out link dispatch.job_links, out refusal text)
language plpgsql stable set search_path = '' as $$
declare
  job_status text;
begin
  select * into link from dispatch.job_links l where l.pass_code_hash = pass_of_code.code_hash;
  if link.id is not null and link.ended_at is null and link.pass_code_ends_at > now()
     and identity.business_for_receipt(link.business_id) is not null then
    -- Null once the job is over or someone else's.
    job_status := jobs.held_job_as(link.business_id, link.job_id, link.tech_id) ->> 'status';
  end if;
  refusal := case when job_status is null then 'code_ended'
                  when job_status <> 'accepted' then 'job_started' end;
end
$$;

-- One more press of the page: a new code, the one before stops. Only in the browser that accepted.
create function dispatch.make_pass_code(token_hash bytea, cookie_hash bytea, code_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(array[make_pass_code.token_hash, make_pass_code.code_hash]
                                   || array_remove(array[make_pass_code.cookie_hash], null));
  select * into held from dispatch.hold_link(
    make_pass_code.token_hash, make_pass_code.cookie_hash, array['taken']);
  if held.view ->> 'state' <> 'taken' or held.view -> 'job' ->> 'status' is distinct from 'accepted' then
    return held.view || jsonb_build_object('made', false);
  end if;
  link := held.link;
  perform platform.act_as(link.tech_id);
  update dispatch.job_links l
     set pass_code_hash = make_pass_code.code_hash, pass_code_ends_at = now() + interval '30 minutes'
   where l.id = link.id;
  perform platform.stop_acting();
  return held.view || jsonb_build_object('made', true);
end
$$;

-- The job in short, and the caller's businesses it can go to. Never the customer, street, notes or price.
create function dispatch.look_at_pass(code_hash bytea) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
  facts jsonb;
begin
  if auth.uid() is null then
    raise exception 'only someone signed in can look at a passed job' using errcode = 'insufficient_privilege';
  end if;
  select * into held from dispatch.pass_of_code(look_at_pass.code_hash);
  if held.refusal is not null then
    return jsonb_build_object('outcome', held.refusal);
  end if;
  link := held.link;
  facts := dispatch.link_facts(link.business_id, link.job_id);
  return jsonb_build_object(
    'outcome', 'found',
    'from', identity.business_for_receipt(link.business_id) ->> 'name',
    'job_type', facts ->> 'job_type', 'city', facts ->> 'city', 'starts_at', facts ->> 'starts_at',
    'time_zone', facts ->> 'time_zone',
    'share_percent', jobs.percent_now(link.business_id, link.job_id),
    'businesses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', b.one -> 'id', 'name', b.one -> 'name') order by b.at), '[]')
        from jsonb_array_elements(identity.my_businesses()) with ordinality b(one, at)
       where (b.one ->> 'id')::uuid = any ((select platform.my_business_ids_with('job.assign'))::uuid[])
         and (b.one ->> 'id')::uuid = any ((select platform.my_business_ids_with('team.manage'))::uuid[])
         and (b.one ->> 'id')::uuid <> link.business_id));
end
$$;

-- What a take answers, also to a repeat of its key.
create function dispatch.taken_pass(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (platform.can(taken_pass.business, 'team.manage') and platform.can(taken_pass.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can take a passed job'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from dispatch.passes p
                  where p.to_business_id = taken_pass.business and p.to_job_id = taken_pass.job) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'taken', 'job', jsonb_build_object(
    'id', taken_pass.job, 'number', jobs.number_of(taken_pass.business, taken_pass.job),
    'business_id', taken_pass.business));
end
$$;

-- Puts the job in the caller's business. A refusal is an outcome with nothing written.
create function dispatch.take_pass(business uuid, code_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
  facts jsonb;
  refusal text;
  copy_id uuid;
begin
  if not (platform.can(take_pass.business, 'team.manage') and platform.can(take_pass.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can take a passed job'
      using errcode = 'insufficient_privilege';
  end if;
  if identity.hold_live_business(take_pass.business) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into held from dispatch.pass_of_code(take_pass.code_hash);
  link := held.link;
  if link.id is null then
    return jsonb_build_object('outcome', 'code_ended');
  end if;
  if link.business_id = take_pass.business then
    return jsonb_build_object('outcome', 'own_business');
  end if;
  perform identity.hold_partner(link.business_id, link.tech_id);
  perform jobs.dispatch_view(link.business_id, link.job_id); -- locks the job
  -- Read again: every writer of a link holds its job, so this is final.
  select * into held from dispatch.pass_of_code(take_pass.code_hash);
  if held.refusal is not null then
    return jsonb_build_object('outcome', held.refusal);
  end if;
  facts := jobs.held_job_as(link.business_id, link.job_id, link.tech_id);

  -- The sender's rows change as the outside person, so its log names nobody of the receiver.
  perform platform.act_as(link.tech_id);
  refusal := identity.set_partner(link.business_id, link.tech_id, take_pass.business);
  if refusal is null then
    update dispatch.job_links l set pass_code_hash = null, pass_code_ends_at = null where l.id = link.id;
  end if;
  perform platform.stop_acting();
  if refusal is not null then
    return jsonb_build_object('outcome', refusal);
  end if;

  copy_id := jobs.copy_job(
    link.business_id, link.job_id, take_pass.business,
    customers.make_passed(take_pass.business, facts -> 'customer' ->> 'name', facts -> 'customer' ->> 'phone'),
    auth.uid());
  perform platform.act_as(link.tech_id);
  insert into dispatch.passes (business_id, job_id, to_business_id, to_job_id, tech_id, link_id)
  values (link.business_id, link.job_id, take_pass.business, copy_id, link.tech_id, link.id);
  perform platform.stop_acting();
  return dispatch.taken_pass(take_pass.business, copy_id);
end
$$;

revoke all on function
  jobs.is_copy(uuid, uuid), jobs.refuse_copy(uuid, uuid), jobs.copy_is_open(uuid), jobs.guard_copy(),
  jobs.start_copying(uuid), jobs.stop_copying(),
  jobs.guard_copy_place(), jobs.guard_copy_papers(), jobs.number_of(uuid, uuid),
  jobs.copy_job(uuid, uuid, uuid, uuid, uuid), identity.hold_live_business(uuid),
  identity.hold_partner(uuid, uuid), identity.set_partner(uuid, uuid, uuid),
  customers.make_passed(uuid, text, text), dispatch.pass_of_code(bytea),
  dispatch.make_pass_code(bytea, bytea, bytea), dispatch.look_at_pass(bytea),
  dispatch.taken_pass(uuid, uuid), dispatch.take_pass(uuid, bytea)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.make_pass_code(bytea, bytea, bytea) to jovi_api;
grant execute on function dispatch.look_at_pass(bytea) to jovi_api;
grant execute on function dispatch.taken_pass(uuid, uuid) to jovi_api;
grant execute on function dispatch.take_pass(uuid, bytea) to jovi_api;
