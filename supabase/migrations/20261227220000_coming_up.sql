-- B761: Today shows the taken jobs planned for after today, so none is only under Jobs.
-- Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs
-- Functions only. jobs.board keeps every field it had; the API version before this one drops the new key.

-- Taken jobs, not set off to, that start after the business's day, as {jobs: the first 10, count}. Takes
-- the moment, as jobs.today_at does. A job with no tech is under Needs you, whatever its day. The 10 is
-- MAX_COMING_UP (@jovi/shared). Granted to no one: jobs.board checks job.view_all.
create function jobs.coming_up(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(coming_up.business);
  day_end timestamptz := ((coming_up.at at time zone zone)::date + 1)::timestamp at time zone zone;
begin
  return (
    with later as materialized (
      select j as job, j.scheduled_at as start, j.id from jobs.jobs j
       where j.business_id = coming_up.business and j.deleted_at is null
         and j.status = 'accepted'
         and j.scheduled_at >= day_end
    )
    select jsonb_build_object(
      'jobs', (select coalesce(jsonb_agg(jobs.board_row(l.job) order by l.start, l.id), '[]')
                 from (select * from later order by start, id limit 10) l),
      'count', (select count(*) from later)));
end
$$;

revoke execute on function jobs.coming_up(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261224183000, plus `coming_up`.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.board_at(board.business, now()) || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()),
                          'coming_up', jobs.coming_up(board.business, now()));
end
$$;
