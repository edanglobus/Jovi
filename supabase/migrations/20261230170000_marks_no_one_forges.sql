-- Marks no one can forge (B843): a guard on jobs and sent estimates asks a row of this transaction, not a
-- setting. Any role can set a setting, and inside a definer function the current user is the owner whoever set it.
-- Spec: agent-os/specs/2026-12-27-0730-marks-no-one-forges

-- Dropping a trigger locks jobs.jobs. If a long write blocks it, give up so the deploy can try again.
set local lock_timeout = '5s';

-- They only refused a setting set by someone else. Nothing reads the setting now, so jobs.check_status_move
-- refuses that move itself (23514).
drop trigger guard_taking_back on jobs.jobs;
drop trigger guard_closing_early on jobs.jobs;
drop function jobs.guard_taking_back();
drop function jobs.guard_closing_early();

-- The mark ----------------------------------------------------------------------------------------

-- Which guards are open. One row per mark and transaction, gone before the function that opened it answers, so
-- never seen committed. No business_id, no audit trigger, no grant, like platform.acting_person.
create unlogged table platform.open_marks (
  txid xid8 not null,
  mark text not null,
  subject uuid,
  primary key (txid, mark)
);
alter table platform.open_marks enable row level security;
revoke all on platform.open_marks from public, anon, authenticated, service_role, jovi_api;

-- Right before the one write it is for; close_mark right after. subject: the row it is for, null for many. No
-- exception handler between the two, else the mark could stay open. Already open fails (23505). Granted to no one.
create function platform.open_mark(mark text, subject uuid) returns void
language sql set search_path = '' as $$
  insert into platform.open_marks (txid, mark, subject)
  values (pg_catalog.pg_current_xact_id(), open_mark.mark, open_mark.subject)
$$;

create function platform.close_mark(mark text) returns void
language sql set search_path = '' as $$
  delete from platform.open_marks m
   where m.txid = pg_catalog.pg_current_xact_id() and m.mark = close_mark.mark
$$;

-- A null subject matches only a mark opened for null.
create function platform.mark_is_open(mark text, subject uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from platform.open_marks m
                  where m.txid = pg_catalog.pg_current_xact_id_if_assigned() and m.mark = mark_is_open.mark
                    and m.subject is not distinct from mark_is_open.subject)
$$;

revoke execute on function platform.open_mark(text, uuid), platform.close_mark(text),
  platform.mark_is_open(text, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- The guards --------------------------------------------------------------------------------------

-- As 20261223227000, but a take back and an early close are marks, not settings.
create or replace function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status)
       and not (new.status = 'new' and old.status in ('offered', 'accepted', 'on_the_way', 'arrived')
                and platform.mark_is_open('jobs.taking_back', new.id))
       and not (new.status = 'done' and jobs.can_close_done(old.status, true)
                and platform.mark_is_open('jobs.closing_early', new.id)) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;

-- As 20261227090000, but an erase and a correction are marks, a correction for one job. Definer now, so a role
-- with no right to read the marks gets the same refusal.
create or replace function jobs.lock_closed_money() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  if (new.tech_id, new.payment_method, new.paid_to, new.closed_at, new.closed_by, new.tech_shares_tax)
     is distinct from (old.tech_id, old.payment_method, old.paid_to, old.closed_at, old.closed_by, old.tech_shares_tax)
     or (new.cancel_reason is distinct from old.cancel_reason
         and (new.cancel_reason is not null
              or not platform.mark_is_open('jobs.erasing', null)))
     or ((new.amount_cents, new.tech_percent, new.tech_share_cents, new.business_share_cents,
          new.tax_basis_points, new.tax_cents)
         is distinct from (old.amount_cents, old.tech_percent, old.tech_share_cents,
                           old.business_share_cents, old.tax_basis_points, old.tax_cents)
         and not platform.mark_is_open('jobs.correcting', new.id)) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;

-- True inside the customer erase only. Granted to no one.
create or replace function jobs.estimate_erasing() returns boolean
language sql stable set search_path = '' as $$
  select platform.mark_is_open('jobs.erasing', null)
$$;

-- As 20261229130000, but an erase is a mark.
create or replace function jobs.guard_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  erased jobs.jobs;
begin
  if tg_op = 'UPDATE' and new.is_copy = old.is_copy
     and platform.mark_is_open('jobs.erasing', null) then
    -- A second wall: only what jobs.erase_customer_details leaves.
    erased := old;
    erased.address := 'erased';
    erased.notes := null;
    erased.custom_fields := '{}';
    erased.cancel_reason := null;
    if new is not distinct from erased then
      return new;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.is_copy is distinct from old.is_copy or not jobs.copy_is_open(new.id) then
    raise exception 'only the business that sent this job can do this'
      using errcode = 'JV409', detail = 'passed_job';
  end if;
  return new;
end
$$;

-- The doors ---------------------------------------------------------------------------------------

-- As 20261224080000, but opens a mark, not a setting.
create or replace function jobs.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- No exception handler may wrap this update: an error must end the transaction, or the mark
  -- would stay open after it.
  perform platform.open_mark('jobs.erasing', null);
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields, j.cancel_reason)
         is distinct from ('erased', null, '{}'::jsonb, null);
  -- Every estimate, also one with nothing to clear: only a write waits for jobs.claim_estimate_email,
  -- which may be saving the hash right now.
  update jobs.estimates e
     set note = null, emailed_inbox = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id;
  update jobs.estimate_lines l
     set text = 'erased'
    from jobs.estimates e
    join jobs.jobs j on j.business_id = e.business_id and j.id = e.job_id
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and l.business_id = e.business_id
     and l.estimate_id = e.id
     and l.text <> 'erased';
  perform platform.close_mark('jobs.erasing');

  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and a.business_id = j.business_id
     and a.job_id = j.id
     and num_nonnulls(a.customer_name, a.customer_address, a.customer_email) > 0;

  update jobs.job_events e
     set lat = null, lng = null, accuracy_m = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.lat is not null;  -- a check keeps accuracy_m null without a point

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;

-- As 20261227090000, but opens a mark for this job, not a setting.
create or replace function jobs.correct_amount(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  reason text := pg_catalog.btrim(correct_amount.money ->> 'reason');
  percent numeric := (correct_amount.money ->> 'tech_percent')::numeric;
  amount bigint := (correct_amount.money ->> 'amount_cents')::bigint;
  rate integer;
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
  select case when correct_amount.money ? 'tax_basis_points'
              then (correct_amount.money ->> 'tax_basis_points')::integer else j.tax_basis_points end
    into rate from jobs.jobs j where j.id = correct_amount.job;
  -- No exception handler may wrap this update: an error must end the transaction, or the mark
  -- would stay open after it.
  perform platform.open_mark('jobs.correcting', correct_amount.job);
  update jobs.jobs j set amount_cents = amount,
         tax_basis_points = rate, tax_cents = (amount * rate + 5000) / 10000,
         tech_percent = coalesce(percent::smallint, j.tech_percent),
         tech_share_cents = (correct_amount.money ->> 'tech_share_cents')::bigint,
         business_share_cents = (correct_amount.money ->> 'business_share_cents')::bigint
   where j.id = correct_amount.job
  returning * into saved;
  perform platform.close_mark('jobs.correcting');
  -- The same rule as close.
  if (correct_amount.money ->> 'balance_change_cents')::bigint is distinct from
     jobs.tech_move_cents(saved) then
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

-- As 20261227090000, but opens a mark, not a setting.
create or replace function jobs.close_job_as(
  business uuid, job uuid, person uuid, result text, money jsonb, cancel_reason text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_job_as.business, close_job_as.job, close_job_as.person, close_job_as.result);
  saved jobs.jobs;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  perform platform.act_as(close_job_as.person);
  if close_job_as.result = 'done' then
    if close_job_as.money is null or close_job_as.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    -- No exception handler may wrap this update: an error must end the transaction, or the mark
    -- would stay open after it.
    perform platform.open_mark('jobs.closing_early', close_job_as.job);
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job_as.money ->> 'amount_cents')::bigint,
           payment_method = close_job_as.money ->> 'payment_method',
           paid_to = close_job_as.money ->> 'paid_to',
           tech_percent = (close_job_as.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job_as.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job_as.money ->> 'business_share_cents')::bigint,
           tax_basis_points = (close_job_as.money ->> 'tax_basis_points')::integer,
           tax_cents = (close_job_as.money ->> 'tax_cents')::bigint,
           tech_shares_tax = coalesce((close_job_as.money ->> 'tech_shares_tax')::boolean, false),
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
    perform platform.close_mark('jobs.closing_early');
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job_as.business, close_job_as.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job_as.money -> 'parts', '[]')) with ordinality as e(p, line);
    -- The move must match the shares and the tax.
    if (close_job_as.money ->> 'balance_change_cents')::bigint is distinct from
       jobs.tech_move_cents(saved) then
      raise exception 'the ledger move does not match the shares and who was paid'
        using errcode = 'invalid_parameter_value';
    end if;
    perform ledger.record_job_close(close_job_as.business, saved.tech_id, close_job_as.job,
                                    (close_job_as.money ->> 'balance_change_cents')::bigint);
    perform messaging.notify_job_closed(close_job_as.business, close_job_as.job, close_job_as.person);
  else
    if close_job_as.money is not null or close_job_as.cancel_reason is null then
      raise exception 'a canceled job needs a reason and has no money'
        using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'canceled', cancel_reason = btrim(close_job_as.cancel_reason),
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
  end if;
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer_as(saved, close_job_as.person),
                            'close', jobs.close_answer(saved));
end
$$;

-- As 20261218160000, but opens a mark, not a setting.
create or replace function jobs.take_back(job uuid, tech uuid, from_statuses text[]) returns text
language plpgsql set search_path = '' as $$
declare
  was text;
begin
  select j.status into was from jobs.jobs j
   where j.id = take_back.job and j.deleted_at is null
     and j.tech_id is not distinct from take_back.tech
     and j.status = any (take_back.from_statuses)
     for update;
  if was is null then
    return null;
  end if;
  -- No exception handler may wrap this update: an error must end the transaction, or the mark
  -- would stay open after it.
  perform platform.open_mark('jobs.taking_back', take_back.job);
  update jobs.jobs j set status = 'new', tech_id = null, accepted_at = null
   where j.id = take_back.job;
  perform platform.close_mark('jobs.taking_back');
  return was;
end
$$;
