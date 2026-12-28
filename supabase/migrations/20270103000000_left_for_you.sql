-- B897: what is left for the business of the day's jobs. The database adds up only what a close saved. Open jobs go
-- to the API with their percents, so the split and its rounding stay in one place (splitClose).
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
-- Functions only. jobs.board keeps every field it had; the API version before this one drops the new key.

-- {done_cents, open: [one per open job with a price]} of the jobs jobs.today_at counts in `totals`, or null without
-- both balance actions, as techs_owe_cents. Parts the business paid come off. An imported job with no saved split
-- counts 0. Granted to no one: jobs.board checks job.view_all.
create function jobs.left_today(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(left_today.business);
  day date := (left_today.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
begin
  if not (platform.can(left_today.business, 'balance.view_own')
          and platform.can(left_today.business, 'balance.view_all')) then
    return null;
  end if;
  return (
    with day_jobs as materialized (
      select j.id, j.status, j.tech_id, j.job_type_id, j.job_percent, j.quoted_price_cents, j.tax_basis_points,
             j.business_share_cents, coalesce(p.cents, 0) as parts, coalesce(p.by_business, 0) as parts_by_business
        from jobs.jobs j
        left join lateral (
          select sum(p.cost_cents) as cents, sum(p.cost_cents) filter (where p.paid_by = 'business') as by_business
            from jobs.job_parts p where p.business_id = j.business_id and p.job_id = j.id) p on true
       where j.business_id = left_today.business and j.deleted_at is null and j.status <> 'canceled'
         -- What the indexes can read. shown_start alone would go over every job the business ever had.
         and ((jobs.job_start(j.scheduled_at, j.created_at) >= day_start
               and jobs.job_start(j.scheduled_at, j.created_at) < day_end)
              or (j.status = 'done' and j.closed_at >= day_start and j.closed_at < day_end))
         and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) >= day_start
         and jobs.shown_start(j.status, j.scheduled_at, j.created_at, j.closed_at, zone) < day_end
    ),
    open_jobs as (
      select * from day_jobs where status <> 'done' and quoted_price_cents is not null
    ),
    -- Once for each tech and job type, not for each job.
    techs as materialized (
      select t.tech_id, identity.split_percents(left_today.business, t.tech_id) as percents
        from (select distinct tech_id from open_jobs) t
    ),
    types as materialized (
      select t.job_type_id, jobs.job_type_percent(left_today.business, t.job_type_id) as percent
        from (select distinct job_type_id from open_jobs) t
    )
    select jsonb_build_object(
      'done_cents', (select coalesce(sum(d.business_share_cents - d.parts_by_business), 0)
                       from day_jobs d where d.status = 'done' and d.business_share_cents is not null),
      'open', (select coalesce(jsonb_agg(jsonb_build_object(
                 'price_cents', o.quoted_price_cents, 'parts_cents', o.parts, 'tax_basis_points', o.tax_basis_points,
                 'job_percent', o.job_percent, 'job_type_percent', y.percent) || t.percents), '[]')
                 from open_jobs o
                 join techs t on t.tech_id is not distinct from o.tech_id
                 join types y on y.job_type_id = o.job_type_id)));
end
$$;

revoke execute on function jobs.left_today(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261227220000, plus `left_today`.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.board_at(board.business, now()) || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()),
                          'coming_up', jobs.coming_up(board.business, now()),
                          'left_today', jobs.left_today(board.business, now()));
end
$$;
