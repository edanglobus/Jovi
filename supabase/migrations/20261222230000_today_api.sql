-- B375: the owner's Today: what needs them, each tech now, and the day in one line.
-- Spec: agent-os/specs/2026-12-22-1807-today-api
-- Functions only. jobs.board keeps every field it had.

-- Door for jobs: the weekday the owner squares up with techs (B195), 0 Sunday to 6.
create function identity.settle_up_weekday(business uuid) returns integer
language sql stable set search_path = '' as $$
  select b.settle_up_weekday::integer from identity.businesses b where b.id = settle_up_weekday.business
$$;

-- Door for jobs: each tech whose balance is not zero, with the jobs not settled yet and the last
-- settle-up. The same balance as ledger.balances, in one pass over the entries: the owner's home
-- reads it on every load. The caller checks the right to it.
create function ledger.open_balances(business uuid) returns table (
  tech_id uuid, tech_name text, balance_cents bigint, jobs integer, settled_at timestamptz
)
language sql stable set search_path = '' as $$
  select e.tech_id, identity.member_name(open_balances.business, e.tech_id), sum(e.cents)::bigint,
         count(distinct e.job_id)::integer,
         (select max(s.closed_at) from ledger.settlements s
           where s.business_id = open_balances.business and s.tech_id = e.tech_id)
    from ledger.entries e
   where e.business_id = open_balances.business
     and not exists (select 1 from ledger.settlement_entries se
                      where se.business_id = open_balances.business and se.entry_id = e.id)
   group by e.tech_id
  having sum(e.cents) <> 0
$$;

-- Door for jobs: techs' asks on a line that wait for the owner. The caller checks the right to
-- them, as ledger.fix_requests_page does.
create function ledger.open_questions(business uuid) returns table (
  id uuid, job_id uuid, tech_name text, asked_at timestamptz
)
language sql stable set search_path = '' as $$
  select f.id, f.job_id, identity.member_name(f.business_id, f.tech_id), f.created_at
    from ledger.fix_requests f
   where f.business_id = open_questions.business and f.deleted_at is null and f.answered_at is null
$$;

-- Today at a moment. Granted to no one: jobs.board checks job.view_all. When a job needs the
-- owner is jobs.needs_you, as in the Jobs table; `place` is the order of todayReasons
-- (@jovi/shared). Rows are built only for the first 50.
create function jobs.today_at(business uuid, at timestamptz) returns jsonb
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
    select ids.id, identity.member_name(today_at.business, ids.id) as name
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
                 'available', dispatch.is_available(today_at.business, t.id),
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
                  and jobs.job_start(j.scheduled_at, j.created_at) >= day_start
                  and jobs.job_start(j.scheduled_at, j.created_at) < day_end),
    'settle_up_on', day + days_to_settle)
    into answer;
  return answer;
end
$$;

-- Door for jobs: whether a tech takes jobs now (B75). No row means yes, as in send_offers.
create function dispatch.is_available(business uuid, tech uuid) returns boolean
language sql stable set search_path = '' as $$
  select not exists (select 1 from dispatch.availability a
                      where a.business_id = is_available.business and a.tech_id = is_available.tech
                        and not a.available)
$$;

-- As 20261214172000, plus Today.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.board_at(board.business, now()) || jobs.today_at(board.business, now());
end
$$;

revoke execute on function identity.settle_up_weekday(uuid), ledger.open_balances(uuid),
  ledger.open_questions(uuid), dispatch.is_available(uuid, uuid), jobs.today_at(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
