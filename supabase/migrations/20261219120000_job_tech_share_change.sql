-- B260: the owner changes a done job's tech share with a correction. No table change.
-- Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change
-- Replaces jobs.lock_closed_money (20261215063000_erase_cancel_reason.sql) and
-- jobs.correct_amount (20261219094000_correction_reason.sql).

-- Same rules as before, except tech_percent moves to the group only jobs.correct_amount may
-- change (with jobs.correcting on, as the role that owns it).
create or replace function jobs.lock_closed_money() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  if (new.tech_id, new.payment_method, new.paid_to, new.closed_at, new.closed_by)
     is distinct from (old.tech_id, old.payment_method, old.paid_to, old.closed_at, old.closed_by)
     or (new.cancel_reason is distinct from old.cancel_reason
         and (new.cancel_reason is not null
              or coalesce(current_setting('jobs.erasing', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.erase_customer_details(uuid,uuid)'::pg_catalog.regprocedure)))
     or ((new.amount_cents, new.tech_percent, new.tech_share_cents, new.business_share_cents)
         is distinct from (old.amount_cents, old.tech_percent, old.tech_share_cents,
                           old.business_share_cents)
         and (coalesce(current_setting('jobs.correcting', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.correct_amount(uuid,uuid,jsonb)'::pg_catalog.regprocedure))) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;

revoke execute on function jobs.lock_closed_money() from public, anon, authenticated, service_role;

-- Same as B259, plus money ->> 'tech_percent': null keeps the saved percent; not a whole
-- percent 0 to 100 is refused (22023) before any change. Same signature, so the lock names it.
create or replace function jobs.correct_amount(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  reason text := pg_catalog.btrim(correct_amount.money ->> 'reason');
  percent numeric := (correct_amount.money ->> 'tech_percent')::numeric;
  checked jsonb;
  saved jobs.jobs;
  difference bigint;
begin
  if reason is null or pg_catalog.char_length(reason) not between 1 and 300 then
    raise exception 'a correction needs a reason of 1 to 300 characters'
      using errcode = 'invalid_parameter_value';
  end if;
  if percent is not null and (percent <> pg_catalog.trunc(percent) or percent not between 0 and 100) then
    raise exception 'the tech percent is a whole number from 0 to 100'
      using errcode = 'invalid_parameter_value';
  end if;
  checked := jobs.correct_check(correct_amount.business, correct_amount.job);
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.correcting', 'on', true);
  update jobs.jobs j set amount_cents = (correct_amount.money ->> 'amount_cents')::bigint,
         tech_percent = coalesce(percent::smallint, j.tech_percent),
         tech_share_cents = (correct_amount.money ->> 'tech_share_cents')::bigint,
         business_share_cents = (correct_amount.money ->> 'business_share_cents')::bigint
   where j.id = correct_amount.job
  returning * into saved;
  perform pg_catalog.set_config('jobs.correcting', '', true);
  -- The same rule as close: whoever holds the money owes the other side its share.
  if (correct_amount.money ->> 'balance_change_cents')::bigint is distinct from
     (case saved.paid_to when 'tech' then 0 - saved.business_share_cents
                         else saved.tech_share_cents end) then
    raise exception 'the ledger move does not match the shares and who was paid'
      using errcode = 'invalid_parameter_value';
  end if;
  difference := (correct_amount.money ->> 'balance_change_cents')::bigint
                - coalesce(ledger.job_move_cents(correct_amount.job), 0);
  if difference <> 0 then
    perform ledger.record_job_correction(correct_amount.business, saved.tech_id,
                                         correct_amount.job, difference, reason);
  end if;
  return jsonb_build_object('outcome', 'corrected', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved), 'correction_cents', difference);
end
$$;
