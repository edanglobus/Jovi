-- B138: the tech's "My schedule", their own taken jobs across their businesses. Function only.
-- Spec: agent-os/specs/2026-12-15-0025-my-schedule

-- The caller's taken jobs (accepted, on the way, arrived) starting in `days` days from
-- `from_day`, each day by that job's business time zone; null from_day = each business's today.
-- Businesses: where the caller holds job.update_status now (live, active membership: the rule
-- jobs.search_jobs uses for own jobs), even with no job, by name. Address only, no customer,
-- phone or money. Reads through jobs_business_tech_start.
create function jobs.my_schedule(from_day date, days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  answer jsonb;
begin
  if my_schedule.days is null or my_schedule.days not between 1 and 7 then
    raise exception 'days is 1 to 7' using errcode = 'invalid_parameter_value';
  end if;

  with biz as (
    select b.id, identity.business_name(b.id) as name, b.zone,
           coalesce(my_schedule.from_day, (now() at time zone b.zone)::date) as first_day,
           (now() at time zone b.zone)::date as today
      from (select x.id, identity.business_time_zone(x.id) as zone
              from unnest(platform.my_business_ids_with('job.update_status')) x(id)) b
  ),
  found as (
    select j.id, j.business_id, j.status, j.urgent, j.address, j.scheduled_at,
           t.name as type_name, t.icon, t.duration_minutes,
           jobs.job_start(j.scheduled_at, j.created_at) as starts, biz.zone
      from biz
      join jobs.jobs j
        on j.business_id = biz.id and j.tech_id = me and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived')
       and jobs.job_start(j.scheduled_at, j.created_at) >= biz.first_day::timestamp at time zone biz.zone
       and jobs.job_start(j.scheduled_at, j.created_at)
           < (biz.first_day + my_schedule.days)::timestamp at time zone biz.zone
      -- Inner join is safe: job_type_id is NOT NULL with a foreign key, so every job has a type.
      join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
  )
  select jsonb_build_object(
    'businesses', (select coalesce(jsonb_agg(jsonb_build_object(
                            'id', biz.id, 'name', coalesce(biz.name, ''), 'time_zone', biz.zone,
                            'today', biz.today) order by biz.name, biz.id), '[]')
                     from biz),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object(
                      'id', f.id, 'business_id', f.business_id, 'status', f.status,
                      'urgent', f.urgent,
                      'job_type', jsonb_build_object('name', f.type_name, 'icon', f.icon),
                      'address', f.address, 'start', f.starts, 'scheduled_at', f.scheduled_at,
                      'minutes', f.duration_minutes, 'day', (f.starts at time zone f.zone)::date)
                    order by f.starts, f.id), '[]')
               from found f))
    into answer;
  return answer;
end
$$;

revoke execute on function jobs.my_schedule(date, integer)
  from public, anon, authenticated, service_role;
grant execute on function jobs.my_schedule(date, integer) to jovi_api;
