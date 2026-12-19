-- B235: each tech's pay for one month of one business (F4, F5, F9, F12), from the percent split as
-- analytics.monthly_stats (B177) keeps it. No table change.
-- Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay

-- The lines and total of one business and month (first day, business time zone). Pay is the
-- tech's split share minus the parts they paid (the phone's "earnings", B144). Only the door below
-- calls it; it checks nothing itself.
create function analytics.tech_pay_lines(business uuid, first_day date) returns jsonb
language sql stable set search_path = '' as $$
  with lines as (
    select s.tech_id,
           identity.member_name(tech_pay_lines.business, s.tech_id) as name,
           sum(s.jobs_done)::bigint as jobs_done,
           sum(s.revenue_cents)::bigint as revenue_cents,
           sum(s.parts_tech_cents)::bigint as parts_paid_back_cents,
           sum(s.tech_share_cents - s.parts_tech_cents)::bigint as share_cents
      from analytics.monthly_stats s
     where s.business_id = tech_pay_lines.business
       and s.month = tech_pay_lines.first_day
       and s.tech_id is not null
     group by s.tech_id
    having sum(s.jobs_done) > 0
  )
  select jsonb_build_object(
    'techs', coalesce((select jsonb_agg(jsonb_build_object(
                         'tech_id', l.tech_id, 'name', l.name, 'jobs_done', l.jobs_done,
                         'revenue_cents', l.revenue_cents,
                         'parts_paid_back_cents', l.parts_paid_back_cents,
                         'share_cents', l.share_cents)
                       order by l.share_cents desc, l.name nulls last, l.tech_id)
                         from lines l), '[]'::jsonb),
    'total', (select jsonb_build_object(
                'jobs_done', coalesce(sum(l.jobs_done), 0),
                'revenue_cents', coalesce(sum(l.revenue_cents), 0),
                'parts_paid_back_cents', coalesce(sum(l.parts_paid_back_cents), 0),
                'share_cents', coalesce(sum(l.share_cents), 0))
                from lines l))
$$;

revoke execute on function analytics.tech_pay_lines(uuid, date)
  from public, anon, authenticated, service_role;

-- The door for the API. Membership and analytics.view_all are checked live, not from the token:
-- not a member answers not_found (404); no caller or no analytics.view_all raises 42501 (403).
create function analytics.tech_pay_of(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads tech pay' using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(tech_pay_of.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(tech_pay_of.business, 'analytics.view_all') then
    raise exception 'only someone who sees every analytics reads tech pay'
      using errcode = 'insufficient_privilege';
  end if;
  if tech_pay_of.month is not null
     and tech_pay_of.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(tech_pay_of.business);
  first_day := coalesce(to_date(tech_pay_of.month, 'YYYY-MM'),
                        date_trunc('month', now() at time zone zone)::date);
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'))
    || analytics.tech_pay_lines(tech_pay_of.business, first_day);
end
$$;

revoke execute on function analytics.tech_pay_of(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function analytics.tech_pay_of(uuid, text) to jovi_api;

-- The tech pay export's audit door, called before the file is built. Like audit.record_export
-- (B27) the actor is the caller and only the count is kept, but on the table it reads, and it
-- checks export.run live, so a token issued before the right was removed can't export. Not a
-- member or no export.run: 42501 (API: 403).
create function audit.record_tech_pay_export(business uuid, techs integer) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null
     or not coalesce(record_tech_pay_export.business = any (platform.my_business_ids()), false)
     or not platform.can(record_tech_pay_export.business, 'export.run') then
    raise exception 'only someone who may export records a tech pay export'
      using errcode = 'insufficient_privilege';
  end if;
  if record_tech_pay_export.techs is null or record_tech_pay_export.techs < 0 then
    raise exception 'techs must be a count' using errcode = 'invalid_parameter_value';
  end if;
  return audit.record(record_tech_pay_export.business, auth.uid(), 'export.run',
    'analytics.monthly_stats', gen_random_uuid(), null,
    jsonb_build_object('techs', record_tech_pay_export.techs), null);
end
$$;

revoke execute on function audit.record_tech_pay_export(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function audit.record_tech_pay_export(uuid, integer) to jovi_api;
