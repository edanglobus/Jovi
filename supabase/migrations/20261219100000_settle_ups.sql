-- B194: settle-ups on the phone. Closed settlements with tech name, job count and first move
-- (list), and one settlement with its jobs (number, type, close values). Read only: functions only,
-- no table or index change.
-- Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups

-- The jobs door for a settle-up: the named jobs of a business with their saved close values
-- (after any correction) and the parts the tech paid. No customer field. Granted to no one; only
-- definer functions call it. A soft-deleted job is kept, as jobs.settled_rows (Excel export) does:
-- its money was settled, so the settle-up must still show it.
create function jobs.settle_up_rows(business uuid, ids uuid[])
returns table (id uuid, number integer, job_type text, closed_at timestamptz, payment_method text,
               amount_cents bigint, status text, parts_paid_cents bigint, tech_share_cents bigint)
language sql stable set search_path = '' as $$
  select j.id, j.number, t.name, j.closed_at, j.payment_method, j.amount_cents, j.status::text,
         coalesce((select sum(p.cost_cents) from jobs.job_parts p
                    where p.business_id = j.business_id and p.job_id = j.id and p.paid_by = 'tech'), 0)::bigint,
         j.tech_share_cents
    from jobs.jobs j
    join jobs.job_types t on t.id = j.job_type_id
   where j.business_id = settle_up_rows.business and j.id = any (settle_up_rows.ids)
$$;

revoke execute on function jobs.settle_up_rows(uuid, uuid[]) from public, anon, authenticated, service_role;

-- The ledger door: a settlement as ledger.settlement_answer plus its distinct job count and its
-- oldest settled move. Granted to no one.
create function ledger.settle_up_answer(s ledger.settlements) returns jsonb
language sql stable set search_path = '' as $$
  select ledger.settlement_answer(s) || jsonb_build_object(
           'jobs', (select count(distinct e.job_id) from ledger.settlement_entries se
                      join ledger.entries e on e.id = se.entry_id where se.settlement_id = s.id),
           'first_move_at', (select min(e.created_at) from ledger.settlement_entries se
                               join ledger.entries e on e.id = se.entry_id where se.settlement_id = s.id))
$$;

revoke execute on function ledger.settle_up_answer(ledger.settlements)
  from public, anon, authenticated, service_role;

-- Settlements of a business newest first (closed_at, id), before (before_at, before_id) when given,
-- at most 101. before_at and before_id come together or not at all (else invalid_parameter_value,
-- so a half cursor never answers an empty page). Every tech's with balance.view_all (live), else
-- the caller's own. Answers {outcome}: ok {time_zone, techs [{tech_id, name}] by name, items
-- [settle-up + tech_name]} | not_found (not a member now, no balance.view_own, or another tech's
-- tech without view_all).
create function analytics.settle_ups(business uuid, tech uuid, before_at timestamptz,
                                     before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  see_all boolean;
begin
  if (settle_ups.before_at is null) <> (settle_ups.before_id is null) then
    raise exception 'before_at and before_id come together' using errcode = 'invalid_parameter_value';
  end if;
  if me is null or not platform.can(settle_ups.business, 'balance.view_own') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  see_all := platform.can(settle_ups.business, 'balance.view_all');
  if settle_ups.tech is not null and settle_ups.tech <> me and not see_all then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', identity.business_time_zone(settle_ups.business),
    'techs', coalesce((
      select jsonb_agg(jsonb_build_object('tech_id', t.tech_id, 'name', t.name)
                       order by t.name nulls last, t.tech_id)
        from (select d.tech_id, identity.member_name(settle_ups.business, d.tech_id) as name
                from (select distinct s.tech_id from ledger.settlements s
                       where s.business_id = settle_ups.business
                         and (see_all or s.tech_id = me)) d) t), '[]'),
    'items', coalesce((
      select jsonb_agg(ledger.settle_up_answer(p)
                       || jsonb_build_object('tech_name', identity.member_name(settle_ups.business, p.tech_id))
                       order by p.closed_at desc, p.id desc)
        from (select s.* from ledger.settlements s
               where s.business_id = settle_ups.business
                 and (see_all or s.tech_id = me)
                 and (settle_ups.tech is null or s.tech_id = settle_ups.tech)
                 and (settle_ups.before_at is null
                      or (s.closed_at, s.id) < (settle_ups.before_at, settle_ups.before_id))
               order by s.closed_at desc, s.id desc
               limit least(greatest(settle_ups.max_rows, 1), 101)) p), '[]'));
end
$$;

-- One settlement with its jobs (one row per job, closed newest first). Same caller rule as
-- ledger.settlement_view / analytics.settlement_export, but a member removed or without
-- balance.view_own gets not_found too. Answers {outcome}: ok {time_zone, closed_by_name,
-- settle_up, jobs [{job_id, number, job_type, closed_at, payment_method, amount_cents, status,
-- parts_paid_cents, tech_share_cents}]} | not_found.
create function analytics.settle_up(business uuid, settlement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved ledger.settlements;
begin
  if me is null or not platform.can(settle_up.business, 'balance.view_own') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from ledger.settlements s
   where s.id = settle_up.settlement and s.business_id = settle_up.business;
  if not found or (saved.tech_id <> me and not platform.can(settle_up.business, 'balance.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object(
    'outcome', 'ok',
    'time_zone', identity.business_time_zone(settle_up.business),
    'closed_by_name', identity.member_name(settle_up.business, saved.closed_by),
    'settle_up', ledger.settle_up_answer(saved)
                 || jsonb_build_object('tech_name', identity.member_name(settle_up.business, saved.tech_id)),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'job_id', j.id, 'number', j.number, 'job_type', j.job_type, 'closed_at', j.closed_at,
               'payment_method', j.payment_method, 'amount_cents', j.amount_cents,
               'status', j.status, 'parts_paid_cents', j.parts_paid_cents,
               'tech_share_cents', j.tech_share_cents)
             order by j.closed_at desc nulls last, j.id desc)
        from jobs.settle_up_rows(settle_up.business,
               array(select distinct e.job_id from ledger.settlement_entries se
                       join ledger.entries e on e.id = se.entry_id
                      where se.settlement_id = saved.id and e.job_id is not null)) j), '[]'));
end
$$;

revoke execute on function analytics.settle_ups(uuid, uuid, timestamptz, uuid, integer),
  analytics.settle_up(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function analytics.settle_ups(uuid, uuid, timestamptz, uuid, integer),
  analytics.settle_up(uuid, uuid) to jovi_api;
