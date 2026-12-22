-- B385: the owner marks an estimate approved or declined by hand, e.g. after a phone call. Saves
-- how and who next to decided_at. A draft may be decided without a send: the decision freezes it.
-- The foreign key's index is in 20261223000100, the constraints are validated in 20261223000200.
-- Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand

-- Columns ----------------------------------------------------------------------------------------

alter table jobs.estimates
  add column decided_how text,
  add column decided_by uuid;

insert into audit.columns (table_name, column_name, personal) values
  ('jobs.estimates', 'decided_how', false),
  ('jobs.estimates', 'decided_by', false);

-- Every decision so far came by the email link. Before the new frozen rule below, which refuses it.
update jobs.estimates set decided_how = 'email_link' where decided_at is not null;

-- The old "sent fields are set exactly when not a draft" check: a draft can now be decided unsent.
alter table jobs.estimates drop constraint estimates_check3;
alter table jobs.estimates
  add constraint estimates_decided_by_user foreign key (decided_by)
    references identity.users (id) not valid,
  add constraint estimates_sent_fields check (
    (sent_at is null) = (valid_until is null)
    and case when status = 'draft' then sent_at is null
             when status in ('sent', 'replaced') then sent_at is not null
             -- Approved or declined with no send: only a person can have done that.
             else sent_at is not null or decided_by is not null end) not valid,
  add constraint estimates_decided_how check (
    (decided_how is null) = (decided_at is null)
    and (decided_how is null or decided_how in ('email_link', 'phone', 'in_person', 'message'))) not valid,
  add constraint estimates_decided_by_hand check (
    (decided_by is not null) = (decided_how is not null and decided_how <> 'email_link')) not valid;

-- Frozen copy ------------------------------------------------------------------------------------

-- A sent copy never changes: only the status moves sent -> approved | declined | replaced, and
-- deleted_at. A draft may stay a draft, be sent, or be decided by a person, and that decision
-- changes nothing else. How, when and by whom are written with the decision, never after. The
-- customer erase (jobs.estimate_erasing) may clear the note.
create or replace function jobs.keep_estimate_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  decision_columns constant text[] := '{status,decided_at,decided_how,decided_by,updated_at}';
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'a sent or decided estimate is never deleted' using errcode = 'check_violation';
    end if;
    return old;
  end if;
  if old.status = 'draft' then
    if new.status in ('draft', 'sent')
       or (new.status in ('approved', 'declined') and new.decided_by is not null
           and to_jsonb(new) - decision_columns = to_jsonb(old) - decision_columns) then
      return new;
    end if;
    raise exception 'a draft is sent, or decided by a person as it is' using errcode = 'check_violation';
  end if;
  if (new.id, new.business_id, new.job_id, new.number, new.version, new.previous_version_id,
      new.tax_basis_points, new.valid_days, new.subtotal_cents, new.tax_cents, new.total_cents,
      new.created_by, new.created_at, new.sent_at, new.valid_until)
     is distinct from
     (old.id, old.business_id, old.job_id, old.number, old.version, old.previous_version_id,
      old.tax_basis_points, old.valid_days, old.subtotal_cents, old.tax_cents, old.total_cents,
      old.created_by, old.created_at, old.sent_at, old.valid_until)
     or (new.note is distinct from old.note
         and (new.note is not null or not jobs.estimate_erasing()))
     or (new.status is distinct from old.status
         and not (old.status = 'sent' and new.status in ('approved', 'declined', 'replaced')))
     or ((new.decided_at, new.decided_how, new.decided_by)
           is distinct from (old.decided_at, old.decided_how, old.decided_by)
         and not (old.status = 'sent' and new.status in ('approved', 'declined'))) then
    raise exception 'a sent or decided estimate is frozen: make a new version'
      using errcode = 'check_violation';
  end if;
  return new;
end
$$;

-- Helpers, granted to no one ---------------------------------------------------------------------

-- Same as 20261222140000_estimates.sql, plus decided_how and decided_by.
create or replace function jobs.estimate_answer(saved jobs.estimates, show_note boolean default true)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id,
    'status', case when saved.status = 'sent' and now() >= saved.valid_until then 'expired'
                   else saved.status end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                           'unit_cents', l.unit_cents,
                                                           'total_cents', l.total_cents)
                                        order by l.position)
                         from jobs.estimate_lines l
                        where l.business_id = saved.business_id and l.estimate_id = saved.id), '[]'),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'valid_days', saved.valid_days,
    'note', case when estimate_answer.show_note then saved.note end,
    'created_at', saved.created_at, 'updated_at', saved.updated_at,
    'sent_at', saved.sent_at, 'valid_until', saved.valid_until, 'decided_at', saved.decided_at,
    'decided_how', saved.decided_how, 'decided_by', saved.decided_by)
$$;

-- Saves a decision, for the link and by hand, so both do the same: the status, when, how and by
-- whom (the caller; none for the link), the job's quoted price when approved, and the event.
-- Callers hold the job's lock and checked that the estimate may be decided.
create function jobs.save_estimate_decision(estimate_id uuid, decision text, how text)
returns jobs.estimates
language plpgsql set search_path = '' as $$
declare
  saved jobs.estimates;
begin
  update jobs.estimates e
     set status = save_estimate_decision.decision, decided_at = now(),
         decided_how = save_estimate_decision.how, decided_by = auth.uid()
   where e.id = save_estimate_decision.estimate_id
  returning * into saved;
  if saved.status = 'approved' then
    update jobs.jobs j set quoted_price_cents = saved.total_cents::integer
     where j.business_id = saved.business_id and j.id = saved.job_id;
  end if;
  -- The link has no caller, so not platform.add_event (it needs a member).
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (saved.business_id, 'EstimateDecided',
          jsonb_build_object('estimateId', saved.id, 'decision', saved.status), saved.decided_at);
  return saved;
end
$$;
revoke execute on function jobs.save_estimate_decision(uuid, text, text)
  from public, anon, authenticated, service_role, jovi_api;

-- Doors for the API (jovi_api) -------------------------------------------------------------------

-- With no caller (the approve page, B333, after the API checked the link token). Same rules and
-- answers as 20261222140000_estimates.sql; the write is now jobs.save_estimate_decision.
create or replace function jobs.decide_estimate(business uuid, estimate_id uuid, decision text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates;
  job_row jobs.jobs;
  saved jobs.estimates;
begin
  if auth.uid() is not null then
    raise exception 'only the approve page decides an estimate' using errcode = 'insufficient_privilege';
  end if;
  if decide_estimate.decision is null or decide_estimate.decision not in ('approved', 'declined') then
    raise exception 'a decision is approved or declined' using errcode = 'invalid_parameter_value';
  end if;
  select e.* into current from jobs.estimates e
   where e.id = decide_estimate.estimate_id and e.business_id = decide_estimate.business
     and e.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select j.* into job_row from jobs.jobs j
   where j.business_id = current.business_id and j.id = current.job_id for update;
  select e.* into current from jobs.estimates e where e.id = current.id for update;
  if current.status in ('approved', 'declined') then
    if current.status = decide_estimate.decision then
      return jsonb_build_object('outcome', 'decided', 'estimate_id', current.id,
                                'decision', current.status, 'decided_at', current.decided_at);
    end if;
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  -- Another version approved: its total is the job's price already.
  if jobs.estimate_approved(current.business_id, current.job_id) then
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  if job_row.deleted_at is not null or job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status = 'draft' then
    return jsonb_build_object('outcome', 'not_sent');
  end if;
  if current.status = 'replaced' then
    return jsonb_build_object('outcome', 'replaced');
  end if;
  if now() >= current.valid_until then
    return jsonb_build_object('outcome', 'expired');
  end if;
  saved := jobs.save_estimate_decision(current.id, decide_estimate.decision, 'email_link');
  return jsonb_build_object('outcome', 'decided', 'estimate_id', saved.id,
                            'decision', saved.status, 'decided_at', saved.decided_at);
end
$$;

-- As the caller, who tells what the customer said. Needs job.view_all and job.close, live.
-- decision: approved | declined. how: phone | in_person | message. total_cents is the total the
-- caller saw: a draft may change under them and an approval can't be undone. Takes a draft, sent
-- or expired estimate; a draft freezes unsent (no EstimateSent) and the sent version before it
-- becomes replaced. Answers decided {estimate} (the same decision again answers the first) |
-- not_found | already_decided (also: another version is approved) | job_closed |
-- estimate_replaced | no_lines | total_changed.
create function jobs.decide_estimate_by_hand(business uuid, estimate_id uuid, decision text,
                                             how text, total_cents bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates;
  job_row jobs.jobs;
  saved jobs.estimates;
begin
  -- Before the own-job rule, which would answer not_found. A non-member gets not_found below.
  if decide_estimate_by_hand.business = any (platform.my_business_ids())
     and not platform.can(decide_estimate_by_hand.business, 'job.view_all') then
    raise exception 'only someone who sees every job decides an estimate by hand'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.find_estimate(decide_estimate_by_hand.business, decide_estimate_by_hand.estimate_id, false);
  job_row := jobs.estimate_job(decide_estimate_by_hand.business, current.job_id, true);
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if decide_estimate_by_hand.decision is null
     or decide_estimate_by_hand.decision not in ('approved', 'declined') then
    raise exception 'a decision is approved or declined' using errcode = 'invalid_parameter_value';
  end if;
  if decide_estimate_by_hand.how is null
     or decide_estimate_by_hand.how not in ('phone', 'in_person', 'message') then
    raise exception 'how is phone, in_person or message' using errcode = 'invalid_parameter_value';
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(decide_estimate_by_hand.business, decide_estimate_by_hand.estimate_id, true);
  if current.status = decide_estimate_by_hand.decision then
    return jsonb_build_object('outcome', 'decided', 'estimate', jobs.estimate_answer(current));
  end if;
  if current.status in ('approved', 'declined')
     or jobs.estimate_approved(decide_estimate_by_hand.business, current.job_id) then
    return jsonb_build_object('outcome', 'already_decided');
  end if;
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status = 'replaced' then
    return jsonb_build_object('outcome', 'estimate_replaced');
  end if;
  if not exists (select 1 from jobs.estimate_lines l
                  where l.business_id = decide_estimate_by_hand.business and l.estimate_id = current.id) then
    return jsonb_build_object('outcome', 'no_lines');
  end if;
  if current.total_cents is distinct from decide_estimate_by_hand.total_cents then
    return jsonb_build_object('outcome', 'total_changed');
  end if;
  -- As a send does: the older price's email link can't be approved any more.
  if current.status = 'draft' then
    update jobs.estimates e set status = 'replaced'
     where e.business_id = decide_estimate_by_hand.business and e.id = current.previous_version_id
       and e.status = 'sent';
  end if;
  saved := jobs.save_estimate_decision(current.id, decide_estimate_by_hand.decision,
                                       decide_estimate_by_hand.how);
  return jsonb_build_object('outcome', 'decided', 'estimate', jobs.estimate_answer(saved));
end
$$;

revoke execute on function jobs.decide_estimate_by_hand(uuid, uuid, text, text, bigint)
  from public, anon, authenticated, service_role;
grant execute on function jobs.decide_estimate_by_hand(uuid, uuid, text, text, bigint) to jovi_api;
