-- B225: a queue item keeps who asked for it, and platform.claim_queue checks that person's right
-- again, live, before it hands the item out (a role can lose the action between enqueue and run).
-- Spec: agent-os/specs/2026-12-15-2320-queue-requester-check

-- Null: system work, rows that SQL running as the owner inserts directly (pg_cron).
-- restrict, like business_id: users are soft deleted; a soft-deleted user fails person_can.
-- The key and the check are added `not valid` (short lock on an existing table) and validated in
-- 20261215232020; the index is in 20261215232010 (migrations standard).
alter table platform.queue add column requested_by uuid;
alter table platform.queue add constraint queue_requested_by_fkey
  foreign key (requested_by) references identity.users (id) on delete restrict not valid;

-- 'dropped': the requester no longer holds the kind's action. Final like 'done'.
alter table platform.queue drop constraint queue_state_check;
alter table platform.queue add constraint queue_state_check
  check (state in ('waiting', 'done', 'parked', 'dropped')) not valid;

-- The live rule can() used, for a given person, so it is written once. Security invoker and no
-- grant: only definer functions call it, as the owner.
create function platform.person_can(person uuid, business uuid, permission_key text)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1
      from identity.memberships m
      join identity.businesses b on b.id = m.business_id and b.deleted_at is null
      join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.role_permissions rp
        on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
     where m.user_id = person_can.person
       and m.business_id = person_can.business
       and m.active
       and m.deleted_at is null
       and rp.permission_key = person_can.permission_key)
$$;

revoke execute on function platform.person_can(uuid, uuid, text)
  from public, anon, authenticated, service_role, jovi_api;

-- Same answer and grants as before (create or replace keeps them).
create or replace function platform.can(business uuid, permission_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select platform.person_can(auth.uid(), can.business, can.permission_key)
$$;

-- As in 20261215215000, and it now saves who asked (grants kept by create or replace).
create or replace function platform.enqueue(business uuid, kind text, payload jsonb,
                                            run_at timestamptz default now())
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  needed text;
  saved uuid;
begin
  select k.action into needed from platform.queue_kinds k where k.kind = enqueue.kind;
  if needed is null or not platform.can(enqueue.business, needed) then
    raise exception 'the caller''s role does not hold the action for this queue item'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.queue (business_id, kind, payload, run_at, requested_by)
  values (enqueue.business, enqueue.kind, enqueue.payload, coalesce(enqueue.run_at, now()),
          auth.uid())
  returning id into saved;
  return saved;
end
$$;

-- As in 20261215103300, plus the requester check. A picked row whose requester no longer holds
-- the kind's action (or whose kind has no row any more: fail closed) is dropped and not answered.
-- The check comes before the 5-tries park, so a dropped row never pages a person. Every claim
-- checks, so a retry after a backoff checks again too.
create or replace function platform.claim_queue(max integer)
returns setof platform.queue
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select q.id, q.run_at, q.tries >= 5 as worn_out,
           q.requested_by is not null and not coalesce(
             (select platform.person_can(q.requested_by, q.business_id, k.action)
                from platform.queue_kinds k where k.kind = q.kind), false) as no_right
      from platform.queue q
     where q.state = 'waiting' and q.run_at <= now()
     order by q.run_at, q.id
     limit claim_queue.max
       for update skip locked
  ), claimed as (
    update platform.queue q
       set tries = case when picked.worn_out or picked.no_right then q.tries else q.tries + 1 end,
           run_at = case when picked.worn_out or picked.no_right then q.run_at
                         else now() + interval '10 minutes' end,
           state = case when picked.no_right then 'dropped'
                        when picked.worn_out then 'parked' else 'waiting' end,
           done_at = case when picked.no_right then now() else q.done_at end,
           last_error = case when picked.no_right then 'requester no longer holds the action'
                             when picked.worn_out then 'lease ran out after 5 tries'
                             else q.last_error end
      from picked
     where q.id = picked.id
    returning q.*
  )
  -- Answered in the run_at order the rows had before the claim moved it. Dropped rows are not.
  select c.* from claimed c join picked p on p.id = c.id
   where not p.no_right
   order by p.run_at, p.id;
end
$$;

-- As in 20261215160200, and a 'dropped' row is final too, so it is deleted after 7 days like a
-- 'done' row (else dropped rows pile up and their requested_by blocks a user's hard delete).
create or replace function platform.clean_outbox_and_queue()
returns jsonb
language plpgsql set search_path = '' as $$
declare
  deleted_events integer;
  deleted_queue_items integer;
  failed_events integer;
  parked_queue_items integer;
begin
  delete from platform.outbox
   where state = 'delivered' and delivered_at < now() - interval '7 days';
  get diagnostics deleted_events = row_count;

  delete from platform.queue
   where state in ('done', 'dropped') and done_at < now() - interval '7 days';
  get diagnostics deleted_queue_items = row_count;

  select count(*) into failed_events from platform.outbox where state = 'failed';
  select count(*) into parked_queue_items from platform.queue where state = 'parked';

  -- pg_cron keeps only the command tag, so the Postgres log is where stuck rows show again.
  if failed_events + parked_queue_items > 0 then
    raise warning 'outbox cleanup: % failed events, % parked queue items',
      failed_events, parked_queue_items;
  end if;

  return jsonb_build_object(
    'deleted_events', deleted_events,
    'failed_events', failed_events,
    'deleted_queue_items', deleted_queue_items,
    'parked_queue_items', parked_queue_items
  );
end
$$;
