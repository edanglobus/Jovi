-- B463: money to act on, as of today: unpaid invoices by days since they were sent, and what became
-- of the last sent estimates. Read-only functions, no table change. The API groups the days into
-- ages, adds up and picks the titles.
-- Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on

-- Doors (granted to no one) -----------------------------------------------------------------------

-- When each unpaid invoice of a business was sent. What unpaid is stays in documents.unpaid_invoices.
create function documents.unpaid_sent(business uuid)
returns table (sent_at timestamptz, total_cents bigint)
language sql stable rows 20 set search_path = '' as $$
  select i.sent_at, u.total_cents
    from documents.unpaid_invoices(array[unpaid_sent.business]) u
    join documents.invoices i on i.business_id = u.business_id and i.id = u.invoice_id
$$;

-- The last `how_many` sent estimates of a business, one per job (its newest version that is not a
-- draft), newest first. The customer's answer wins over the job. With no answer the job says it, and
-- a job made by mistake is not counted. Results are the contract's estimateResults.
-- sent_at is the job's last send: a version decided by hand may have none of its own (B385). A job
-- whose estimate was never sent is not counted.
create function jobs.last_estimates(business uuid, how_many integer)
returns table (result text, total_cents bigint, sent_at timestamptz)
language sql stable rows 10 set search_path = '' as $$
  with newest as (
    select distinct on (e.job_id) e.id, e.job_id, e.status, e.total_cents,
           max(e.sent_at) over (partition by e.job_id) as sent_at
      from jobs.estimates e
     where e.business_id = last_estimates.business and e.status <> 'draft' and e.deleted_at is null
     order by e.job_id, e.version desc
  )
  select case
           when n.status = 'approved' then 'became_job'
           when n.status = 'declined' then 'declined'
           when j.status = 'done' then 'became_job'
           when j.status = 'canceled' then 'declined'
           else 'waiting'
         end, n.total_cents, n.sent_at
    from newest n
    join jobs.jobs j on j.business_id = last_estimates.business and j.id = n.job_id
   where n.sent_at is not null and j.deleted_at is null
     and (n.status in ('approved', 'declined') or j.status <> 'canceled'
          or jobs.cancel_kind(j.cancel_reason) <> 'made_by_mistake')
   order by n.sent_at desc, n.id desc
   limit last_estimates.how_many
$$;

revoke execute on function documents.unpaid_sent(uuid), jobs.last_estimates(uuid, integer)
  from public, anon, authenticated, service_role, jovi_api;

-- The door for the API. Membership and analytics.view_all are checked live, as in
-- analytics.owner_insights. {outcome}: ok || the sums | not_found (not a member). No caller or no
-- analytics.view_all raises 42501. `days`: business days since the invoice was sent, 0 today.
create function analytics.money_to_act_on(business uuid, estimates_counted integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  today date;
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the money to act on'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(money_to_act_on.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(money_to_act_on.business, 'analytics.view_all') then
    raise exception 'only someone who sees all analytics reads the money to act on'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(money_to_act_on.business);
  today := (now() at time zone zone)::date;
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', zone,
    'unpaid_days', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'days', d.days, 'invoices', d.invoices, 'total_cents', d.total_cents) order by d.days), '[]')
        from (select today - (u.sent_at at time zone zone)::date as days, count(*) as invoices,
                     sum(u.total_cents) as total_cents
                from documents.unpaid_sent(money_to_act_on.business) u
               group by 1) d),
    'estimates', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'result', e.result, 'total_cents', e.total_cents) order by e.sent_at desc), '[]')
        from jobs.last_estimates(money_to_act_on.business, money_to_act_on.estimates_counted) e));
end
$$;

revoke execute on function analytics.money_to_act_on(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function analytics.money_to_act_on(uuid, integer) to jovi_api;
