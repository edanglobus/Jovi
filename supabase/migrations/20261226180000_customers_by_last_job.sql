-- The customers list by who was served last (B580).
-- Spec: agent-os/specs/2026-12-24-0910-customers-last-served. Functions only, no table change.

-- Door for customers: when each customer's newest live job starts, the `start` of
-- jobs.customer_last_job without the rest, so a whole list can be put in order. Customers with no live
-- job are left out. One index read per customer. Not a definer and granted
-- to no one: only definer functions (customers.search) call it.
create function jobs.customer_last_start(business uuid, ids uuid[])
returns table (customer_id uuid, start timestamptz)
language sql stable set search_path = '' as $$
  select i.id, l.start
    from (select identity.business_time_zone(customer_last_start.business) as zone offset 0) z,
         unnest(customer_last_start.ids) i(id),
         lateral (
           select max(jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)) as start
             from jobs.jobs j
            where j.customer_id = i.id and j.business_id = customer_last_start.business
              and j.deleted_at is null
         ) l
   where l.start is not null
$$;

revoke execute on function jobs.customer_last_start(uuid, uuid[])
  from public, anon, authenticated, service_role;

-- As 20261225230000, with by_last_job: the order is then the last job's start, and the time saved for a
-- customer without one. after_created is the `at` of the last row, in either order. Null (an app or an
-- API from before) keeps the last saved first. A new argument is another function, so the old one goes.
drop function customers.search(uuid, text, text, timestamptz, uuid, integer);
CREATE FUNCTION customers.search(business uuid, term text, digits text, after_created timestamptz, after_id uuid, page_size integer, by_last_job boolean DEFAULT null)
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

-- Every role first: Supabase's default privileges grant a new function to more than public.
revoke execute on function customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)
  from public, anon, authenticated, service_role;
grant execute on function customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)
  to jovi_api;
