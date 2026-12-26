-- B692: a done job says when its receipt or review request waits for the next day, held back by the daily
-- cap or the provider's quota, and when the receipt failed.
-- Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- Still one row per done job, now from the receipt's first outcome: it went out, waits or failed.
-- The check is not valid here: 20261227050100 validates it.
alter table messaging.receipt_sends
  alter column sent_at drop not null,
  add column waits_until timestamptz,
  add column failed_at timestamptz,
  add constraint receipt_sends_one_outcome check (num_nonnulls(sent_at, waits_until, failed_at) = 1) not valid;
alter table messaging.review_requests add column waits_until timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.receipt_sends', 'waits_until', false),
  ('messaging.receipt_sends', 'failed_at', false),
  ('messaging.review_requests', 'waits_until', false);

-- As 20261221112200, but only with no caller (the JobDone listener) and for a live done job. A receipt that
-- waited or failed is neither any more. The first time stays.
create or replace function messaging.mark_receipt_sent(business uuid, job uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the listener marks a sent receipt' using errcode = 'insufficient_privilege';
  end if;
  insert into messaging.receipt_sends as s (business_id, job_id, sent_at)
  select mark_receipt_sent.business, mark_receipt_sent.job, now()
   where jobs.receipt_job(mark_receipt_sent.business, mark_receipt_sent.job) is not null
  on conflict (business_id, job_id) do update
    set sent_at = excluded.sent_at, waits_until = null, failed_at = null
   where s.sent_at is null;
end
$$;

-- With no caller (the JobDone listener): the receipt waits until then. Not once it was sent.
-- After a failure it was run again, and goes out by itself: it waits, it didn't fail.
create function messaging.hold_receipt(business uuid, job uuid, until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the listener holds a receipt' using errcode = 'insufficient_privilege';
  end if;
  if hold_receipt.until is null or hold_receipt.until > now() + interval '25 hours' then
    raise exception 'hold_receipt: until must be at most 25 hours ahead' using errcode = '22023';
  end if;
  insert into messaging.receipt_sends as s (business_id, job_id, waits_until)
  select hold_receipt.business, hold_receipt.job, hold_receipt.until
   where jobs.receipt_job(hold_receipt.business, hold_receipt.job) is not null
  on conflict (business_id, job_id) do update set waits_until = excluded.waits_until, failed_at = null
   where s.sent_at is null;
end
$$;

-- With no caller (the JobDone listener, or the outbox when it gives up): the receipt will not go out by
-- itself. Not once it was sent; the first time stays.
create function messaging.mark_receipt_failed(business uuid, job uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the listener marks a failed receipt' using errcode = 'insufficient_privilege';
  end if;
  insert into messaging.receipt_sends as s (business_id, job_id, failed_at)
  select mark_receipt_failed.business, mark_receipt_failed.job, now()
   where jobs.receipt_job(mark_receipt_failed.business, mark_receipt_failed.job) is not null
  on conflict (business_id, job_id) do update set failed_at = excluded.failed_at, waits_until = null
   where s.sent_at is null and s.failed_at is null;
end
$$;

-- With no caller (the review request's queue item): it waits until then. Only a planned one.
create function messaging.hold_review_request(business uuid, job uuid, until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the queue holds a review request' using errcode = 'insufficient_privilege';
  end if;
  if hold_review_request.until is null or hold_review_request.until > now() + interval '25 hours' then
    raise exception 'hold_review_request: until must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update messaging.review_requests r set waits_until = hold_review_request.until
   where r.business_id = hold_review_request.business and r.job_id = hold_review_request.job
     and jobs.receipt_job(r.business_id, r.job_id) is not null;
end
$$;

-- The outbox gave up on a JobDone: its receipt failed, unless there was nothing to send (no saved email,
-- or an invoice went out instead). It runs inside platform.event_failed, where an error would leave the
-- event waiting for ever, so all of it stays inside its own exception block.
create function messaging.receipt_gave_up() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  begin
    job := (new.payload ->> 'jobId')::uuid;
    if messaging.receipt_email(new.business_id, job, (new.payload ->> 'eventId')::uuid)
         ->> 'outcome' = 'send' then
      perform messaging.mark_receipt_failed(new.business_id, job);
    end if;
  exception when others then
    -- The code only: an error's words can hold personal data.
    raise warning 'the failed receipt of event % was not saved: %', new.id, sqlstate;
  end;
  return null;
end
$$;
create trigger receipt_gave_up after update of state on platform.outbox
  for each row when (new.name = 'JobDone' and new.state = 'failed' and old.state is distinct from new.state)
  execute function messaging.receipt_gave_up();

-- Door of messaging: what a done job says about its emails. If one would still go is asked from the facts
-- the sends use, so the two can't differ. Who may know is asked by the caller, jobs.job_detail.
create function messaging.done_job_emails(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  closed jsonb := jobs.receipt_job(done_job_emails.business, done_job_emails.job);
  receipt messaging.receipt_sends;
  review_waits timestamptz;
  facts jsonb;
begin
  select * into receipt from messaging.receipt_sends s
   where s.business_id = done_job_emails.business and s.job_id = done_job_emails.job and s.sent_at is null;
  if found then
    facts := messaging.receipt_email(done_job_emails.business, done_job_emails.job, (closed ->> 'eventId')::uuid);
    if receipt.waits_until <= now() or facts ->> 'outcome' <> 'send' or facts ->> 'address' is null then
      receipt.waits_until := null;
    end if;
    if facts ->> 'reason' = 'invoiced' then
      receipt.failed_at := null;
    end if;
  end if;
  -- It never goes out more than 24 hours after the close.
  select r.waits_until into review_waits from messaging.review_requests r
   where r.business_id = done_job_emails.business and r.job_id = done_job_emails.job
     and r.waits_until > now()
     and r.waits_until <= (closed ->> 'closedAt')::timestamptz + interval '24 hours';
  if found then
    facts := messaging.review_request_email(done_job_emails.business, done_job_emails.job);
    if facts ->> 'outcome' <> 'send' or facts ->> 'address' is null or (facts ->> 'suppressed')::boolean then
      review_waits := null;
    end if;
  end if;
  return jsonb_build_object('receipt_waits_until', receipt.waits_until, 'receipt_failed_at', receipt.failed_at,
                            'review_request_waits_until', review_waits);
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function messaging.hold_receipt(uuid, uuid, timestamptz),
  messaging.mark_receipt_failed(uuid, uuid), messaging.hold_review_request(uuid, uuid, timestamptz),
  messaging.receipt_gave_up(), messaging.done_job_emails(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.hold_receipt(uuid, uuid, timestamptz),
  messaging.mark_receipt_failed(uuid, uuid), messaging.hold_review_request(uuid, uuid, timestamptz)
  to jovi_api;

-- As 20261226190000, plus the three times of a done job's emails: only with the customer's contact.
create or replace function jobs.job_detail(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  contact jsonb;
  given_back jsonb;
  emails jsonb;
begin
  if not platform.can(job_detail.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads its detail'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_detail.job and j.business_id = job_detail.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if platform.can(saved.business_id, 'customer.view') then
    contact := customers.contact_by_id(saved.business_id, saved.customer_id);
  end if;
  if saved.status in ('new', 'offered') then
    given_back := dispatch.last_hand_back(saved.business_id, saved.id);
    if given_back is not null and not exists (
         select 1 from jobs.job_events e
          where e.business_id = saved.business_id and e.job_id = saved.id
            and e.occurred_at > (given_back ->> 'at')::timestamptz
            and e.to_status not in ('new', 'offered')) then
      given_back := jsonb_build_object(
        'tech_name', identity.member_name(saved.business_id, (given_back ->> 'tech_id')::uuid),
        'reason', given_back -> 'reason', 'at', given_back -> 'at');
    else
      given_back := null;
    end if;
  end if;
  if saved.status = 'done' and contact is not null then
    emails := messaging.done_job_emails(saved.business_id, saved.id);
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'number', saved.number,
    'status', saved.status, 'urgent', saved.urgent, 'scheduled_at', saved.scheduled_at,
    'created_at', saved.created_at, 'lead_source', saved.lead_source,
    'job_type_id', saved.job_type_id, 'duration_minutes', saved.duration_minutes,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon,
                                           'price_min_cents', t.price_min_cents,
                                           'price_max_cents', t.price_max_cents,
                                           'duration_minutes', t.duration_minutes)
                   from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id, 'quoted_price_cents', saved.quoted_price_cents,
    'job_percent', case when platform.can(saved.business_id, 'team.manage')
                        then saved.job_percent end,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'customer', case when contact is not null
                     then contact || jsonb_build_object('id', saved.customer_id,
                                                   'address', saved.address, 'notes', saved.notes)
                     end,
    'custom_field_list', case when contact is not null then jobs.custom_field_list(saved)
                              else '[]'::jsonb end,
    'open_offers', case when saved.status = 'offered' then (
                     select coalesce(jsonb_agg(jsonb_build_object(
                              'tech_id', o.tech_id, 'tech_name', o.tech_name, 'sent_at', o.sent_at)
                              order by o.sent_at, o.tech_name, o.tech_id), '[]')
                       from (select x.tech_id, x.sent_at,
                                    identity.member_name(saved.business_id, x.tech_id) as tech_name
                               from dispatch.open_offers_of(saved.business_id, saved.id) x) o)
                   else '[]'::jsonb end,
    'declined_tech_ids', case when saved.status in ('new', 'offered') then (
                           select coalesce(jsonb_agg(d.tech_id order by d.tech_id), '[]')
                             from dispatch.declined_offers_of(saved.business_id, saved.id) d)
                         else '[]'::jsonb end,
    'given_back', coalesce(given_back, 'null'::jsonb),
    'customer_not_told', contact is not null and jobs.customer_not_told(saved),
    'receipt_waits_until', emails -> 'receipt_waits_until',
    'receipt_failed_at', emails -> 'receipt_failed_at',
    'review_request_waits_until', emails -> 'review_request_waits_until',
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;
