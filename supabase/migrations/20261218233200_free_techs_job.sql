-- B228: the free techs answer carries the assign drawer's header `job` (number, customer name
-- with customer.view, quoted price, open offers). Function only, no table change.
-- Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header

-- As 20261215030000_free_techs.sql, plus `job`. Needs job.assign, checked live.
create or replace function jobs.free_techs(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  this_start timestamptz;
  this_end timestamptz;
  holder uuid;
  day_start timestamptz;
  day_end timestamptz;
  found jsonb;
  header jsonb;
begin
  if not platform.can(free_techs.business, 'job.assign') then
    raise exception 'only someone who can assign jobs asks who is free'
      using errcode = 'insufficient_privilege';
  end if;
  select jobs.job_start(j.scheduled_at, j.created_at),
         jobs.job_start(j.scheduled_at, j.created_at) + make_interval(mins => t.duration_minutes),
         j.tech_id
    into this_start, this_end, holder
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.id = free_techs.job and j.business_id = free_techs.business and j.deleted_at is null;
  if this_start is null then
    return null;
  end if;
  zone := identity.business_time_zone(free_techs.business);
  day_start := (this_start at time zone zone)::date::timestamp at time zone zone;
  day_end := ((this_start at time zone zone)::date + 1)::timestamp at time zone zone;

  with techs as (
    select ids.id, coalesce(identity.member_name(free_techs.business, ids.id), '') as name,
           ids.id is not distinct from holder as current
      from (select unnest(identity.accepter_ids(free_techs.business))
            union
            select holder where holder is not null) ids(id)
  ),
  -- The tech's other jobs that count for overlap (the tech_busy_job_ids rule). No time bound:
  -- fine at pilot size.
  counted as (
    select o.id, o.tech_id, jobs.job_start(o.scheduled_at, o.created_at) as starts,
           jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => ot.duration_minutes) as ends
      from jobs.jobs o
      join jobs.job_types ot on ot.business_id = o.business_id and ot.id = o.job_type_id
     where o.business_id = free_techs.business and o.id <> free_techs.job and o.deleted_at is null
       and o.status in ('accepted', 'on_the_way', 'arrived')
       and o.tech_id in (select id from techs)
  ),
  -- Clash minutes and overlap_minutes both round up to whole minutes. free_from/free_until look
  -- only at jobs that start this business day, so a job from the day before is missed (known edge).
  answered as (
    select t.id, t.name, t.current, c.clashes,
           (select coalesce(ceil(sum(extract(epoch from upper(r) - lower(r))) / 60), 0)::integer
              from unnest((select range_agg(tstzrange(greatest(k.starts, this_start), least(k.ends, this_end)))
                             from counted k where k.id = any (c.ids))) r) as overlap_minutes,
           (select max(k.ends) from counted k
             where k.tech_id = t.id and k.starts >= day_start and k.starts < day_end
               and k.ends <= this_start) as free_from,
           (select min(k.starts) from counted k
             where k.tech_id = t.id and k.starts >= day_start and k.starts < day_end
               and k.starts > this_start) as free_until
      from techs t
      cross join lateral (
        select b.ids,
               coalesce((select jsonb_agg(jsonb_build_object('job_id', k.id, 'start', k.starts,
                                                             'minutes', ceil(extract(epoch from k.ends - k.starts) / 60)::integer)
                                          order by x.o)
                           from unnest(b.ids) with ordinality x(id, o)
                           join counted k on k.id = x.id), '[]') as clashes
          from (select jobs.tech_busy_job_ids(free_techs.business, t.id, free_techs.job) as ids) b
      ) c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'name', a.name, 'current', a.current, 'overlap_minutes', a.overlap_minutes,
           'free_from', a.free_from, 'free_until', a.free_until, 'clashes', a.clashes)
         order by jsonb_array_length(a.clashes) > 0, a.overlap_minutes, a.name, a.id), '[]')
    into found
    from answered a;

  -- The drawer's header: the jobs.board_row rules (B121), so the board and the drawer agree.
  select jsonb_build_object(
           'number', j.number,
           'customer_name', case when platform.can(j.business_id, 'customer.view')
                                 then customers.contact_by_id(j.business_id, j.customer_id) ->> 'name' end,
           'quoted_price_cents', j.quoted_price_cents,
           'offered_to', case when j.status = 'offered'
                              then cardinality(dispatch.open_offer_tech_ids(j.business_id, j.id))
                              else 0 end)
    into header
    from jobs.jobs j
   where j.id = free_techs.job and j.business_id = free_techs.business;

  return jsonb_build_object(
    'job_id', free_techs.job,
    'job', header,
    'time_zone', zone,
    'start', this_start,
    'minutes', extract(epoch from this_end - this_start)::integer / 60,
    'techs', found);
end
$$;

revoke execute on function jobs.free_techs(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.free_techs(uuid, uuid) to jovi_api;
