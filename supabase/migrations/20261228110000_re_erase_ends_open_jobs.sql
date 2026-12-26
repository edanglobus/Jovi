-- A restored copy can hold a job that was open before its customer was erased. The replay of the
-- erase now ends it: live, an erased customer never has an open job (B742).
-- Way back: customers.re_erase as in 20261225230000.
-- Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
set local lock_timeout = '5s';

-- Door for customers: cancels each open job (as jobs.customer_has_open_job says) of one customer and
-- answers how many. The same trail as jobs.cancel_job, but by no one, closed at the erase, and nobody
-- is told. Jobs lock in id order, each before its offers. Granted to no one.
create function jobs.end_open_jobs(business uuid, customer uuid, at timestamptz) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  job_id uuid;
  ended integer := 0;
begin
  for job_id in
    select j.id from jobs.jobs j
     where j.business_id = end_open_jobs.business
       and j.customer_id = end_open_jobs.customer
       and j.deleted_at is null
       and j.status not in ('done', 'canceled')
     order by j.id
       for update
  loop
    update jobs.jobs j set status = 'canceled', closed_at = end_open_jobs.at
     where j.id = job_id;
    perform dispatch.cancel_offers(job_id);
    ended := ended + 1;
  end loop;
  return ended;
end
$$;

-- As in 20261225230000, but it ends the open jobs first. True also when it only ended a job.
create or replace function customers.re_erase(business uuid, customer uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  ended integer;
  changed boolean;
begin
  perform 1 from customers.customers c
   where c.id = re_erase.customer and c.business_id = re_erase.business
     for update;
  if not found then
    return false;
  end if;
  ended := jobs.end_open_jobs(re_erase.business, re_erase.customer, re_erase.at);
  update customers.customers c
     set phone = null, name = null, last_address = null, email = null, company = null, properties = '[]',
         deleted_at = coalesce(c.deleted_at, re_erase.at)
   where c.id = re_erase.customer and c.business_id = re_erase.business
     and ((c.phone, c.name, c.email, c.last_address, c.company)
            is distinct from (null, null, null, null, null) or c.properties <> '[]');
  changed := found or ended > 0;
  perform jobs.erase_customer_details(re_erase.business, re_erase.customer);
  perform documents.erase_customer_details(re_erase.business, re_erase.customer);
  perform platform.forget_answers(re_erase.business,
                                  jobs.customer_job_ids(re_erase.business, re_erase.customer) || re_erase.customer);
  return changed;
end
$$;

revoke execute on function jobs.end_open_jobs(uuid, uuid, timestamptz),
  customers.re_erase(uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
