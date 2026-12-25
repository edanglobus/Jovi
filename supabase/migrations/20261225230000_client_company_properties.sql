-- A client can be a company and have several properties (B620).
-- Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties

-- Adding the columns takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- The properties are one list on the client, not a table: they are read and saved whole with the
-- client, and a job keeps its own copy of the address. 20261225230100 validates the checks.
alter table customers.customers
  add column company text,
  add column properties jsonb not null default '[]',
  add constraint customers_company_check
    check (length(btrim(company)) between 1 and 80) not valid,
  add constraint customers_properties_check
    check (jsonb_typeof(properties) = 'array' and jsonb_array_length(properties) <= 100) not valid;

insert into audit.columns (table_name, column_name, personal) values
  ('customers.customers', 'company', true), ('customers.customers', 'properties', true);

-- As before, with the company and the properties.
CREATE OR REPLACE FUNCTION customers.answer(saved customers.customers)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'phone', saved.phone, 'name', saved.name, 'last_address', saved.last_address,
    'job_count', saved.job_count, 'email', saved.email,
    'company', saved.company, 'properties', saved.properties)
$function$;

-- A client with only a company goes by it on jobs, invoices and estimates.
CREATE OR REPLACE FUNCTION customers.contact_by_id(business uuid, customer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('name', coalesce(c.name, c.company), 'phone', c.phone) from customers.customers c
   where c.id = contact_by_id.customer and c.business_id = contact_by_id.business
     and c.deleted_at is null
$function$;

CREATE OR REPLACE FUNCTION customers.contacts_of(business uuid, ids uuid[])
 RETURNS TABLE(id uuid, name text, phone text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select c.id, coalesce(c.name, c.company), c.phone
    from customers.customers c
   where c.business_id = contacts_of.business and c.id = any (contacts_of.ids) and c.deleted_at is null
$function$;

create or replace function customers.name_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(c.name, c.company) from customers.customers c
   where c.id = name_of.customer and c.business_id = name_of.business and c.deleted_at is null
$$;

-- The person's own name. The estimate email ("Hi Maria,") and the receipt ("Maria G.") shorten it, and
-- a company cut that way reads wrong, so they go without one.
create function customers.person_name_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.name from customers.customers c
   where c.id = person_name_of.customer and c.business_id = person_name_of.business
     and c.deleted_at is null
$$;
revoke all on function customers.person_name_of(uuid, uuid) from public, anon, authenticated, service_role;

-- As 20261224080000, with the person's name.
create or replace function messaging.estimate_email(business uuid, estimate_id uuid, email_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(estimate_email.business);
  shown jsonb := identity.business_for_receipt(estimate_email.business);
  facts jsonb := jobs.estimate_for_customer(estimate_email.business, estimate_email.estimate_id);
  customer uuid := (facts ->> 'customerId')::uuid;
  claimed jsonb;
  email text;
begin
  if auth.uid() is not null then
    raise exception 'only the estimate listener reads the email' using errcode = 'insufficient_privilege';
  end if;
  if target is null or shown is null or facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if facts ->> 'status' <> 'sent' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_open');
  end if;
  claimed := jobs.claim_estimate_email(estimate_email.business, estimate_email.estimate_id,
                                       estimate_email.email_id);
  if not (claimed ->> 'newest')::boolean then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'newer_email');
  end if;
  email := claimed ->> 'email';
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'inbox', encode(messaging.email_hash(email), 'hex'),
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = estimate_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'logoId', files.current_logo(estimate_email.business),
    'timeZone', shown ->> 'timeZone',
    'number', facts -> 'number',
    'customerName', customers.person_name_of(estimate_email.business, customer),
    'title', facts ->> 'title',
    'jobAddress', facts ->> 'jobAddress',
    'totalCents', facts -> 'totalCents',
    'validUntil', facts -> 'validUntil');
end
$$;

-- As 20261221090000, with the person's name.
create or replace function messaging.receipt_page(business uuid, job uuid) returns jsonb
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
  -- Fails closed: a done job with no close time counts as expired. The only expiry check.
  if facts ->> 'closedAt' is null
     or now() > (facts ->> 'closedAt')::timestamptz + interval '7 days' then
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
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid),
    'logoId', files.current_logo(receipt_page.business));
end
$$;

-- As 20261223204000, with the company: the settlement export names them too.
create or replace function jobs.settled_rows(business uuid, ids uuid[])
returns table (id uuid, closed_at timestamptz, job_type text, amount_cents bigint, tech_id uuid,
               customer_name text)
language sql stable set search_path = '' as $$
  select j.id, j.closed_at, t.name, j.amount_cents, j.tech_id,
         case when jobs.sees_customer(j, (select platform.my_business_ids_with('customer.view')))
              then coalesce(c.name, c.company) end
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
    left join customers.customers c on c.id = j.customer_id and c.business_id = j.business_id
   where j.business_id = settled_rows.business and j.id = any (settled_rows.ids)
$$;

-- The search of jobs finds them by company too. A tech who may not see customers finds only the name
-- their own job shows, so a search never tells them more.
CREATE OR REPLACE FUNCTION customers.search_ids(business uuid, term text, digits text)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select c.id from customers.customers c
   where c.business_id = search_ids.business and c.deleted_at is null
     and ((search_ids.term is not null
           and (c.name ilike (select platform.like_contains(search_ids.term))
                or (c.company ilike (select platform.like_contains(search_ids.term))
                    and (c.name is null
                         or (select platform.can(search_ids.business, 'customer.view'))))))
       or (search_ids.digits is not null and c.phone like '%' || search_ids.digits || '%'))
$function$;

-- The customers list: finds by company and by any property.
CREATE OR REPLACE FUNCTION customers.search(business uuid, term text, digits text, after_created timestamp with time zone, after_id uuid, page_size integer)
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
     where c.business_id = any (targets) and c.deleted_at is null
       and (search.term is null
            or c.name ilike pattern or c.company ilike pattern or c.last_address ilike pattern
            or exists (select 1 from jsonb_array_elements(c.properties) p
                        where p ->> 'address' ilike pattern or p ->> 'label' ilike pattern)
            or (search.digits is not null and c.phone like platform.like_contains(search.digits)))
  ),
  page as (
    select m.* from matched m
     where search.after_created is null
        or (m.created_at, m.id) < (search.after_created, search.after_id)
     order by m.created_at desc, m.id desc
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
                'created_at', p.created_at)
              order by p.created_at desc, p.id desc), '[]') from page p),
    'total', (select count(*) from matched))
    into answer;
  return answer;
end
$function$;

-- As before, with the two new fields. The contract checks what is in the list.
CREATE OR REPLACE FUNCTION customers.edit(business uuid, customer uuid, changes jsonb)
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
   where x.business_id = edit.business and x.id = edit.customer and x.deleted_at is null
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

-- An erase takes them too.
CREATE OR REPLACE FUNCTION customers.erase(business uuid, customer uuid)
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

CREATE OR REPLACE FUNCTION customers.re_erase(business uuid, customer uuid, at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
     set phone = null, name = null, last_address = null, email = null, company = null, properties = '[]',
         deleted_at = coalesce(c.deleted_at, re_erase.at)
   where c.id = re_erase.customer and c.business_id = re_erase.business
     and ((c.phone, c.name, c.email, c.last_address, c.company)
            is distinct from (null, null, null, null, null) or c.properties <> '[]');
  changed := found;
  perform jobs.erase_customer_details(re_erase.business, re_erase.customer);
  perform documents.erase_customer_details(re_erase.business, re_erase.customer);
  perform platform.forget_answers(re_erase.business,
                                  jobs.customer_job_ids(re_erase.business, re_erase.customer) || re_erase.customer);
  return changed;
end
$function$;
