-- A tech's money line says its job number and why it is that much: what was paid, to whom, and what
-- they keep. Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3)

-- The number and the saved money of a job behind a ledger line. No customer and no address.
-- It does not check the caller: only definer functions that already checked call it. Granted to
-- no one.
create function jobs.line_job(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'number', j.number, 'paid_to', j.paid_to, 'payment_method', j.payment_method,
    'paid_cents', j.amount_cents + coalesce(j.tax_cents, 0),
    'tech_share_cents', j.tech_share_cents)
    from jobs.jobs j
   where j.business_id = line_job.business and j.id = line_job.job
$$;

revoke execute on function jobs.line_job(uuid, uuid) from public, anon, authenticated, service_role;

-- As 20261215014200 (same checks, signature and grants), each entry now with job_number and pay.
create or replace function ledger.entries_page(business uuid, tech uuid, before_at timestamptz,
                                               before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(entries_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read lines'
      using errcode = 'insufficient_privilege';
  end if;
  if entries_page.tech is distinct from auth.uid()
     and not platform.can(entries_page.business, 'balance.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'entries', coalesce((
    select jsonb_agg(ledger.entry_answer(p)
                     || jsonb_build_object(
                          'job_type_name', case when p.job_id is not null
                                                then jobs.type_name(p.business_id, p.job_id) end,
                          'job_number', l.job -> 'number',
                          -- After a correction the job's money no longer explains its first line.
                          'pay', case when p.kind = 'job' and p.cents =
                                        case l.job ->> 'paid_to'
                                          when 'tech' then (l.job ->> 'tech_share_cents')::bigint
                                                         - (l.job ->> 'paid_cents')::bigint
                                          when 'business' then (l.job ->> 'tech_share_cents')::bigint end
                                      then l.job - 'number' end)
                     order by p.created_at desc, p.id desc)
      from (select e.* from ledger.entries e
             where e.business_id = entries_page.business and e.tech_id = entries_page.tech
               and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
               and (entries_page.before_at is null
                    or (e.created_at, e.id) < (entries_page.before_at, entries_page.before_id))
             order by e.created_at desc, e.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(entries_page.max_rows, 1), 101)) p
      left join lateral (select jobs.line_job(p.business_id, p.job_id) as job) l on p.job_id is not null),
    '[]'));
end
$$;
