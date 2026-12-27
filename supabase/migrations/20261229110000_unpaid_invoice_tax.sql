-- B783: an unpaid invoice in the jobs to settle says its own tax; its rate can be another than the job's.
-- Functions only: it writes no row. Spec: agent-os/specs/2026-12-26-2240-unpaid-invoice-tax

-- As 20261226160000, plus tax_cents. A new column means drop and create; jobs.unpaid_waiting and
-- analytics.money_to_act_on pick their columns by name.
drop function documents.unpaid_sent(uuid);
create function documents.unpaid_sent(business uuid)
returns table (job_id uuid, sent_at timestamptz, total_cents bigint, invoice_id uuid, number integer,
               tax_cents bigint)
language sql stable rows 20 set search_path = '' as $$
  select u.job_id, i.sent_at, u.total_cents, u.invoice_id, u.number, i.tax_cents
    from documents.unpaid_invoices(array[unpaid_sent.business]) u
    join documents.invoices i on i.business_id = u.business_id and i.id = u.invoice_id
$$;

-- A dropped function loses its revokes. Only definer functions call this one.
revoke execute on function documents.unpaid_sent(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261227170000, plus the invoice's own tax_cents, null without job.view_all as the job's.
create or replace function ledger.jobs_to_settle(business uuid, per_group integer) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off
  set plan_cache_mode = force_custom_plan as $$
declare
  zone text;
  today date;
  sees_customers_owe boolean;
  sees_tax boolean;
  owners uuid[];
begin
  -- No user id must refuse, not fall through as "not a member".
  if auth.uid() is null then
    raise exception 'only a signed in member reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  -- coalesce: a null business makes the test null, and null must answer not_found, not skip it.
  if not coalesce(jobs_to_settle.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(jobs_to_settle.business, 'balance.view_all') then
    raise exception 'only someone who sees every balance reads the jobs to settle'
      using errcode = 'insufficient_privilege';
  end if;
  sees_customers_owe := platform.can(jobs_to_settle.business, 'job.close');
  sees_tax := platform.can(jobs_to_settle.business, 'job.view_all');
  zone := identity.business_time_zone(jobs_to_settle.business);
  today := (now() at time zone zone)::date;
  owners := identity.owner_ids(jobs_to_settle.business);
  return (
    with open_moves as materialized (
      -- The same open entries as ledger.balances, summed per job; every entry has a job.
      select s.tech_id, s.job_id, s.cents
        from (select e.tech_id, e.job_id, sum(e.cents)::bigint as cents,
                     sum(sum(e.cents)) over (partition by e.tech_id) as balance
                from ledger.entries e
               where e.business_id = jobs_to_settle.business
                 and not exists (select 1 from ledger.settlement_entries se
                                  where se.business_id = jobs_to_settle.business and se.entry_id = e.id)
               group by e.tech_id, e.job_id) s
       where s.tech_id <> all (owners) or (s.balance <> 0 and s.cents <> 0)
    ), invoices as materialized (
      select u.job_id, u.sent_at, u.total_cents, u.invoice_id, u.number,
             case when sees_tax then u.tax_cents end as tax_cents
        from documents.unpaid_sent(jobs_to_settle.business) u
       where sees_customers_owe
    ), job_rows as materialized (
      select r.* from jobs.money_rows(jobs_to_settle.business, array(
        select o.job_id from open_moves o
        union select i.job_id from invoices i)) r
    ), unpaid as materialized (
      select i.job_id, i.total_cents, i.invoice_id, i.number as invoice_number, i.tax_cents,
             greatest(today - (i.sent_at at time zone zone)::date, 0) as days,
             row_number() over (order by i.sent_at, i.number) as place
        from invoices i
        join job_rows r on r.id = i.job_id and r.done
    ), techs as (
      select o.tech_id, identity.member_name(jobs_to_settle.business, o.tech_id) as tech_name,
             sum(o.cents)::bigint as total_cents, count(*) as job_count
        from open_moves o
       group by o.tech_id
    ), lines as (
      select null::uuid as group_tech, u.job_id, u.total_cents as cents, u.place,
             jsonb_build_object('id', u.invoice_id, 'number', u.invoice_number, 'days', u.days,
                                'tax_cents', u.tax_cents) as invoice,
             exists (select 1 from open_moves o where o.job_id = u.job_id) as both_open
        from unpaid u
      union all
      select o.tech_id, o.job_id, o.cents,
             row_number() over (partition by o.tech_id order by r.closed_at desc, r.number desc),
             null, exists (select 1 from unpaid u where u.job_id = o.job_id)
        from open_moves o
        join job_rows r on r.id = o.job_id
    ), shown as (
      select l.group_tech, jsonb_agg(jsonb_build_object(
               'job_id', r.id, 'job_number', r.number, 'job_type_name', r.job_type_name,
               'customer_name', r.customer_name, 'address', r.address, 'closed_at', r.closed_at,
               'tech_id', r.tech_id,
               'tech_name', identity.member_name(jobs_to_settle.business, r.tech_id),
               -- 0 on an owner's job means no split; an old split still shows.
               'tech_percent', case when r.tech_percent <> 0 or r.tech_id <> all (owners)
                                    then r.tech_percent end,
               'tax_cents', r.tax_cents,
               'cents', l.cents, 'both_open', l.both_open,
               -- Only a job whose tech side is closed; an owner's job without a split has none.
               'settled_at', case when l.group_tech is null and not l.both_open then (
                 select max(s.closed_at)
                   from ledger.entries e
                   join ledger.settlement_entries se on se.business_id = e.business_id and se.entry_id = e.id
                   join ledger.settlements s on s.business_id = e.business_id and s.id = se.settlement_id
                  where e.business_id = jobs_to_settle.business and e.job_id = r.id
                    and (e.cents <> 0 or r.tech_id <> all (owners))) end,
               'invoice', l.invoice) order by l.place) as jobs
        from lines l
        join job_rows r on r.id = l.job_id
       where l.place <= jobs_to_settle.per_group
       group by l.group_tech
    ), groups as (
      select 0 as part, null::uuid as tech_id, null::text as tech_name,
             sum(u.total_cents)::bigint as total_cents, count(*) as job_count
        from unpaid u
      having count(*) > 0
      union all
      select 1, t.tech_id, t.tech_name, t.total_cents, t.job_count from techs t
    )
    select jsonb_build_object(
      'outcome', 'ok',
      'counts', jsonb_build_object(
        'all', (select count(*) from (select o.job_id from open_moves o
                                      union select u.job_id from unpaid u) a),
        'techs', (select count(distinct o.job_id) from open_moves o),
        'customers', (select count(*) from unpaid)),
      'totals', jsonb_build_object(
        'techs_owe_cents', (select coalesce(sum(-t.total_cents), 0) from techs t where t.total_cents < 0),
        'you_owe_cents', (select coalesce(sum(t.total_cents), 0) from techs t where t.total_cents > 0),
        'customers_owe_cents', case when sees_customers_owe
                                    then (select coalesce(sum(u.total_cents), 0) from unpaid u) end),
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'kind', case g.part when 0 then 'customers' else 'tech' end,
                 'tech_id', g.tech_id, 'tech_name', g.tech_name, 'total_cents', g.total_cents,
                 'job_count', g.job_count,
                 'settled_at', (select max(s.closed_at) from ledger.settlements s
                                 where s.business_id = jobs_to_settle.business and s.tech_id = g.tech_id),
                 'jobs', coalesce(w.jobs, '[]'))
                 order by g.part, abs(g.total_cents) desc, g.tech_name, g.tech_id), '[]')
          from groups g
          left join shown w on w.group_tech is not distinct from g.tech_id)));
end
$$;
