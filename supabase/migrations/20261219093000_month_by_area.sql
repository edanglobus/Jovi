-- B242: one month's done jobs and revenue by area (the job's picked place: city, else ZIP).
-- Spec: agent-os/specs/2026-12-19-0105-month-by-area
-- Read-only functions only; same rules as analytics.month_breakdowns, so the lines add up to the tiles.

-- The jobs door for areas: live done jobs of a business closed in [from, to), with their tech,
-- amount and area (city, else ZIP; null with no place). Granted to no one.
-- Same filter as jobs.done_in (B191, B192): keep the two in step.
create function jobs.done_areas_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (tech_id uuid, amount_cents bigint, area text)
language sql stable set search_path = '' as $$
  select j.tech_id, j.amount_cents, coalesce(p.city, p.postal_code)
    from jobs.jobs j
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
   where j.business_id = done_areas_in.business and j.deleted_at is null and j.status = 'done'
     and j.closed_at >= done_areas_in.from_at and j.closed_at < done_areas_in.to_at
$$;

revoke execute on function jobs.done_areas_in(uuid, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

-- One month (yyyy-mm, null: the business's current month) by area. Same checks and scope as
-- analytics.month_breakdowns: any live member reads, analytics.view_all widens own to business.
create function analytics.month_by_area(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
  tech uuid;
begin
  -- No user id must refuse, not fall through to the business scope below.
  if auth.uid() is null then
    raise exception 'only a signed in member reads areas' using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(month_by_area.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its areas'
      using errcode = 'insufficient_privilege';
  end if;
  if month_by_area.month is not null
     and month_by_area.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(month_by_area.business);
  first_day := coalesce(to_date(month_by_area.month, 'YYYY-MM'),
                        date_trunc('month', now() at time zone zone)::date);
  if not platform.can(month_by_area.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'scope', case when tech is null then 'business' else 'own' end,
    -- Most revenue first, then area in byte order; the null line last.
    'by_area', (
      select coalesce(jsonb_agg(jsonb_build_object('area', a.area, 'jobs_done', a.jobs_done,
                                                   'revenue_cents', a.revenue)
                                order by a.area is null, a.revenue desc, a.area collate "C"),
                      '[]'::jsonb)
        from (select d.area, count(*) as jobs_done, sum(d.amount_cents)::bigint as revenue
                from jobs.done_areas_in(month_by_area.business,
                                        first_day::timestamp at time zone zone,
                                        (first_day + interval '1 month')::timestamp at time zone zone) d
               where tech is null or d.tech_id = tech
               group by d.area) a));
end
$$;

revoke execute on function analytics.month_by_area(uuid, text) from public, anon, authenticated, service_role;
grant execute on function analytics.month_by_area(uuid, text) to jovi_api;
