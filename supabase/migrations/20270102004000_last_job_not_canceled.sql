-- A canceled job is not a customer's last job (B891): nobody served them. The list shows and orders by the
-- newest job that was not canceled. Functions only, both keep their arguments and grants.
-- Spec: agent-os/specs/2026-12-27-1800-qa-round

-- Newest before this: 20261225210000.
create or replace function jobs.customer_last_job(business uuid, ids uuid[])
returns table (customer_id uuid, start timestamptz, job_type text)
language sql stable set search_path = '' as $$
  select i.id, l.start, l.job_type
    from (select identity.business_time_zone(customer_last_job.business) as zone offset 0) z,
         unnest(customer_last_job.ids) i(id),
         lateral (
           select s.start, t.name as job_type
             from jobs.jobs j
             join jobs.job_types t on t.id = j.job_type_id and t.business_id = j.business_id
             cross join lateral (select jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)) s(start)
            where j.customer_id = i.id and j.business_id = customer_last_job.business
              and j.deleted_at is null and j.status <> 'canceled'
            order by s.start desc, j.id desc
            limit 1
         ) l
$$;

-- Newest before this: 20261226180000. The `start` of the one above, for the order of a whole list.
create or replace function jobs.customer_last_start(business uuid, ids uuid[])
returns table (customer_id uuid, start timestamptz)
language sql stable set search_path = '' as $$
  select i.id, l.start
    from (select identity.business_time_zone(customer_last_start.business) as zone offset 0) z,
         unnest(customer_last_start.ids) i(id),
         lateral (
           select max(jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, z.zone)) as start
             from jobs.jobs j
            where j.customer_id = i.id and j.business_id = customer_last_start.business
              and j.deleted_at is null and j.status <> 'canceled'
         ) l
   where l.start is not null
$$;
