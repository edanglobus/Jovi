-- B467: an event or a queue item can wait for a later day, as an email over the daily cap does.
-- Waiting is not failing: the claim's try is given back, so a row that waits never gives up.
-- Spec: agent-os/specs/2026-12-23-1045-daily-email-cap

-- Only a waiting row moves, as in event_failed: another deliverer may have ended it meanwhile.
-- 25 hours is the longest wait to the next UTC midnight, with room for clocks that differ, so a
-- wrong time never hides a row for long.
create function platform.event_later(id uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if event_later.at is null or event_later.at > now() + interval '25 hours' then
    raise exception 'event_later: at must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update platform.outbox o
     set next_try_at = event_later.at, attempts = greatest(o.attempts - 1, 0)
   where o.id = event_later.id and o.state = 'waiting';
end
$$;

-- The same for a queue item.
create function platform.queue_later(id uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if queue_later.at is null or queue_later.at > now() + interval '25 hours' then
    raise exception 'queue_later: at must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update platform.queue q
     set run_at = queue_later.at, tries = greatest(q.tries - 1, 0)
   where q.id = queue_later.id and q.state = 'waiting';
end
$$;

revoke execute on function platform.event_later(uuid, timestamptz),
  platform.queue_later(uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function platform.event_later(uuid, timestamptz),
  platform.queue_later(uuid, timestamptz)
  to jovi_api;
