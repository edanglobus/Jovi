-- Receipt email and receipt page on close (B126, product spec F6, ADR 0020 points 1, 4 and 5):
-- a JobDone outbox row for each done close, the facts the messaging listener sends from, and
-- the facts the receipt page shows. No new table: the page reads live rows.
-- Spec: agent-os/specs/2026-12-19-0135-receipt-email

-- Writes JobDone {jobId, eventId} in the same transaction as the done job event (the close's
-- transaction, where B124 saves the customer email too), like jobs.queue_on_the_way (B128).
-- Done is final, so a job has at most one. Granted to no one.
create function jobs.queue_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (new.business_id, 'JobDone',
          jsonb_build_object('jobId', new.job_id, 'eventId', new.id), new.occurred_at);
  return null;
end
$$;

create trigger queue_receipt after insert on jobs.job_events
  for each row when (new.to_status = 'done') execute function jobs.queue_receipt();

-- Door of jobs: what a receipt shows of a live done job of the business, with the id of its done
-- event, or null. Amount and method are the live ones (an owner correction shows). No parts,
-- shares or percents. Granted to no one.
create function jobs.receipt_job(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'number', j.number,
           'title', (select t.name from jobs.job_types t
                      where t.business_id = j.business_id and t.id = j.job_type_id),
           'address', j.address, 'amountCents', j.amount_cents,
           'paymentMethod', j.payment_method, 'closedAt', j.closed_at,
           'techId', j.tech_id, 'customerId', j.customer_id,
           'eventId', (select e.id from jobs.job_events e
                        where e.business_id = j.business_id and e.job_id = j.id
                          and e.to_status = 'done'
                        order by e.seq desc limit 1))
    from jobs.jobs j
   where j.business_id = receipt_job.business and j.id = receipt_job.job
     and j.deleted_at is null and j.status = 'done'
$$;

-- Door of customers: the saved name of a live customer of the business, or null (erased: null).
-- Granted to no one.
create function customers.name_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.name from customers.customers c
   where c.id = name_of.customer and c.business_id = name_of.business and c.deleted_at is null
$$;

-- Door of identity: the name, phone and time zone of a live business, or null. Granted to no one.
create function identity.business_for_receipt(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', b.name, 'phone', b.phone, 'timeZone', b.time_zone)
    from identity.businesses b
   where b.id = business_for_receipt.business and b.deleted_at is null
$$;

-- What the JobDone listener sends from, with no caller (the outbox has none). Answers
-- {outcome: send, to, name, address, suppressed, number, title, amountCents, closedAt, timeZone}
-- (address may be null: the API skips; suppressed still gets a receipt) or {outcome: skipped,
-- reason: not_found | no_email}. not_found: business or job gone, of another business, not
-- done, or the event is not this job's done event.
create function messaging.receipt_email(business uuid, job uuid, event uuid) returns jsonb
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
  email := customers.email_of(receipt_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone');
end
$$;

-- What the receipt page shows, with no caller, after the API checked the link token. Answers
-- {outcome: found, business: {name, phone}, number, closedAt, timeZone, customerName, address,
-- title, amountCents, paymentMethod, techName} (full names: the API shortens them), {outcome:
-- expired, business: {name, phone}} more than 7 days after the close (design README: no address,
-- no tech; also when the close time is missing), or {outcome: not_found}.
create function messaging.receipt_page(business uuid, job uuid) returns jsonb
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
  -- Fails closed: a done job with no close time counts as expired. The only expiry check.
  if facts ->> 'closedAt' is null
     or now() > (facts ->> 'closedAt')::timestamptz + interval '7 days' then
    return jsonb_build_object('outcome', 'expired',
                              'business', jsonb_build_object('name', shown ->> 'name',
                                                             'phone', shown ->> 'phone'));
  end if;
  return jsonb_build_object(
    'outcome', 'found',
    'business', jsonb_build_object('name', shown ->> 'name', 'phone', shown ->> 'phone'),
    'number', facts -> 'number',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.name_of(receipt_page.business, (facts ->> 'customerId')::uuid),
    'address', facts ->> 'address',
    'title', facts ->> 'title',
    'amountCents', facts -> 'amountCents',
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid));
end
$$;

revoke execute on function jobs.queue_receipt(), jobs.receipt_job(uuid, uuid),
  customers.name_of(uuid, uuid), identity.business_for_receipt(uuid),
  messaging.receipt_email(uuid, uuid, uuid), messaging.receipt_page(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function messaging.receipt_email(uuid, uuid, uuid),
  messaging.receipt_page(uuid, uuid) to jovi_api;
