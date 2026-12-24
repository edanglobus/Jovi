-- B526: a fair daily email cap for several businesses: whose count an email is on, and turns for
-- emails that wait for the next day.
-- Spec: agent-os/specs/2026-12-24-0430-email-cap-fair

-- The owner who has been in the business longest, so a new co-owner doesn't start a fresh count.
-- Nobody owns it: the business itself. The API only hashes the answer into a counter's key.
create function platform.email_cap_owner(business uuid)
returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.user_id
       from identity.memberships m
       join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
      where m.business_id = email_cap_owner.business and r.key = 'owner'
        and m.active and m.deleted_at is null
      order by m.created_at, m.id
      limit 1),
    email_cap_owner.business)
$$;

revoke execute on function platform.email_cap_owner(uuid)
  from public, anon, authenticated, service_role;
grant execute on function platform.email_cap_owner(uuid) to jovi_api;

-- Rows of one business that wait for the same time go 20 seconds apart (two ticks of the workers'
-- timer), so every business's first one goes before anyone's second. The place is the number of its
-- rows that wait already, at most 100. 34 minutes covers all 100 places (33 minutes 20 seconds).
-- Two instances at the same moment can give one place twice: those two go together, no harm.
-- Same signature and grants as in 20261223228000.
create or replace function platform.event_later(id uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if event_later.at is null or event_later.at > now() + interval '25 hours' then
    raise exception 'event_later: at must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update platform.outbox o
     set next_try_at = event_later.at + interval '20 seconds' * (
           select least(count(*), 100) from platform.outbox w
            where w.business_id = o.business_id and w.state = 'waiting' and w.id <> o.id
              and w.next_try_at >= event_later.at
              and w.next_try_at < event_later.at + interval '34 minutes'),
         attempts = greatest(o.attempts - 1, 0)
   where o.id = event_later.id and o.state = 'waiting';
end
$$;

-- The same for a queue item.
create or replace function platform.queue_later(id uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if queue_later.at is null or queue_later.at > now() + interval '25 hours' then
    raise exception 'queue_later: at must be at most 25 hours ahead' using errcode = '22023';
  end if;
  update platform.queue q
     set run_at = queue_later.at + interval '20 seconds' * (
           select least(count(*), 100) from platform.queue w
            where w.business_id = q.business_id and w.state = 'waiting' and w.id <> q.id
              and w.run_at >= queue_later.at
              and w.run_at < queue_later.at + interval '34 minutes'),
         tries = greatest(q.tries - 1, 0)
   where q.id = queue_later.id and q.state = 'waiting';
end
$$;

-- Due rows go by the time they waited for, not by when they were written. Else, after a sleep (prod
-- scales to zero) everything is due at once and one business's old rows go before anyone's turn.
-- An event that never waited is due the moment it is written, so those keep their order.
-- As in 20261215065000 but for the order. Same signature and grants.
create or replace function platform.claim_events(max integer)
returns setof platform.outbox
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select o.id, o.next_try_at from platform.outbox o
     where o.state = 'waiting' and o.next_try_at <= now()
     order by o.next_try_at, o.created_at, o.id
     limit claim_events.max
       for update skip locked
  ), claimed as (
    update platform.outbox o
       set attempts = o.attempts + 1, next_try_at = now() + interval '60 seconds'
      from picked
     where o.id = picked.id
    returning o.*
  )
  -- picked keeps the time from before the lease.
  select c.* from claimed c join picked p on p.id = c.id
   order by p.next_try_at, c.created_at, c.id;
end
$$;
