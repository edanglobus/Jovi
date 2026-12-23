-- B499: who is free at a time before the job exists, for New job. Functions only, no table change.
-- Spec: agent-os/specs/2026-12-23-2115-who-is-free-later

-- The tech's next taken job after `starts` on the same business day; null when none. The free_until
-- rule of jobs.free_techs, which keeps its own copy (tests/techs_free_at.sql holds the two equal).
create function jobs.tech_next_start(business uuid, tech uuid, starts timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select min(jobs.job_start(o.scheduled_at, o.created_at))
    from jobs.jobs o
   cross join (select identity.business_time_zone(tech_next_start.business) as name) zone
   where o.business_id = tech_next_start.business and o.tech_id = tech_next_start.tech
     and o.deleted_at is null and o.status in ('accepted', 'on_the_way', 'arrived')
     and jobs.job_start(o.scheduled_at, o.created_at) > tech_next_start.starts
     and jobs.job_start(o.scheduled_at, o.created_at)
         < ((tech_next_start.starts at time zone zone.name)::date + 1)::timestamp at time zone zone.name
$$;

revoke execute on function jobs.tech_next_start(uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role;

-- Everyone else who can take jobs: [{tech_id, is_free, free_until, takes_offers}] by tech_id. Needs
-- job.assign, checked live (42501, also for a business the caller is not in). It decides nothing:
-- send_offers and assign_job check again on the saved job.
create function dispatch.techs_free_at(business uuid, starts timestamptz, minutes integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  -- No job yet. Never null: the overlap rule compares ids, and null would make every tech look free.
  no_job constant uuid := '00000000-0000-0000-0000-000000000000';
  sees_all boolean;
begin
  if not platform.can(techs_free_at.business, 'job.assign') then
    raise exception 'only someone who can assign jobs asks who is free'
      using errcode = 'insufficient_privilege';
  end if;
  -- Who takes no offers is job.view_all's to read (B149).
  sees_all := platform.can(techs_free_at.business, 'job.view_all');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'tech_id', t.id,
             'is_free', f.is_free,
             'free_until', case when f.is_free
                                then jobs.tech_next_start(techs_free_at.business, t.id, techs_free_at.starts) end,
             'takes_offers', case when sees_all then coalesce(a.available, true) end)
           order by t.id), '[]')
      from unnest(identity.accepter_ids(techs_free_at.business)) t(id)
     cross join lateral (
       select cardinality(jobs.tech_busy_job_ids_at(techs_free_at.business, t.id, no_job,
                                                    techs_free_at.starts, techs_free_at.minutes)) = 0 as is_free) f
      left join dispatch.availability a on a.business_id = techs_free_at.business and a.tech_id = t.id
     where t.id <> auth.uid());
end
$$;

revoke execute on function dispatch.techs_free_at(uuid, timestamptz, integer)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.techs_free_at(uuid, timestamptz, integer) to jovi_api;
