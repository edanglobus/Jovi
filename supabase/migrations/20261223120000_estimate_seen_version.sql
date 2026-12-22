-- B417: a decision by hand also checks the estimate is still the one the person saw (seen_at, its
-- updatedAt), not only its total. Same function as in 20261223000000 but for that check.
-- Drop and create, as the argument list grows. seen_at has a default, so the API version still
-- running finds the new function with its five arguments.
-- Spec: agent-os/specs/2026-12-23-0003-estimate-seen-version

drop function jobs.decide_estimate_by_hand(uuid, uuid, text, text, bigint);

create function jobs.decide_estimate_by_hand(business uuid, estimate_id uuid, decision text,
                                             how text, total_cents bigint,
                                             seen_at timestamptz default null) returns jsonb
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
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if decide_estimate_by_hand.seen_at is not null
     and date_trunc('milliseconds', current.updated_at)
         is distinct from decide_estimate_by_hand.seen_at then
    return jsonb_build_object('outcome', 'estimate_changed');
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

revoke execute on function jobs.decide_estimate_by_hand(uuid, uuid, text, text, bigint, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function jobs.decide_estimate_by_hand(uuid, uuid, text, text, bigint, timestamptz)
  to jovi_api;
