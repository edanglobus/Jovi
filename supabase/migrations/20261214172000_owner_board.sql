-- B20: the owner's board: jobs open now, later today and closed today, by the business time zone.
-- Spec: agent-os/specs/2026-12-14-1720-owner-board

-- Identity's doors for the board (a module reads only its own tables). Granted to no one; only
-- definer functions call them.
create function identity.business_time_zone(business uuid) returns text
language sql stable set search_path = '' as $$
  select b.time_zone from identity.businesses b where b.id = business_time_zone.business
$$;

-- A person's name as the business sees it: only someone who is or was a member of it, and not
-- deleted (a deleted person's name goes with them).
create function identity.member_name(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select u.name from identity.users u
   where u.id = member_name.person and u.deleted_at is null
     and exists (select 1 from identity.memberships m
                  where m.business_id = member_name.business and m.user_id = member_name.person)
$$;

revoke execute on function identity.business_time_zone(uuid), identity.member_name(uuid, uuid)
  from public, anon, authenticated, service_role;

-- The board rows read these: open jobs of a business, and its closes by time.
create index jobs_business_open on jobs.jobs (business_id)
  where deleted_at is null and status not in ('done', 'canceled');
create index jobs_business_closed_at on jobs.jobs (business_id, closed_at)
  where deleted_at is null and closed_at is not null;

-- One board row: no address, phone or customer.
create function jobs.board_row(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'status', saved.status, 'urgent', saved.urgent,
    'scheduled_at', saved.scheduled_at,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'since', case when saved.closed_at is not null then saved.closed_at
                  when saved.tech_id is not null then saved.status_changed_at
                  else saved.created_at end,
    'offered_to', case when saved.status = 'offered'
                       then cardinality(dispatch.open_offer_tech_ids(saved.business_id, saved.id))
                       else 0 end,
    'amount_cents', case when saved.status = 'done' then saved.amount_cents end)
$$;

-- The board at a moment. Days follow the business time zone. Open now: live, not closed, its
-- time has come (now, or scheduled at or before the moment). Today: not closed, scheduled later
-- today. Closed: done or canceled today. Granted to no one: jobs.board checks the caller.
create function jobs.board_at(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(board_at.business);
  day date := (board_at.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
begin
  return jsonb_build_object(
    'time_zone', zone,
    'day', day,
    'open_now', (select coalesce(jsonb_agg(jobs.board_row(j) order by j.created_at, j.id), '[]')
                   from jobs.jobs j
                  where j.business_id = board_at.business and j.deleted_at is null
                    and j.status not in ('done', 'canceled')
                    and (j.scheduled_at is null or j.scheduled_at <= board_at.at)),
    'today', (select coalesce(jsonb_agg(jobs.board_row(j) order by j.scheduled_at, j.id), '[]')
                from jobs.jobs j
               where j.business_id = board_at.business and j.deleted_at is null
                 and j.status not in ('done', 'canceled')
                 and j.scheduled_at > board_at.at and j.scheduled_at < day_end),
    'closed', (select coalesce(jsonb_agg(jobs.board_row(j) order by j.closed_at desc, j.id), '[]')
                 from jobs.jobs j
                where j.business_id = board_at.business and j.deleted_at is null
                  and j.closed_at >= day_start and j.closed_at < day_end),
    'revenue_cents', (select coalesce(sum(j.amount_cents), 0) from jobs.jobs j
                       where j.business_id = board_at.business and j.deleted_at is null
                         and j.status = 'done'
                         and j.closed_at >= day_start and j.closed_at < day_end));
end
$$;

revoke execute on function jobs.board_row(jobs.jobs), jobs.board_at(uuid, timestamptz)
  from public, anon, authenticated, service_role;

-- The board now. Needs job.view_all, checked live (a disabled or removed person is refused).
create function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.board_at(board.business, now());
end
$$;

revoke execute on function jobs.board(uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.board(uuid) to jovi_api;
