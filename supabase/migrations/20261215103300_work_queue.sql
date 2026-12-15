-- Background work queue (B172): slow work leaves the request. A queue item is written in the
-- caller's transaction (like the outbox), and the API worker runs one handler per kind.
-- Spec: agent-os/specs/2026-12-15-1030-job-queue

-- One row per queue item. A signal-like table: ids only, no personal data, no soft delete, no
-- audit trigger (every claim would write an audit row; audit-and-delete.md). Done rows stay; a
-- later pg_cron job deletes old ones.
create table platform.queue (
  id uuid primary key default gen_random_uuid(),
  -- restrict, like the outbox: a business with queue items is never deleted from under them.
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- Lower case words with dots and underscores, for example exports.build.
  kind text not null check (kind ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$'),
  -- Ids only: 1 KB is far above any ids-only payload and stops a whole record.
  payload jsonb not null check (octet_length(payload::text) <= 1024),
  -- When the item may run next: first run, end of a lease or end of a backoff.
  run_at timestamptz not null default now(),
  state text not null default 'waiting' check (state in ('waiting', 'done', 'parked')),
  tries integer not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  -- Error class and message, cut to 500 chars; never a payload value.
  last_error text check (char_length(last_error) <= 500)
);
-- claim_queue reads due waiting rows in (run_at, id) order and stops at `max`.
create index queue_due on platform.queue (run_at, id) where state = 'waiting';
create index on platform.queue (business_id);

-- Only the API touches rows, through the functions below: RLS on, no policy, no grant to the app
-- or to jovi_api (rls.md, like platform.outbox). SQL running as the owner (pg_cron) inserts directly.
alter table platform.queue enable row level security;
grant select, insert, update, delete on platform.queue to service_role;

-- Adds one queue item in the caller's transaction, so it commits or rolls back with the change.
-- Only for a business the caller is in. Answers the id.
create function platform.enqueue(business uuid, kind text, payload jsonb,
                                 run_at timestamptz default now())
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  if not (enqueue.business = any (platform.my_business_ids())) then
    raise exception 'only a member of the business can add its queue items'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.queue (business_id, kind, payload, run_at)
  values (enqueue.business, enqueue.kind, enqueue.payload, coalesce(enqueue.run_at, now()))
  returning id into saved;
  return saved;
end
$$;

-- Hands out up to `max` due rows, oldest run_at first. Each gets one more try and a 10 minute
-- lease (a big export takes longer than an event): a worker that dies gives the row back, and
-- skip locked keeps two API instances from taking the same row at once. A due waiting row that
-- already has 5 tries crashed or hung the worker on its last lease (queue_failed parks the
-- others): it is parked here and answered once as 'parked', so the API reports it, not runs it.
create function platform.claim_queue(max integer)
returns setof platform.queue
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select q.id, q.run_at, q.tries >= 5 as worn_out from platform.queue q
     where q.state = 'waiting' and q.run_at <= now()
     order by q.run_at, q.id
     limit claim_queue.max
       for update skip locked
  ), claimed as (
    update platform.queue q
       set tries = case when picked.worn_out then q.tries else q.tries + 1 end,
           run_at = case when picked.worn_out then q.run_at else now() + interval '10 minutes' end,
           state = case when picked.worn_out then 'parked' else 'waiting' end,
           last_error = case when picked.worn_out then 'lease ran out after 5 tries' else q.last_error end
      from picked
     where q.id = picked.id
    returning q.*
  )
  -- Answered in the run_at order the rows had before the claim moved it.
  select c.* from claimed c join picked p on p.id = c.id order by p.run_at, p.id;
end
$$;

-- The handler finished: the row is never claimed again. Only a waiting row: a parked row stays
-- parked.
create function platform.queue_done(id uuid)
returns void
language sql security definer set search_path = '' as $$
  update platform.queue q set state = 'done', done_at = now(), last_error = null
   where q.id = queue_done.id and q.state = 'waiting'
$$;

-- The handler threw: try again after 30 s doubling (30 s, 1, 2, 4 min); at 5 tries the row is
-- parked and the API reports it. Only a waiting row: a late failure must not undo a done row.
-- Answers the new state ('waiting' or 'parked'), or null when the row was not waiting.
create function platform.queue_failed(id uuid, error text)
returns text
language sql security definer set search_path = '' as $$
  update platform.queue q
     set last_error = left(queue_failed.error, 500),
         state = case when q.tries >= 5 then 'parked' else 'waiting' end,
         run_at = case when q.tries >= 5 then q.run_at
                       else now() + make_interval(secs => 30 * 2 ^ greatest(q.tries - 1, 0)) end
   where q.id = queue_failed.id and q.state = 'waiting'
  returning q.state
$$;

revoke execute on function platform.enqueue(uuid, text, jsonb, timestamptz),
  platform.claim_queue(integer), platform.queue_done(uuid), platform.queue_failed(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function platform.enqueue(uuid, text, jsonb, timestamptz),
  platform.claim_queue(integer), platform.queue_done(uuid), platform.queue_failed(uuid, text)
  to jovi_api;
