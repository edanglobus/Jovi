-- B590: Today says how many invoices have waited over a week to be paid, and their total.
-- Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you
-- Functions only. jobs.board keeps every field it had; the API version before this one drops the new key.

-- Doors (granted to no one) -----------------------------------------------------------------------

-- As 20261224130000, plus the job. A new column means drop and create; analytics.money_to_act_on
-- picks its columns by name.
drop function documents.unpaid_sent(uuid);
create function documents.unpaid_sent(business uuid)
returns table (job_id uuid, sent_at timestamptz, total_cents bigint)
language sql stable rows 20 set search_path = '' as $$
  select u.job_id, i.sent_at, u.total_cents
    from documents.unpaid_invoices(array[unpaid_sent.business]) u
    join documents.invoices i on i.business_id = u.business_id and i.id = u.invoice_id
$$;

-- Done jobs' invoices sent more than 7 business days before a moment, as {invoices, total_cents}; null
-- when none, or without job.close now. Takes the moment, as jobs.today_at does. The 7 is
-- UNPAID_NEW_DAYS (@jovi/shared): board.routes.db.test.ts fails when they differ.
create function jobs.unpaid_waiting(business uuid, at timestamptz) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  zone text := identity.business_time_zone(unpaid_waiting.business);
  today date := (unpaid_waiting.at at time zone zone)::date;
begin
  if not platform.can(unpaid_waiting.business, 'job.close') then
    return null;
  end if;
  return (
    select jsonb_build_object('invoices', count(*), 'total_cents', sum(u.total_cents))
      from documents.unpaid_sent(unpaid_waiting.business) u
      join jobs.jobs j on j.business_id = unpaid_waiting.business and j.id = u.job_id
     where j.status = 'done' and j.deleted_at is null
       and today - (u.sent_at at time zone zone)::date > 7
    having count(*) > 0);
end
$$;

revoke execute on function documents.unpaid_sent(uuid), jobs.unpaid_waiting(uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- The door for the API -----------------------------------------------------------------------------

-- As 20261222230000, plus `unpaid`.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.board_at(board.business, now()) || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()));
end
$$;
