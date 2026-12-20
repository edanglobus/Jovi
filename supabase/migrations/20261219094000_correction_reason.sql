-- B259: the owner types why an amount changed; the correction line keeps it.
-- Spec: agent-os/specs/2026-12-19-0026-correction-reason

-- Only a correction has a reason: trimmed, 1 to 300 characters. Adding a column changes no row,
-- so the table stays append-only.
alter table ledger.entries
  add column reason text,
  add constraint entries_reason_check check (
    reason is null
    or (kind = 'correction' and pg_catalog.char_length(reason) between 1 and 300
        and reason = pg_catalog.btrim(reason)));

-- Free text the owner typed: personal, so the audit log keeps only "changed" (ADR 0011).
insert into audit.columns (table_name, column_name, personal) values
  ('ledger.entries', 'reason', true);

-- The ledger's door for corrections, now with the reason (granted to no one; jobs.correct_amount
-- calls it).
drop function ledger.record_job_correction(uuid, uuid, uuid, bigint);
create function ledger.record_job_correction(business uuid, tech uuid, job uuid, cents bigint,
                                             reason text)
returns void
language sql security definer set search_path = '' as $$
  insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by, reason)
  values (record_job_correction.business, record_job_correction.tech, record_job_correction.job,
          'correction', record_job_correction.cents, auth.uid(), record_job_correction.reason)
$$;
revoke execute on function ledger.record_job_correction(uuid, uuid, uuid, bigint, text)
  from public, anon, authenticated, service_role;

-- Same as B17, plus money ->> 'reason': refused (22023) when missing, blank or over 300
-- characters, before any change; kept trimmed on the correction entry. Same signature, so the
-- closed-money lock still names it.
create or replace function jobs.correct_amount(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  reason text := pg_catalog.btrim(correct_amount.money ->> 'reason');
  checked jsonb;
  saved jobs.jobs;
  difference bigint;
begin
  if reason is null or pg_catalog.char_length(reason) not between 1 and 300 then
    raise exception 'a correction needs a reason of 1 to 300 characters'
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

-- One entry in the contract's shape (snake case), now with the reason (null on a job line).
create or replace function ledger.entry_answer(e ledger.entries) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'tech_id', e.tech_id, 'job_id', e.job_id, 'kind', e.kind,
                            'cents', e.cents, 'created_by', e.created_by, 'reason', e.reason,
                            'created_at', e.created_at)
$$;
