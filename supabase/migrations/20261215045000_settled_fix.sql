-- B70: the owner can correct a settled job. The fix is a new correction entry in the tech's open
-- week (F12 "fixes are new correction moves"); the closed settlement never changes.
-- Spec: agent-os/specs/2026-12-15-0450-settled-fix

-- Same function as 20261214070000 without the settled check.
create or replace function jobs.correct_check(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(correct_check.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can correct one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = correct_check.job and j.business_id = correct_check.business
     and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Waits for a "Close week" of this tech in flight, so the correction lands wholly before the
  -- close (and is settled by it) or after it (open week), never half in.
  perform ledger.lock_tech_week(correct_check.business, current.tech_id);
  return jsonb_build_object('outcome', 'ok');
end
$$;
