-- B738: what was paid is the price and its tax. Same arguments, so the grants stay. No rows change.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md

-- What each customer paid in one business: price and tax of their live done jobs.
create or replace function jobs.customer_spent(business uuid, ids uuid[])
returns table (customer_id uuid, spent_cents bigint)
language sql stable set search_path = '' as $$
  select j.customer_id, sum(j.amount_cents + coalesce(j.tax_cents, 0))::bigint
    from jobs.jobs j
   where j.customer_id = any (customer_spent.ids) and j.business_id = customer_spent.business
     and j.deleted_at is null and j.status = 'done'
   group by j.customer_id
$$;

-- One board row, now with the tax on top of the amount (null while the job is not done).
create or replace function jobs.board_row(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'number', saved.number, 'status', saved.status, 'urgent', saved.urgent,
    'scheduled_at', saved.scheduled_at,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'customer_name', case when platform.can(saved.business_id, 'customer.view')
                          then customers.contact_by_id(saved.business_id, saved.customer_id) ->> 'name' end,
    'tech_id', saved.tech_id,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'since', case when saved.closed_at is not null then saved.closed_at
                  when saved.tech_id is not null then saved.status_changed_at
                  else saved.created_at end,
    'offered_to', case when saved.status = 'offered'
                       then cardinality(dispatch.open_offer_tech_ids(saved.business_id, saved.id))
                       else 0 end,
    'amount_cents', case when saved.status = 'done' then saved.amount_cents end,
    'tax_cents', case when saved.status = 'done' then coalesce(saved.tax_cents, 0) end)
$$;

-- The day's board. The revenue is the price and the tax of the rows it lists, as one sum.
create or replace function jobs.board_at(business uuid, at timestamptz) returns jsonb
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
    'revenue_cents', (select coalesce(sum(j.amount_cents + coalesce(j.tax_cents, 0)), 0) from jobs.jobs j
                       where j.business_id = board_at.business and j.deleted_at is null
                         and j.status = 'done'
                         and j.closed_at >= day_start and j.closed_at < day_end));
end
$$;
