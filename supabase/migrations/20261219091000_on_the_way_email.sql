-- "On the way" email to the customer (B128, ADR 0020 points 1 and 4): a JobMovedOnTheWay
-- outbox row for each move to on_the_way, and the facts the messaging listener sends from.
-- Spec: agent-os/specs/2026-12-19-0026-on-the-way-email

-- Insert order of job events: occurred_at can tie (one instant, or a time given by hand), this
-- cannot. Events of one job are made under the job's row lock, so seq order is their order.
alter table jobs.job_events add column seq bigint generated always as identity;
create index job_events_business_job_seq on jobs.job_events (business_id, job_id, seq);
insert into audit.columns (table_name, column_name, personal) values ('jobs.job_events', 'seq', false);

-- Writes JobMovedOnTheWay {jobId, eventId} in the same transaction as the job event, so every
-- way into on_the_way is covered and jobs.move_status stays as is. A move to the status the job
-- already has writes no event, so no row either. Inserts directly: platform.add_event checks
-- the caller's membership, which this trigger need not repeat (like messaging.queue_pushes).
-- Granted to no one.
create function jobs.queue_on_the_way() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (new.business_id, 'JobMovedOnTheWay',
          jsonb_build_object('jobId', new.job_id, 'eventId', new.id), new.occurred_at);
  return null;
end
$$;

create trigger queue_on_the_way after insert on jobs.job_events
  for each row when (new.to_status = 'on_the_way') execute function jobs.queue_on_the_way();

-- Door of jobs: {status, techId, customerId} of a live job of the business, when the event is
-- this job's on_the_way event. status is 'stale' when a newer event of the job came after it
-- (taken back and moved again: the newer event sends). Null otherwise. Granted to no one.
create function jobs.on_the_way_job(business uuid, job uuid, event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'status',
           case when exists (select 1 from jobs.job_events n
                              where n.business_id = j.business_id and n.job_id = j.id
                                and n.seq > e.seq)
                then 'stale' else j.status end,
           'techId', j.tech_id, 'customerId', j.customer_id)
    from jobs.jobs j
    join jobs.job_events e on e.business_id = j.business_id and e.job_id = j.id
   where j.business_id = on_the_way_job.business and j.id = on_the_way_job.job
     and j.deleted_at is null
     and e.id = on_the_way_job.event and e.to_status = 'on_the_way'
$$;

-- Door of customers: the saved email of a live customer of the business, or null.
-- Granted to no one.
create function customers.email_of(business uuid, customer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.email from customers.customers c
   where c.id = email_of.customer and c.business_id = email_of.business
     and c.deleted_at is null
$$;

-- What the listener sends from, with no caller (the outbox has none; a tech has no
-- customer.view). Answers {outcome: send, to, techName, name, address, suppressed} (techName
-- and address may be null; the API skips suppressed and no address) or {outcome: skipped,
-- reason: not_found | not_on_the_way | no_email}.
create function messaging.on_the_way_email(business uuid, job uuid, event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(on_the_way_email.business);
  facts jsonb;
  email text;
begin
  if target is null then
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
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = on_the_way_email.business
                             and s.email_hash = messaging.email_hash(email)));
end
$$;

revoke execute on function jobs.queue_on_the_way(), jobs.on_the_way_job(uuid, uuid, uuid),
  customers.email_of(uuid, uuid), messaging.on_the_way_email(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function messaging.on_the_way_email(uuid, uuid, uuid) to jovi_api;
