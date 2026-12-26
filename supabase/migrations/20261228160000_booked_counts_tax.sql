-- B800: Booked today counts a done job with its tax, as revenue_cents and the Jobs total do. Open jobs
-- stay at the quote before tax. Same arguments, so the grants stay. No rows change.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b800.md

-- As 20261226020000, with the tax in booked_cents.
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
                 'booked_cents', coalesce(sum(case when j.status = 'done' then j.amount_cents + coalesce(j.tax_cents, 0)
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
