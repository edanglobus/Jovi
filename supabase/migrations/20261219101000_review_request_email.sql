-- Review request email 2 to 24 hours after a done close (B127, product spec F6, ADR 0020 points
-- 1 and 4, ADR 0018): the close plans one row, a pg_cron sweep writes ReviewRequestDue to the
-- outbox once the row is 2 hours old, and the messaging listener sends from the facts below.
-- Spec: agent-os/specs/2026-12-19-0215-review-request-email

-- The business's Google Place ID, the review link is built from it. Google's ids are URL safe;
-- anything else is refused so the link can never carry a stray character. Set by hand until the
-- owner screen exists (needs-edan).
alter table identity.businesses add column google_place_id text
  constraint businesses_google_place_id_url_safe
  check (google_place_id ~ '^[A-Za-z0-9_-]{1,255}$');
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'google_place_id', false);

-- One planned review request per done job. queued_at is set when the sweep writes the outbox
-- row, so a row is queued once. No role reads it: only the cron owner and definer functions.
create table messaging.review_requests (
  -- id: the audit log names each row by it.
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  closed_at timestamptz not null,
  queued_at timestamptz,
  created_at timestamptz not null default now(),
  -- One per job; leads with business_id like every index, and serves the foreign key.
  constraint review_requests_one unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);
-- The sweep reads only rows not yet queued, oldest first.
create index review_requests_due on messaging.review_requests (closed_at)
  where queued_at is null;

create trigger audit after insert or update or delete on messaging.review_requests
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.review_requests', 'id', false),
  ('messaging.review_requests', 'business_id', false),
  ('messaging.review_requests', 'job_id', false),
  ('messaging.review_requests', 'closed_at', false),
  ('messaging.review_requests', 'queued_at', false),
  ('messaging.review_requests', 'created_at', false);

alter table messaging.review_requests enable row level security;
revoke all on messaging.review_requests from public, anon, authenticated, service_role, jovi_api;

-- Door of messaging: plans the job's review request (once; done is final). Granted to no one:
-- only the jobs trigger below calls it.
create function messaging.plan_review_request(business uuid, job uuid, closed timestamptz)
returns void
language sql security definer set search_path = '' as $$
  insert into messaging.review_requests (business_id, job_id, closed_at)
  values (plan_review_request.business, plan_review_request.job, plan_review_request.closed)
  on conflict (business_id, job_id) do nothing
$$;

-- On the done event, in the close's transaction (like jobs.queue_receipt, B126). The job's
-- closed_at is already set (the event comes from the job's after update trigger); the event time
-- is only a fallback, as it is a clock time a little later. Granted to no one.
create function jobs.plan_review_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform messaging.plan_review_request(
    new.business_id, new.job_id,
    coalesce((select j.closed_at from jobs.jobs j
               where j.business_id = new.business_id and j.id = new.job_id),
             new.occurred_at));
  return null;
end
$$;

create trigger plan_review_request after insert on jobs.job_events
  for each row when (new.to_status = 'done') execute function jobs.plan_review_request();

-- Queues the review requests closed 2 to 24 hours ago, oldest first, at most 200 a run (B22's
-- limit), one ReviewRequestDue {jobId} outbox row each. Inserts into the outbox directly, as
-- messaging.queue_pushes: the cron job has no caller. Not security definer: the cron job runs it
-- as the owner. Safe to repeat: queued_at is set in the same statement. Answers how many.
create function messaging.sweep_review_requests() returns integer
language sql set search_path = '' as $$
  with due as (
    select r.business_id, r.job_id from messaging.review_requests r
     where r.queued_at is null
       and r.closed_at between now() - interval '24 hours' and now() - interval '2 hours'
     order by r.closed_at
     limit 200
     for update skip locked
  ), queued as (
    update messaging.review_requests r set queued_at = now()
      from due
     where r.business_id = due.business_id and r.job_id = due.job_id
    returning r.business_id, r.job_id
  ), written as (
    insert into platform.outbox (business_id, name, payload, occurred_at)
    select q.business_id, 'ReviewRequestDue', jsonb_build_object('jobId', q.job_id), now()
      from queued q
  )
  select count(*)::integer from queued
$$;

-- Door of identity: the Place ID of a live business, or null. Granted to no one.
create function identity.business_place_id(business uuid) returns text
language sql stable security definer set search_path = '' as $$
  select b.google_place_id from identity.businesses b
   where b.id = business_place_id.business and b.deleted_at is null
$$;

-- What the ReviewRequestDue listener sends from, with no caller (the outbox has none). Answers
-- {outcome: send, to, name, address, suppressed, placeId} (address may be null and suppressed
-- true: the API skips both) or {outcome: skipped, reason: not_found | no_email | no_place_id |
-- too_late}. not_found: business or job gone, of another business, or not done.
create function messaging.review_request_email(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(review_request_email.business);
  facts jsonb;
  email text;
  place text;
begin
  if target is null then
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
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = review_request_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'placeId', place);
end
$$;

revoke execute on function messaging.plan_review_request(uuid, uuid, timestamptz),
  jobs.plan_review_request(), messaging.sweep_review_requests(),
  identity.business_place_id(uuid), messaging.review_request_email(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.review_request_email(uuid, uuid) to jovi_api;

-- Every 10 minutes (5, 15, ... past the hour). cron.schedule replaces a job of the same name.
select cron.schedule(
  'queue-review-requests',
  '5-55/10 * * * *',
  'select messaging.sweep_review_requests()'
);
