-- Customer emails say more (B946): who they are for, what the job is and the phone to call. Same signatures, so
-- the grants stay; an older API drops the new fields.
-- No refusal of a signed-in caller: a move's untold mark and a receipt's wait read these in the person's own call.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look

create or replace function jobs.on_the_way_job(business uuid, job uuid, event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'status',
           case when exists (select 1 from jobs.job_events n
                              where n.business_id = j.business_id and n.job_id = j.id
                                and n.seq > e.seq)
                then 'stale' else j.status end,
           'techId', j.tech_id, 'customerId', j.customer_id, 'address', j.address,
           'scheduledAt', j.scheduled_at,
           'title', (select t.name from jobs.job_types t
                      where t.business_id = j.business_id and t.id = j.job_type_id))
    from jobs.jobs j
    join jobs.job_events e on e.business_id = j.business_id and e.job_id = j.id
   where j.business_id = on_the_way_job.business and j.id = on_the_way_job.job
     and j.deleted_at is null
     and e.id = on_the_way_job.event and e.to_status = 'on_the_way'
$$;

create or replace function messaging.on_the_way_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(on_the_way_email.business);
  shown jsonb := identity.business_for_receipt(on_the_way_email.business);
  facts jsonb;
  email text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.on_the_way_job(on_the_way_email.business, on_the_way_email.job,
                               on_the_way_email.event);
  if facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if facts ->> 'status' <> 'on_the_way' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_on_the_way');
  end if;
  email := customers.email_of(on_the_way_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'techName', identity.member_name(on_the_way_email.business, (facts ->> 'techId')::uuid),
    'customerName', customers.person_name_of(on_the_way_email.business, (facts ->> 'customerId')::uuid),
    'title', facts ->> 'title',
    'jobAddress', facts ->> 'address',
    'scheduledAt', facts -> 'scheduledAt',
    'timeZone', shown ->> 'timeZone',
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = on_the_way_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'logoId', files.current_logo(on_the_way_email.business));
end
$$;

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
    'customerName', customers.person_name_of(receipt_email.business, (facts ->> 'customerId')::uuid),
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'taxCents', (facts -> 'taxCents'),
    'paymentMethod', facts ->> 'paymentMethod',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

create or replace function messaging.review_request_email(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(review_request_email.business);
  shown jsonb := identity.business_for_receipt(review_request_email.business);
  facts jsonb;
  email text;
  place text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(review_request_email.business, review_request_email.job);
  if facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  -- Fails closed: a late outbox delivery, or a done job with no close time, never sends.
  if facts ->> 'closedAt' is null
     or now() > (facts ->> 'closedAt')::timestamptz + interval '24 hours' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'too_late');
  end if;
  email := customers.email_of(review_request_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  place := identity.business_place_id(review_request_email.business);
  if place is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_place_id');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'customerName', customers.person_name_of(review_request_email.business, (facts ->> 'customerId')::uuid),
    'techName', identity.member_name(review_request_email.business, (facts ->> 'techId')::uuid),
    'name', target ->> 'name',
    'phone', shown ->> 'phone',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = review_request_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'placeId', place,
    'logoId', files.current_logo(review_request_email.business));
end
$$;
