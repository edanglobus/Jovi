-- B105: the customers list shows each customer's last address and last job (web customers).
-- Spec: agent-os/specs/2026-12-15-0555-web-customers. Functions only, no table change.

-- Door for customers: each customer's newest live job in one business by start (any status,
-- deleted jobs left out), with its job type name. Customers with no live job are left out.
-- One index read per customer through jobs_customer_start. Not a definer and granted to no
-- one: only definer functions (customers.search) call it, as jobs.customer_spent.
create function jobs.customer_last_job(business uuid, ids uuid[])
returns table (customer_id uuid, start timestamptz, job_type text)
language sql stable set search_path = '' as $$
  select i.id, l.start, l.job_type
    from unnest(customer_last_job.ids) i(id),
         lateral (
           select jobs.job_start(j.scheduled_at, j.created_at) as start, t.name as job_type
             from jobs.jobs j
             join jobs.job_types t on t.id = j.job_type_id and t.business_id = j.business_id
            where j.customer_id = i.id and j.business_id = customer_last_job.business
              and j.deleted_at is null
            order by jobs.job_start(j.scheduled_at, j.created_at) desc, j.id desc
            limit 1
         ) l
$$;

-- Same as B25 (20261215053000_customer_history.sql), each item now with last_address and
-- last_job ({start, job_type} or null, from its own business). Same checks, order and total.
create or replace function customers.search(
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
  ),
  last_job as (
    select b.business_id, l.customer_id, l.start, l.job_type
      from (select distinct p.business_id from page p) b,
           lateral jobs.customer_last_job(b.business_id,
             array(select p.id from page p where p.business_id = b.business_id)) l
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'name', p.name, 'phone', p.phone,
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
$$;

revoke execute on function jobs.customer_last_job(uuid, uuid[])
  from public, anon, authenticated, service_role;
