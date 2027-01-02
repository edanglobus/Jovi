-- B1024: a job's length is said only when somebody set one. The app compares it with the usual length of its job
-- type, so it needs both. Spec: agent-os/specs/2027-01-02-0805-length-only-when-set

-- The usual length of the caller's own active job. Null for any other job, as jobs.own_step_times.
create function jobs.own_usual_length(business uuid, job uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select t.duration_minutes
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.id = own_usual_length.job and j.business_id = own_usual_length.business
     and j.deleted_at is null and j.tech_id = (select auth.uid())
     and j.status in ('accepted', 'on_the_way', 'arrived')
     and platform.can(own_usual_length.business, 'job.update_status');
$$;

revoke execute on function jobs.own_usual_length(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.own_usual_length(uuid, uuid) to jovi_api;

-- As 20261227120000, and the usual length.
create or replace function dispatch.link_facts(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('job_type', t.name, 'city', p.city, 'postal_code', p.postal_code,
                            'starts_at', j.scheduled_at, 'duration_minutes', j.duration_minutes,
                            'usual_minutes', t.duration_minutes,
                            'time_zone', identity.business_time_zone(j.business_id))
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
   where j.business_id = link_facts.business and j.id = link_facts.job and j.deleted_at is null
$$;
