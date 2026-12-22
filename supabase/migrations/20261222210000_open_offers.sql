-- B376: a tech's own open offers in one list, and how many jobs each tech has that day.
-- Spec: agent-os/specs/2026-12-22-1805-open-offers

-- Door for dispatch (a module reads only its own tables): what an offer may tell about its job.
-- No row lock, unlike jobs.dispatch_view: only for reads. Null when there is no live job.
create function jobs.offer_job(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('urgent', j.urgent, 'scheduled_at', j.scheduled_at,
    'job_type', jsonb_build_object('name', t.name, 'icon', t.icon))
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.id = offer_job.job and j.business_id = offer_job.business and j.deleted_at is null
$$;

-- One offer as its tech sees it, for the page and the list. Never the address, notes, custom
-- fields, price or customer. The area only while the offer is open (B209).
create function dispatch.offer_card(mine dispatch.job_offers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'job_id', mine.job_id, 'business_id', mine.business_id, 'job_type', j.seen -> 'job_type',
           'urgent', j.seen -> 'urgent', 'scheduled_at', j.seen -> 'scheduled_at',
           'sent_at', mine.sent_at, 'state', coalesce(mine.answer, 'open'),
           'area', coalesce(p.place ->> 'city', p.place ->> 'postal_code'))
    from (select jobs.offer_job(mine.business_id, mine.job_id) as seen) j
    cross join (select case when mine.answer is null
                            then jobs.offer_place(mine.business_id, mine.job_id) end as place) p
   where j.seen is not null
$$;

-- As 20261215231000, built by offer_card and with no lock on the job.
create or replace function dispatch.offer_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  card jsonb;
begin
  if not platform.can(offer_view.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  select dispatch.offer_card(o) into card from dispatch.job_offers o
   where o.job_id = offer_view.job and o.business_id = offer_view.business and o.tech_id = auth.uid();
  if card is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'offer', card);
end
$$;

-- The caller's offers still waiting for an answer, newest sent first, across every business where
-- they may accept jobs now (ADR 0010).
create function dispatch.my_open_offers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(c.card order by c.sent_at desc, c.job_id), '[]')
    from (select o.sent_at, o.job_id, dispatch.offer_card(o) as card
            from dispatch.job_offers o
           where o.tech_id = auth.uid() and o.answer is null
             and o.business_id = any ((select platform.my_business_ids_with('job.accept'))::uuid[])) c
   where c.card is not null
$$;

revoke execute on function jobs.offer_job(uuid, uuid), dispatch.offer_card(dispatch.job_offers),
  dispatch.my_open_offers() from public, anon, authenticated, service_role;
grant execute on function dispatch.my_open_offers() to jovi_api;

-- As 20261219190000, plus jobs_that_day per tech.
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
         jobs.job_start(j.scheduled_at, j.created_at) + make_interval(mins => j.duration_minutes),
         j.tech_id
    into this_start, this_end, holder
    from jobs.jobs j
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
           jobs.job_start(o.scheduled_at, o.created_at) + make_interval(mins => o.duration_minutes) as ends
      from jobs.jobs o
     where o.business_id = free_techs.business and o.id <> free_techs.job and o.deleted_at is null
       and o.status in ('accepted', 'on_the_way', 'arrived')
       and o.tech_id in (select id from techs)
  ),
  -- Jobs each tech holds or closed that business day, the asked one too (B376).
  day_jobs as (
    select d.tech_id, count(*)::integer as jobs
      from jobs.jobs d
     where d.business_id = free_techs.business and d.deleted_at is null
       and d.status in ('accepted', 'on_the_way', 'arrived', 'done')
       and jobs.job_start(d.scheduled_at, d.created_at) >= day_start
       and jobs.job_start(d.scheduled_at, d.created_at) < day_end
     group by d.tech_id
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
           'free_from', a.free_from, 'free_until', a.free_until,
           'jobs_that_day', coalesce(d.jobs, 0), 'clashes', a.clashes)
         order by jsonb_array_length(a.clashes) > 0, a.overlap_minutes, a.name, a.id), '[]')
    into found
    from answered a
    left join day_jobs d on d.tech_id = a.id;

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
