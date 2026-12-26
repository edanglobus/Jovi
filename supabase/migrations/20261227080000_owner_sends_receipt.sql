-- B717: a receipt goes out only when the owner sends it (Edan on #802). A done close queues none any more;
-- messaging.ask_receipt writes the same JobDone event when the owner asks, again as often as they want.
-- Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- JobDone rows already written still go out.
drop trigger queue_receipt on jobs.job_events;
drop function jobs.queue_receipt();

-- Now only about the review request: nothing when the close skipped Arrived. Granted to no one.
comment on function jobs.close_tells_customer(text) is
  'Whether a done close plans the review request. The receipt goes out only when the owner sends it (B717)';

-- When the owner asked last. Until that send has an outcome the row has none.
-- The new check is not valid here: 20261227080100 validates it.
alter table messaging.receipt_sends
  add column asked_at timestamptz,
  drop constraint receipt_sends_one_outcome,
  add constraint receipt_sends_asked_or_outcome check (
    num_nonnulls(sent_at, waits_until, failed_at) = 1
    or (asked_at is not null and num_nonnulls(sent_at, waits_until, failed_at) = 0)) not valid;
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.receipt_sends', 'asked_at', false);

-- Door of jobs: is it a live job of the business? Granted to no one.
create function jobs.is_live_job(business uuid, job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from jobs.jobs j
                  where j.business_id = is_live_job.business and j.id = is_live_job.job
                    and j.deleted_at is null)
$$;

-- When a receipt was last sent or asked for, or null. Granted to no one: the page counts its days from it.
create function messaging.receipt_last_send(business uuid, job uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(s.asked_at, s.sent_at) from messaging.receipt_sends s
   where s.business_id = receipt_last_send.business and s.job_id = receipt_last_send.job
$$;

-- What the owner sees about a done job's receipt: {to, invoiced, asked_at, sent_at}, or null for a job
-- that is not done. Who may know is asked by the caller. Granted to no one.
create function messaging.receipt_facts(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'to', customers.email_of(receipt_facts.business, (closed.facts ->> 'customerId')::uuid),
           'invoiced', documents.invoice_emailed(receipt_facts.business, receipt_facts.job),
           'asked_at', s.asked_at, 'sent_at', s.sent_at)
    from (select jobs.receipt_job(receipt_facts.business, receipt_facts.job) as facts) closed
    left join messaging.receipt_sends s
      on s.business_id = receipt_facts.business and s.job_id = receipt_facts.job
   where closed.facts is not null
$$;

-- As the caller, rights live: the receipt as it is now, or null.
create function messaging.receipt_state(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select messaging.receipt_facts(receipt_state.business, receipt_state.job)
   where platform.can(receipt_state.business, 'job.change_amount_after_close')
     and platform.can(receipt_state.business, 'customer.view')
$$;

-- The owner sends the receipt. `email`, when given, is saved on the customer first. Answers {outcome}:
-- asked {inbox} (a hash of the address, for the limits: never log it) | going (one is on its way or
-- waits for its day: nothing is written) | not_found | illegal | job_invoiced | no_customer_email |
-- no_business_address. The caller rolls back on a refusal, a saved email too.
create function messaging.ask_receipt(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  closed jsonb;
  facts jsonb;
  saved messaging.receipt_sends;
begin
  if not platform.can(ask_receipt.business, 'job.change_amount_after_close')
     or not platform.can(ask_receipt.business, 'customer.view')
     or not jobs.is_live_job(ask_receipt.business, ask_receipt.job) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  closed := jobs.receipt_job(ask_receipt.business, ask_receipt.job);
  if closed is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Two presses at once: the second waits here and finds the first one's row.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('receipt:' || ask_receipt.job::text, 0));
  -- Before the email is saved: the one on its way may have gone out to the address it has.
  select * into saved from messaging.receipt_sends s
   where s.business_id = ask_receipt.business and s.job_id = ask_receipt.job for update;
  -- A day without an outcome means its event is lost: then it may be asked for again.
  if saved.sent_at is null and saved.failed_at is null
     and coalesce(saved.waits_until, saved.asked_at) > now() - interval '1 day' then
    return jsonb_build_object('outcome', 'going');
  end if;
  if ask_receipt.email is not null
     and jobs.save_customer_email(ask_receipt.business, ask_receipt.job, ask_receipt.email)
           ->> 'outcome' <> 'saved' then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  -- The facts the send itself uses, so the two can't differ.
  facts := messaging.receipt_email(ask_receipt.business, ask_receipt.job, (closed ->> 'eventId')::uuid);
  if facts ->> 'outcome' <> 'send' then
    return jsonb_build_object('outcome', case facts ->> 'reason'
      when 'invoiced' then 'job_invoiced' when 'no_email' then 'no_customer_email' else 'not_found' end);
  end if;
  if facts ->> 'address' is null then
    return jsonb_build_object('outcome', 'no_business_address');
  end if;
  insert into messaging.receipt_sends as s (business_id, job_id, asked_at)
  values (ask_receipt.business, ask_receipt.job, now())
  on conflict (business_id, job_id) do update
    set asked_at = excluded.asked_at, sent_at = null, waits_until = null, failed_at = null;
  -- A new sendId each time: it is in the email's idempotency key, so sending again is a new email.
  perform platform.add_event(ask_receipt.business, 'JobDone', now(), jsonb_build_object(
    'jobId', ask_receipt.job, 'eventId', closed ->> 'eventId', 'sendId', platform.uuid_v7()));
  return jsonb_build_object('outcome', 'asked',
                            'inbox', encode(messaging.email_hash(facts ->> 'to'), 'hex'));
end
$$;

-- As 20261227050000, but a receipt the owner asked for always gets an outcome, also when its email is gone.
create or replace function messaging.receipt_gave_up() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  begin
    job := (new.payload ->> 'jobId')::uuid;
    if messaging.receipt_email(new.business_id, job, (new.payload ->> 'eventId')::uuid)
         ->> 'outcome' = 'send' or new.payload ? 'sendId' then
      perform messaging.mark_receipt_failed(new.business_id, job);
    end if;
  exception when others then
    -- The code only: an error's words can hold personal data.
    raise warning 'the failed receipt of event % was not saved: %', new.id, sqlstate;
  end;
  return null;
end
$$;

-- As 20261223070000, plus inbox for the link: from the same read as the address the email goes to.
-- It can be guessed back: personal data, never log it.
create or replace function messaging.receipt_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(receipt_email.business);
  shown jsonb := identity.business_for_receipt(receipt_email.business);
  facts jsonb;
  email text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_email.business, receipt_email.job);
  if facts is null or facts ->> 'eventId' is distinct from receipt_email.event::text then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if documents.invoice_emailed(receipt_email.business, receipt_email.job) then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'invoiced');
  end if;
  email := customers.email_of(receipt_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'inbox', encode(messaging.email_hash(email), 'hex'),
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

-- As 20261225230000, but the 7 days count from the last send too: the owner may send it weeks later. That must
-- not open an old link again, so inbox (as in messaging.estimate_page) closes the link once the customer's saved
-- email is another one, and a link mailed before this migration (no inbox) counts from the close only.
drop function messaging.receipt_page(uuid, uuid);
create function messaging.receipt_page(business uuid, job uuid, inbox text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shown jsonb := identity.business_for_receipt(receipt_page.business);
  facts jsonb;
begin
  if shown is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_page.business, receipt_page.job);
  if facts is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Fails closed: a done job with no close time counts as expired. The only expiry check; one answer for all
  -- reasons, so a stranger can't tell why.
  if facts ->> 'closedAt' is null
     or now() > greatest((facts ->> 'closedAt')::timestamptz, case when receipt_page.inbox is not null then
                            messaging.receipt_last_send(receipt_page.business, receipt_page.job) end) + interval '7 days'
     or not messaging.still_sent_to(receipt_page.business, (facts ->> 'customerId')::uuid, receipt_page.inbox) then
    return jsonb_build_object('outcome', 'expired',
                              'business', jsonb_build_object('name', shown ->> 'name',
                                                             'phone', shown ->> 'phone'),
                              'logoId', files.current_logo(receipt_page.business));
  end if;
  return jsonb_build_object(
    'outcome', 'found',
    'business', jsonb_build_object('name', shown ->> 'name', 'phone', shown ->> 'phone'),
    'number', facts -> 'number',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.person_name_of(receipt_page.business, (facts ->> 'customerId')::uuid),
    'address', facts ->> 'address',
    'title', facts ->> 'title',
    'amountCents', facts -> 'amountCents',
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid),
    'logoId', files.current_logo(receipt_page.business));
end
$$;

-- As 20261227050000, plus the receipt itself.
create or replace function messaging.done_job_emails(business uuid, job uuid) returns jsonb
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
  return jsonb_build_object('receipt', messaging.receipt_facts(done_job_emails.business, done_job_emails.job),
                            'receipt_waits_until', receipt.waits_until, 'receipt_failed_at', receipt.failed_at,
                            'review_request_waits_until', review_waits);
end
$$;

-- As 20261227050000, plus `receipt`: only with the customer's contact.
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
    'receipt', emails -> 'receipt',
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

-- Default privileges revoke only from public: name every role.
revoke execute on function jobs.is_live_job(uuid, uuid), messaging.receipt_last_send(uuid, uuid),
  messaging.receipt_facts(uuid, uuid), messaging.receipt_state(uuid, uuid),
  messaging.ask_receipt(uuid, uuid, text), messaging.receipt_page(uuid, uuid, text)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.receipt_state(uuid, uuid), messaging.ask_receipt(uuid, uuid, text),
  messaging.receipt_page(uuid, uuid, text)
  to jovi_api;

-- A receipt a close queued before this migration still goes out: it counts as asked for, so the owner can't
-- send a second one beside it. Its sendId is the event's id: the email keeps its idempotency key.
insert into messaging.receipt_sends as s (business_id, job_id, asked_at)
select distinct o.business_id, (o.payload ->> 'jobId')::uuid, now()
  from platform.outbox o
 where o.name = 'JobDone' and o.state = 'waiting'
   and messaging.receipt_email(o.business_id, (o.payload ->> 'jobId')::uuid, (o.payload ->> 'eventId')::uuid)
         ->> 'outcome' = 'send'
on conflict (business_id, job_id) do nothing;
update platform.outbox o set payload = o.payload || jsonb_build_object('sendId', o.payload ->> 'eventId')
 where o.name = 'JobDone' and o.state = 'waiting'
   and exists (select 1 from messaging.receipt_sends s
                where s.business_id = o.business_id and s.job_id = (o.payload ->> 'jobId')::uuid);
