-- B624: who is off on a job's day is not free, gets no offer, and says until when in every list of techs.
-- An owner can still assign them: they may have agreed on it.
-- Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off

-- Door of identity: the last day off of a person who is off on the business day of `at`, else null.
-- Granted to no one.
create function identity.off_until(business uuid, person uuid, at timestamptz) returns date
language sql stable set search_path = '' as $$
  select t.last_day from identity.time_off t
    join identity.businesses b on b.id = t.business_id
   where t.business_id = off_until.business and t.user_id = off_until.person
     and (off_until.at at time zone b.time_zone)::date between t.first_day and t.last_day
$$;

-- Door of jobs: when an open job can start. Its time may have passed with no tech on it: then it is now.
-- Granted to no one.
create function jobs.start_of(business uuid, job uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select greatest(jobs.job_start(j.scheduled_at, j.created_at), now()) from jobs.jobs j
   where j.business_id = start_of.business and j.id = start_of.job
$$;

revoke execute on function identity.off_until(uuid, uuid, timestamptz), jobs.start_of(uuid, uuid)
  from public, anon, authenticated, service_role;

-- As 20261224050000, with days off.
create or replace function dispatch.techs_free_at(business uuid, starts timestamptz, minutes integer) returns jsonb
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
             'is_free', f.is_free and o.last_day is null,
             'off_until', o.last_day,
             'free_until', case when f.is_free and o.last_day is null
                                then jobs.tech_next_start(techs_free_at.business, t.id, techs_free_at.starts) end,
             'takes_offers', case when sees_all then coalesce(a.available, true) end)
           order by t.id), '[]')
      from unnest(identity.accepter_ids(techs_free_at.business)) t(id)
     cross join lateral (
       select cardinality(jobs.tech_busy_job_ids_at(techs_free_at.business, t.id, no_job,
                                                    techs_free_at.starts, techs_free_at.minutes)) = 0 as is_free) f
     cross join lateral (
       select identity.off_until(techs_free_at.business, t.id, techs_free_at.starts) as last_day) o
      left join dispatch.availability a on a.business_id = techs_free_at.business and a.tech_id = t.id
     where t.id <> auth.uid());
end
$$;

-- As 20261222210000, with days off; who is off comes last.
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
           -- A job still open after its time is done now at the earliest.
           identity.off_until(free_techs.business, t.id, greatest(this_start, now())) as off_until,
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
           'jobs_that_day', coalesce(d.jobs, 0), 'clashes', a.clashes,
           'off_until', a.off_until)
         order by a.off_until is not null, jsonb_array_length(a.clashes) > 0, a.overlap_minutes, a.name, a.id), '[]')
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

-- As 20261223231000; who is off on the job's day takes no offers.
create or replace function dispatch.send_offers(business uuid, job uuid, techs uuid[], only_who text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  unavailable uuid[];
  targets uuid[];
  bad jsonb;
  skipped jsonb := '[]';
  sees_all boolean;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  if only_who not in ('free', 'taking_offers') then
    raise exception 'only_who must be free or taking_offers' using errcode = 'invalid_parameter_value';
  end if;
  current := jobs.dispatch_view(send_offers.business, send_offers.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;

  accepters := identity.accepter_ids(send_offers.business);
  -- A row of a tech who lost job.accept may stay; it is harmless, accepters filters them out.
  unavailable := array(select a.tech_id from dispatch.availability a
                        where a.business_id = send_offers.business and not a.available)
              || array(select t from unnest(accepters) t
                        where identity.off_until(send_offers.business, t,
                                jobs.start_of(send_offers.business, send_offers.job)) is not null);
  if only_who is not null then
    -- Who takes no offers is job.view_all's to read (B149). Someone the caller listed is told
    -- anyway, as the refusal without only_who tells it too.
    sees_all := platform.can(send_offers.business, 'job.view_all');
    with wanted as (
      select distinct t as tech_id from unnest(coalesce(techs, accepters)) t
       where techs is not null or t <> auth.uid()
    ), judged as (
      select w.tech_id, case
          when not (w.tech_id = any (accepters)) then 'not_a_tech'
          when o.answer <> 'taken' then 'answered'
          when only_who = 'free' and cardinality(jobs.tech_busy_job_ids(
                 send_offers.business, w.tech_id, send_offers.job)) > 0 then 'busy'
          when w.tech_id = any (unavailable) then 'unavailable'
        end as reason
        from wanted w
        left join dispatch.job_offers o on o.job_id = send_offers.job and o.tech_id = w.tech_id
    )
    select coalesce(array_agg(g.tech_id) filter (where g.reason is null), '{}'),
           coalesce(jsonb_agg(jsonb_build_object('tech_id', g.tech_id, 'reason', g.reason)
                              order by g.tech_id)
                    filter (where g.reason is not null
                              and (g.reason <> 'unavailable' or techs is not null or sees_all)), '[]')
      into targets, skipped
      from judged g;
  elsif techs is null then
    targets := array(select t from unnest(accepters) t
                      where t <> auth.uid() and not (t = any (unavailable)));
  else
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where not (t = any (accepters));
    if bad is not null then
      return jsonb_build_object('outcome', 'bad_techs', 'tech_ids', bad);
    end if;
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where t = any (unavailable);
    if bad is not null then
      return jsonb_build_object('outcome', 'unavailable', 'tech_ids', bad);
    end if;
    targets := array(select distinct t from unnest(techs) t);
  end if;
  if cardinality(targets) = 0 then
    return jsonb_build_object('outcome', 'no_techs');
  end if;

  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    select send_offers.business, send_offers.job, t, auth.uid() from unnest(targets) t
    on conflict (job_id, tech_id) do update
      set answer = null, answered_at = null, sent_at = clock_timestamp(), sent_by = excluded.sent_by
      where dispatch.job_offers.answer = 'taken'
         -- A listed tech who holds an open offer gets it again: a new sent_at makes
         -- messaging.notify_offers push once more (one notification per sending, B115).
         -- Not within 1 minute of the last sending, so Resend cannot push one tech again and
         -- again (B309). on conflict locks the row, so two resends at once push only once.
         or (send_offers.techs is not null and dispatch.job_offers.answer is null
             and dispatch.job_offers.sent_at <= clock_timestamp() - interval '1 minute');
  return jsonb_build_object('outcome', 'sent', 'job', jobs.mark_offered(send_offers.job),
    'offers', dispatch.offers_of(send_offers.job),
    'asked_tech_ids', (select coalesce(jsonb_agg(o.tech_id order by o.tech_id), '[]')
                         from dispatch.job_offers o
                        where o.job_id = send_offers.job and o.answer is null
                          and o.tech_id = any (targets)),
    'skipped', skipped);
end
$$;

-- As 20261225210000, with days off.
create or replace function jobs.today_at(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' set jit = off as $$
declare
  zone text := identity.business_time_zone(today_at.business);
  day date := (today_at.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
  days_to_settle integer :=
    (identity.settle_up_weekday(today_at.business) - extract(dow from day)::integer + 7) % 7;
  see_phones boolean := platform.can(today_at.business, 'team.manage');
  -- Both, as ledger.balances and ledger.fix_requests_page ask. Without one the rest still shows.
  see_balances boolean := platform.can(today_at.business, 'balance.view_own')
    and platform.can(today_at.business, 'balance.view_all');
  owed jsonb := '[]';
  answer jsonb;
begin
  -- Read once: the rows and the total both use it.
  if see_balances then
    select coalesce(jsonb_agg(to_jsonb(b)), '[]') into owed
      from ledger.open_balances(today_at.business) b;
  end if;

  with open_jobs as materialized (
    select j as job, s.start,
           jobs.needs_you(j.status, s.start, j.status_changed_at, today_at.at, day_start) as reason
      from jobs.jobs j
      cross join lateral (select jobs.job_start(j.scheduled_at, j.created_at) as start) s
     where j.business_id = today_at.business and j.deleted_at is null
       and j.status not in ('done', 'canceled')
  ),
  not_closed as (
    select count(*)::integer as jobs, min(o.start) as since,
           (array_agg(o.job order by o.start, (o.job).id))[1] as job,
           case when count(distinct (o.job).tech_id) = 1 then min((o.job).tech_id::text)::uuid end as tech_id
      from open_jobs o where o.reason = 'not_closed'
    having count(*) > 0
  ),
  needs as (
    select case o.reason when 'late' then 0 else 1 end as place, o.start as sort_at, null::text as sort_name,
           (o.job).id as id, o.job, jsonb_build_object('reason', o.reason) as more
      from open_jobs o where o.reason in ('late', 'no_tech')
    union all
    select 2, n.since, null, (n.job).id, n.job, jsonb_build_object(
             'reason', 'not_closed', 'jobs', n.jobs, 'since_day', (n.since at time zone zone)::date,
             'tech_name', identity.member_name(today_at.business, n.tech_id))
      from not_closed n
    union all
    select 3, q.asked_at, null, q.id, j, jsonb_build_object(
             'reason', 'question', 'tech_name', q.tech_name, 'asked_at', q.asked_at)
      from ledger.open_questions(today_at.business) q
      join jobs.jobs j on j.business_id = today_at.business and j.id = q.job_id and j.deleted_at is null
     where see_balances
    union all
    select 4, null, b ->> 'tech_name', (b ->> 'tech_id')::uuid, null, b || '{"reason": "balance"}'
      from jsonb_array_elements(owed) b
     where days_to_settle = 0
  ),
  listed as (
    select n.* from needs n order by n.place, n.sort_at, n.sort_name, n.id limit 50
  ),
  techs as (
    select ids.id, identity.member_name(today_at.business, ids.id) as name,
           identity.off_until(today_at.business, ids.id, today_at.at) as off_until
      from unnest(identity.accepter_ids(today_at.business)) ids(id)
  ),
  -- The job a tech last set off to or reached today, else today's first accepted job whose start
  -- has passed. One left open from an earlier day only needs closing: the tech is not there.
  at_work as (
    select distinct on ((o.job).tech_id) (o.job).tech_id as tech_id, o.job, o.start
      from open_jobs o
     where ((o.job).status in ('on_the_way', 'arrived')
            and greatest(o.start, (o.job).status_changed_at) >= day_start)
        or ((o.job).status = 'accepted' and o.start >= day_start and o.start <= today_at.at)
     order by (o.job).tech_id, (o.job).status = 'accepted',
              case when (o.job).status <> 'accepted' then (o.job).status_changed_at end desc,
              o.start, (o.job).id
  ),
  next_up as (
    select (o.job).tech_id as tech_id, min(o.start) as start from open_jobs o
     where (o.job).status = 'accepted' and o.start > today_at.at and o.start < day_end
     group by 1
  )
  select jsonb_build_object(
    'needs_you', (select coalesce(jsonb_agg(
        l.more
        || case when (l.job).id is null then '{}' else
             jsonb_build_object('job', jobs.board_row(l.job)) end
        || case when l.place = 0 then jsonb_build_object(
             'late_since', jobs.late_since((l.job).status, l.sort_at, (l.job).status_changed_at,
                                           today_at.at),
             'tech_phone', case when see_phones
               then identity.member_phone(today_at.business, (l.job).tech_id) end) else '{}' end
        order by l.place, l.sort_at, l.sort_name, l.id), '[]') from listed l),
    'needs_you_count', (select count(*) from needs),
    'techs', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', t.id, 'name', t.name,
                 'phone', case when see_phones then identity.member_phone(today_at.business, t.id) end,
                 'available', dispatch.is_available(today_at.business, t.id) and t.off_until is null,
                 'off_until', t.off_until,
                 'now', case when w.tech_id is not null
                   then jsonb_build_object('job', jobs.board_row(w.job), 'start', w.start) end,
                 'free_until', case when w.tech_id is null then n.start end)
               order by t.name, t.id), '[]')
                from techs t
                left join at_work w on w.tech_id = t.id
                left join next_up n on n.tech_id = t.id),
    'totals', (select jsonb_build_object(
                 'jobs', count(*),
                 'done', count(*) filter (where j.status = 'done'),
                 'in_progress', count(*) filter (where j.status in ('on_the_way', 'arrived')),
                 'booked_cents', coalesce(sum(case when j.status = 'done' then j.amount_cents
                                                   else j.quoted_price_cents end), 0),
                 'techs_owe_cents', case when see_balances then
                   (select coalesce(sum(-(b ->> 'balance_cents')::bigint), 0)
                      from jsonb_array_elements(owed) b where (b ->> 'balance_cents')::bigint < 0) end)
                 from jobs.jobs j
                where j.business_id = today_at.business and j.deleted_at is null
                  and j.status <> 'canceled'
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) >= day_start
                  and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) < day_end),
    'settle_up_on', day + days_to_settle)
    into answer;
  return answer;
end
$$;
