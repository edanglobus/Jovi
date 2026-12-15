-- B25: the customers list and the customer card (F8). Functions only, no table change.
-- Spec: agent-os/specs/2026-12-15-0157-customer-history

-- Door for customers: what each customer paid, the sum of their live done jobs in one business
-- (never across businesses, ADR 0010). Customers with no done job are left out. Reads through
-- jobs_customer_start. Not a definer and granted to no one: only definer functions
-- (customers.search) call it, as jobs.search_jobs calls customers.search_ids.
create function jobs.customer_spent(business uuid, ids uuid[])
returns table (customer_id uuid, spent_cents bigint)
language sql stable set search_path = '' as $$
  select j.customer_id, sum(j.amount_cents)::bigint
    from jobs.jobs j
   where j.customer_id = any (customer_spent.ids) and j.business_id = customer_spent.business
     and j.deleted_at is null and j.status = 'done'
   group by j.customer_id
$$;

-- The customers list, run as the caller. Businesses: the caller's live ones with customer.view,
-- or only `business` (42501 without customer.view there, live). `term` matches the name or the
-- last address (any case, % and _ as text); `digits` (the API sends it only for 4 or more digits)
-- matches the phone. Erased customers (B59) never show. Answers {items: up to page_size
-- customers after (after_created, after_id), newest first, each with spent_cents of its own
-- business; total: every matching customer, over every page}.
create function customers.search(
  business uuid, term text, digits text, after_created timestamptz, after_id uuid,
  page_size integer
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
            or c.name ilike pattern or c.last_address ilike pattern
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
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'name', p.name, 'phone', p.phone,
                'past_job_count', p.job_count,
                'spent_cents', coalesce((select s.spent_cents from spent s
                                          where s.business_id = p.business_id
                                            and s.customer_id = p.id), 0),
                'created_at', p.created_at)
              order by p.created_at desc, p.id desc), '[]') from page p),
    'total', (select count(*) from matched))
    into answer;
  return answer;
end
$$;

-- One customer for the card, run as the caller: needs customer.view in `business`, live.
-- Answers {outcome: found, ...customers.answer} or {outcome: not_found} (erased included).
create function customers.by_id(business uuid, customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(by_id.business, 'customer.view') then
    raise exception 'only someone who sees customers can open one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.id = by_id.customer and c.business_id = by_id.business and c.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved);
end
$$;

revoke execute on function jobs.customer_spent(uuid, uuid[]),
  customers.search(uuid, text, text, timestamptz, uuid, integer), customers.by_id(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function customers.search(uuid, text, text, timestamptz, uuid, integer),
  customers.by_id(uuid, uuid) to jovi_api;
