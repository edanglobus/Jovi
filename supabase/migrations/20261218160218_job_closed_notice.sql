-- B218: the office hears when a job is closed done; the amount shows only with money rights.
-- Spec: agent-os/specs/2026-12-18-1600-job-closed-notice

-- F17 "Owner: job closed": one job_closed for each job.view_all holder except the person who
-- closed it, and a NotificationSaved outbox row for each that may push (quiet hours hold
-- non-urgent ones), in the close's transaction. The row stores no amount: the center reads it
-- live. Answers how many were written. Granted to no one: only jobs.close_job calls it.
create function messaging.notify_job_closed(business uuid, job uuid, closer uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_job_closed.business, 'job.view_all') loop
    continue when holder = notify_job_closed.closer;
    saved := messaging.record(notify_job_closed.business, holder, 'job_closed', notify_job_closed.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- What a job_closed row shows the caller now (Edan, #294): {number, amount_cents} for a live job
-- of a business the caller is in and sees all jobs of; amount_cents only with the money right
-- (8.6 "Balances and settlements": balance.view_all) on a done job, else null. Null for anyone
-- else. Security invoker, run only inside the definer notifications_page, so it checks the
-- caller itself. Granted to no one.
create function jobs.closed_notice_seen_by_caller(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'number', j.number,
           'amount_cents', case when j.status = 'done'
                                 and platform.can(j.business_id, 'balance.view_all')
                                then j.amount_cents end)
    from jobs.jobs j
   where j.business_id = closed_notice_seen_by_caller.business
     and j.id = closed_notice_seen_by_caller.job
     and j.deleted_at is null
     and j.business_id = any (platform.my_business_ids())
     and platform.can(j.business_id, 'job.view_all')
$$;

revoke execute on function messaging.notify_job_closed(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function jobs.closed_notice_seen_by_caller(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Same function as 20261214040000, except a done close notifies the office (job_closed). A
-- customer-canceled close, not_found and illegal notify no one.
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

-- Same function as 20261214235500, except each row also has job_number and amount_cents: from
-- jobs.closed_notice_seen_by_caller on job_closed rows, null on every other category.
create or replace function messaging.notifications_page(business uuid, before_at timestamptz,
                                                        before_id uuid, max_rows integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p)
                     || jsonb_build_object(
                          'business_name', identity.business_name(p.business_id),
                          'job_title', case when p.job_id is not null
                                            then jobs.title_seen_by_caller(p.business_id, p.job_id) end,
                          'job_number', c.seen -> 'number',
                          'amount_cents', c.seen -> 'amount_cents')
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p
      cross join lateral (
        select case when p.category = 'job_closed' and p.job_id is not null
                    then jobs.closed_notice_seen_by_caller(p.business_id, p.job_id) end as seen) c),
    '[]'));
end
$$;
