-- An owner closes a job as done before Arrived (B508, Edan's yes on #770): from accepted or on the
-- way, with job.view_all. No step is made up and no customer message goes out.
-- Spec: agent-os/specs/2026-12-23-0951-owner-close-early

-- The one rule for a done close, asked by the close, its preview and the status trigger: arrived,
-- or accepted or on the way for someone who sees every job. Granted to no one.
create function jobs.can_close_done(status text, sees_all boolean) returns boolean
language sql immutable set search_path = '' as $$
  select can_close_done.status = 'arrived'
         or (coalesce(can_close_done.sees_all, false)
             and can_close_done.status in ('accepted', 'on_the_way'))
$$;

-- The one rule for what a done close sends the customer (receipt and review request): nothing when
-- it skipped Arrived. Issue #802 asks if the receipt should go anyway. Granted to no one.
create function jobs.close_tells_customer(from_status text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(close_tells_customer.from_status = 'arrived', false)
$$;

-- From 20261214040000_close_job.sql, now done also asks jobs.can_close_done.
-- Checks a close and locks the job row (first, as every writer of a job does). Needs job.close;
-- the job is the caller's own or they see every job (8.6). Customer canceled once the job is
-- given to someone. Answers {outcome}: ok {tech_id} | not_found | illegal.
create or replace function jobs.close_check(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_check.business, 'job.close') then
    raise exception 'only someone who closes jobs can close one'
      using errcode = 'insufficient_privilege';
  end if;
  if close_check.result is null or close_check.result not in ('done', 'customer_canceled') then
    raise exception 'a close is done or customer_canceled, not %', close_check.result
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_check.job and j.business_id = close_check.business and j.deleted_at is null
     for update;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_check.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if (close_check.result = 'done'
      and not jobs.can_close_done(current.status,
                                  platform.can(close_check.business, 'job.view_all')))
     or (close_check.result = 'customer_canceled'
         and current.status not in ('accepted', 'on_the_way', 'arrived')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok', 'tech_id', current.tech_id);
end
$$;

-- From 20261220190000_job_type_percent.sql, now it asks jobs.can_close_done, as the close does.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent, job_percent,
-- job_type_percent} | not_found | illegal.
create or replace function jobs.close_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_peek.business, 'job.close') then
    raise exception 'only someone who closes jobs can preview a close'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_peek.job and j.business_id = close_peek.business and j.deleted_at is null;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not jobs.can_close_done(current.status,
                             platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ready', 'tech_id', current.tech_id,
                            'job_percent', current.job_percent,
                            'job_type_percent',
                            jobs.job_type_percent(current.business_id, current.job_type_id))
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;

-- From 20261218180000_take_back_any_status.sql, now an accepted or on the way job may also go to
-- done, only inside jobs.close_job, which sets jobs.closing_early to the job (checked by
-- jobs.guard_closing_early). jobs.is_legal_move stays the same for every other writer.
create or replace function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status)
       and not (new.status = 'new' and old.status in ('offered', 'accepted', 'on_the_way', 'arrived')
                and coalesce(current_setting('jobs.taking_back', true), '') = new.id::text)
       and not (new.status = 'done' and jobs.can_close_done(old.status, true)
                and coalesce(current_setting('jobs.closing_early', true), '') = new.id::text) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;

-- Only service_role has UPDATE on jobs.jobs, so only it could set jobs.closing_early itself. Like
-- jobs.guard_taking_back: the flag counts only when the update runs as the owner of
-- jobs.close_job. Invoker, so current_user is the updater. Granted to no one.
create function jobs.guard_closing_early() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('jobs.closing_early', true), '') <> ''
     and current_user <> (select r.rolname from pg_catalog.pg_proc p
                            join pg_catalog.pg_roles r on r.oid = p.proowner
                           where p.oid = 'jobs.close_job(uuid,uuid,text,jsonb,text)'::pg_catalog.regprocedure) then
    raise exception 'jobs.closing_early is set only by jobs.close_job'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;
create trigger guard_closing_early before update of status on jobs.jobs
  for each row execute function jobs.guard_closing_early();

-- From 20261218160218_job_closed_notice.sql, now the done update runs with jobs.closing_early on.
create or replace function jobs.close_job(business uuid, job uuid, result text, money jsonb, cancel_reason text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.close_check(close_job.business, close_job.job, close_job.result);
  saved jobs.jobs;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  if close_job.result = 'done' then
    if close_job.money is null or close_job.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    -- No exception handler may wrap this update: an error must end the transaction, or the flag
    -- would stay on after it.
    perform pg_catalog.set_config('jobs.closing_early', close_job.job::text, true);
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job.money ->> 'amount_cents')::bigint,
           payment_method = close_job.money ->> 'payment_method',
           paid_to = close_job.money ->> 'paid_to',
           tech_percent = (close_job.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job.money ->> 'business_share_cents')::bigint,
           closed_at = now(), closed_by = auth.uid()
     where j.id = close_job.job
    returning * into saved;
    perform pg_catalog.set_config('jobs.closing_early', '', true);
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job.business, close_job.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job.money -> 'parts', '[]')) with ordinality as e(p, line);
    -- The move must match the shares: whoever holds the money owes the other side its share.
    if (close_job.money ->> 'balance_change_cents')::bigint is distinct from
       (case saved.paid_to when 'tech' then 0 - saved.business_share_cents
                           else saved.tech_share_cents end) then
      raise exception 'the ledger move does not match the shares and who was paid'
        using errcode = 'invalid_parameter_value';
    end if;
    perform ledger.record_job_close(close_job.business, saved.tech_id, close_job.job,
                                    (close_job.money ->> 'balance_change_cents')::bigint);
    perform messaging.notify_job_closed(close_job.business, close_job.job, auth.uid());
  else
    if close_job.money is not null or close_job.cancel_reason is null then
      raise exception 'a canceled job needs a reason and has no money'
        using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'canceled', cancel_reason = btrim(close_job.cancel_reason),
           closed_at = now(), closed_by = auth.uid()
     where j.id = close_job.job
    returning * into saved;
  end if;
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved));
end
$$;

-- Same triggers as 20261219095000 and 20261219101000, now only when the close tells the customer.
create or replace trigger queue_receipt after insert on jobs.job_events
  for each row when (new.to_status = 'done' and jobs.close_tells_customer(new.from_status))
  execute function jobs.queue_receipt();
create or replace trigger plan_review_request after insert on jobs.job_events
  for each row when (new.to_status = 'done' and jobs.close_tells_customer(new.from_status))
  execute function jobs.plan_review_request();

revoke execute on function jobs.can_close_done(text, boolean), jobs.close_tells_customer(text),
  jobs.guard_closing_early()
  from public, anon, authenticated, service_role, jovi_api;
