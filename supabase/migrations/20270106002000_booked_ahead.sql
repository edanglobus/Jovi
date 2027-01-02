-- B1004: Booked on Today is the money still to come: today's jobs that are not finished, with and before tax.
-- Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes
-- Functions only. jobs.board keeps every field it had; the API version before this one drops the new key.

-- {before_tax_cents, with_tax_cents, no_price} of the jobs jobs.today_at counts in `totals` that are not done. The tax
-- of each job is rounded half a cent up, as taxOf in the API. Granted to no one: jobs.board checks job.view_all.
create function jobs.booked_ahead(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(booked_ahead.business);
  day date := (booked_ahead.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
begin
  return (
    select jsonb_build_object(
             'before_tax_cents', coalesce(sum(j.quoted_price_cents), 0),
             'with_tax_cents', coalesce(sum(j.quoted_price_cents
               + (j.quoted_price_cents::bigint * coalesce(j.tax_basis_points, 0) + 5000) / 10000), 0),
             'no_price', count(*) filter (where j.quoted_price_cents is null))
      from jobs.jobs j
     where j.business_id = booked_ahead.business and j.deleted_at is null
       and j.status not in ('done', 'canceled')
       -- An open job shows on its start (jobs.shown_start), and this is what the index can read.
       and jobs.job_start(j.scheduled_at, j.created_at) >= day_start
       and jobs.job_start(j.scheduled_at, j.created_at) < day_end);
end
$$;

revoke execute on function jobs.booked_ahead(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20270104000000, plus `booked_ahead`.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  day_board jsonb;
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  day_board := jobs.board_at(board.business, now());
  return day_board || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()),
                          'coming_up', jobs.coming_up(board.business, now()),
                          'left_today', jobs.left_today(board.business, now()),
                          'booked_ahead', jobs.booked_ahead(board.business, now()),
                          'owed_jobs', case when not platform.can(board.business, 'job.close') then null
                            when jsonb_array_length(day_board -> 'closed') = 0 then '[]'::jsonb
                            else (select coalesce(jsonb_agg(u.job_id), '[]') from jobs.my_unpaid_invoices(board.business) u
                                   where u.job_id in (select (r ->> 'id')::uuid
                                                        from jsonb_array_elements(day_board -> 'closed') r))
                                 || (select coalesce(jsonb_agg(r -> 'id'), '[]')
                                       from jsonb_array_elements(day_board -> 'closed') r
                                      where jsonb_typeof(r -> 'not_paid') = 'object') end);
end
$$;
