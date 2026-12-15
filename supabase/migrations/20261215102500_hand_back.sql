-- Tech hands back an accepted job (B115): the job goes back to Unassigned (new, no tech) with a
-- reason, the office is notified, and the owner can send or assign it again.
-- Spec: agent-os/specs/2026-12-15-1025-hand-back

-- The holder's offer of a handed-back job answers handed_back: they are not offered it again.
-- not valid, then validate: the add takes only a short lock, the check runs after it.
alter table dispatch.job_offers drop constraint job_offers_answer_check;
alter table dispatch.job_offers add constraint job_offers_answer_check
  check (answer in ('accepted', 'declined', 'taken', 'canceled', 'handed_back')) not valid;
alter table dispatch.job_offers validate constraint job_offers_answer_check;

-- Same list as notificationCategories in @jovi/shared, plus job_handed_back (owner).
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'job_taken', 'job_not_taken', 'job_handed_back', 'job_closed', 'job_stuck', 'evening_summary')
$$;

-- One row per hand-back, so a job given back twice keeps both reasons. Append-only, like
-- jobs.job_events: rows come only from dispatch.hand_back.
create table dispatch.hand_backs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  tech_id uuid not null references identity.users (id),
  reason text not null check (char_length(reason) between 1 and 300 and reason = btrim(reason)),
  from_status text not null check (from_status in ('accepted', 'on_the_way')),
  -- clock time, so two hand-backs in one transaction keep their order.
  created_at timestamptz not null default clock_timestamp(),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);
create index hand_backs_business_job on dispatch.hand_backs (business_id, job_id, created_at);
create index hand_backs_tech on dispatch.hand_backs (tech_id);

create function dispatch.refuse_hand_back_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'dispatch.hand_backs is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on dispatch.hand_backs
  for each row execute function dispatch.refuse_hand_back_change();
create trigger refuse_truncate before truncate on dispatch.hand_backs
  for each statement execute function dispatch.refuse_hand_back_change();

create trigger audit after insert or update or delete on dispatch.hand_backs
  for each row execute function audit.capture_change();
-- The reason is free text the tech typed: personal, so the audit log keeps only "changed".
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.hand_backs', 'id', false),
  ('dispatch.hand_backs', 'business_id', false),
  ('dispatch.hand_backs', 'job_id', false),
  ('dispatch.hand_backs', 'tech_id', false),
  ('dispatch.hand_backs', 'reason', true),
  ('dispatch.hand_backs', 'from_status', false),
  ('dispatch.hand_backs', 'created_at', false);

alter table dispatch.hand_backs enable row level security;
grant select on dispatch.hand_backs to authenticated, service_role;
-- A tech reads their own hand-backs where they are active; whoever sees every job reads the
-- business's (the owner screen that shows the reason comes later).
create policy hand_backs_read on dispatch.hand_backs for select to authenticated
  using ((tech_id = (select auth.uid())
          and business_id = any ((select platform.my_business_ids())::uuid[]))
         or (select platform.can(business_id, 'job.view_all')));

-- A move back to new is legal only inside jobs.take_back, which sets jobs.taking_back to the
-- job's id for its one update. Same function as 20261214030000 otherwise. This trigger is a
-- definer, so it can't see who updates: jobs.guard_taking_back (below) checks that.
create or replace function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status)
       and not (new.status = 'new' and old.status in ('accepted', 'on_the_way')
                and coalesce(current_setting('jobs.taking_back', true), '') = new.id::text) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;

-- Only service_role has UPDATE on jobs.jobs (app roles have none), so only it could set
-- jobs.taking_back itself. Like the jobs.correcting door, the flag counts only when the update
-- runs as the role that owns jobs.take_back. Invoker, so current_user is the updater.
create function jobs.guard_taking_back() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('jobs.taking_back', true), '') <> ''
     and current_user <> (select r.rolname from pg_catalog.pg_proc p
                            join pg_catalog.pg_roles r on r.oid = p.proowner
                           where p.oid = 'jobs.take_back(uuid,uuid,text[])'::pg_catalog.regprocedure) then
    raise exception 'jobs.taking_back is set only by jobs.take_back'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;

-- Door for dispatch, twin of jobs.give_to: the tech's job goes back to new with no tech, only
-- while that tech holds it in one of from_statuses. Answers the status it left, or null.
-- Callers hold the row lock from jobs.dispatch_view. The status trigger writes the event, with
-- the caller as its user. Granted to no one.
create function jobs.take_back(job uuid, tech uuid, from_statuses text[]) returns text
language plpgsql set search_path = '' as $$
declare
  was text;
begin
  select j.status into was from jobs.jobs j
   where j.id = take_back.job and j.deleted_at is null and j.tech_id = take_back.tech
     and j.status = any (take_back.from_statuses)
     for update;
  if was is null then
    return null;
  end if;
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.taking_back', take_back.job::text, true);
  update jobs.jobs j set status = 'new', tech_id = null, accepted_at = null
   where j.id = take_back.job;
  perform pg_catalog.set_config('jobs.taking_back', '', true);
  return was;
end
$$;
create trigger guard_taking_back before update of status on jobs.jobs
  for each row execute function jobs.guard_taking_back();

-- Door for messaging: when the tech's open offer on the job was last sent (null: none open).
-- Granted to no one.
create function dispatch.open_offer_sent_at(business uuid, job uuid, tech uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select o.sent_at from dispatch.job_offers o
   where o.business_id = open_offer_sent_at.business and o.job_id = open_offer_sent_at.job
     and o.tech_id = open_offer_sent_at.tech and o.answer is null
$$;

-- Same function as 20261214090000, only the comment changes: an offer sent again (after a
-- hand-back) pushes again, so 20261215102700 drops the one-offer index and notify_offers checks
-- the offer's sent_at instead.
-- Every sender goes through here. Reads the setting in the same statement that writes, so a
-- category turned off stops at once (job_offer is always on). Answers the row, or null when the
-- category is off. Granted to no one: senders are definer functions that decide who gets what
-- from the data, never from the caller.
create or replace function messaging.record(business uuid, recipient uuid, category text, job uuid)
returns messaging.notifications
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  insert into messaging.notifications (business_id, user_id, category, job_id)
    select record.business, record.recipient, record.category, record.job
     where record.category = 'job_offer'
        or coalesce((select s.enabled from messaging.settings s
                      where s.business_id = record.business and s.user_id = record.recipient
                        and s.category = record.category), true)
    on conflict do nothing
    returning * into saved;
  return saved;
end
$$;

-- Same function as 20261215020100, except it skips a tech already notified since the offer was
-- (last) sent, and one job's notifies wait on each other so none pushes twice.
create or replace function messaging.notify_offers(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if not platform.can(notify_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can notify offers'
      using errcode = 'insufficient_privilege';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('messaging.notify_offers:' || notify_offers.job, 0));
  foreach tech in array dispatch.open_offer_tech_ids(notify_offers.business, notify_offers.job) loop
    continue when exists (
      select 1 from messaging.notifications n
       where n.job_id = notify_offers.job and n.user_id = tech and n.category = 'job_offer'
         and n.created_at >= dispatch.open_offer_sent_at(notify_offers.business, notify_offers.job, tech));
    saved := messaging.record(notify_offers.business, tech, 'job_offer', notify_offers.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

-- Same function as 20261215020100, except offers answered taken open again (new sent_at, clock
-- time so a notify in the same transaction sees it as newer). declined and handed_back stay
-- closed: the tech who gave the job back is offered it only by a direct assign.
create or replace function dispatch.send_offers(business uuid, job uuid, techs uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  unavailable uuid[];
  targets uuid[];
  bad jsonb;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(send_offers.business, send_offers.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;

  accepters := identity.accepter_ids(send_offers.business);
  -- A row of a tech who lost job.accept may stay; it is harmless, accepters filters them out.
  unavailable := array(select a.tech_id from dispatch.availability a
                        where a.business_id = send_offers.business and not a.available);
  if techs is null then
    targets := array(select t from unnest(accepters) t
                      where t <> auth.uid() and not (t = any (unavailable)));
  else
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where not (t = any (accepters));
    if bad is not null then
      return jsonb_build_object('outcome', 'bad_techs', 'tech_ids', bad);
    end if;
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where t = any (unavailable);
    if bad is not null then
      return jsonb_build_object('outcome', 'unavailable', 'tech_ids', bad);
    end if;
    targets := array(select distinct t from unnest(techs) t);
  end if;
  if cardinality(targets) = 0 then
    return jsonb_build_object('outcome', 'no_techs');
  end if;

  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    select send_offers.business, send_offers.job, t, auth.uid() from unnest(targets) t
    on conflict (job_id, tech_id) do update
      set answer = null, answered_at = null, sent_at = clock_timestamp(), sent_by = excluded.sent_by
      where dispatch.job_offers.answer = 'taken';
  return jsonb_build_object('outcome', 'sent', 'job', jobs.mark_offered(send_offers.job),
    'offers', dispatch.offers_of(send_offers.job));
end
$$;

-- Same function as 20261215081000, except a handed_back offer answers not_found, like declined.
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer in ('declined', 'canceled', 'handed_back') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer(j) into given from jobs.jobs j
     where j.id = accept_offer.job and j.tech_id = auth.uid() and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    perform dispatch.lock_tech_time(accept_offer.business, auth.uid());
    given := jobs.give_to(accept_offer.job, auth.uid(), array['offered']);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer.job and o.answer is null;
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', customers.contact_by_id(accept_offer.business, (given ->> 'customer_id')::uuid));
end
$$;

-- F17 for the office: one job_handed_back for each job.assign holder except the tech, and a
-- NotificationSaved outbox row for each that pushes now, in the hand-back's transaction.
-- Answers how many were written. Granted to no one: only dispatch.hand_back calls it.
create function messaging.notify_hand_back(business uuid, job uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_hand_back.business, 'job.assign') loop
    continue when holder = notify_hand_back.tech;
    saved := messaging.record(notify_hand_back.business, holder, 'job_handed_back',
                              notify_hand_back.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- Gives back a job the caller holds, before arriving, with a reason. Needs job.accept. Lock
-- order: job row (dispatch_view) -> job (take_back) -> offers, like every dispatch change.
-- Answers {outcome}: handed_back | illegal (arrived, done or canceled) | not_found (no such job,
-- or the caller does not hold it: another tech's job never says it exists).
create function dispatch.hand_back(business uuid, job uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  was text;
begin
  if not platform.can(hand_back.business, 'job.accept') then
    raise exception 'only someone who accepts jobs can give one back'
      using errcode = 'insufficient_privilege';
  end if;
  if hand_back.reason is null or char_length(btrim(hand_back.reason)) not between 1 and 300 then
    raise exception 'a hand-back needs a reason of 1 to 300 characters'
      using errcode = 'invalid_parameter_value';
  end if;
  current := jobs.dispatch_view(hand_back.business, hand_back.job);
  if current is null or (current ->> 'tech_id') is distinct from auth.uid()::text then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  was := jobs.take_back(hand_back.job, auth.uid(), array['accepted', 'on_the_way']);
  if was is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status)
  values (hand_back.business, hand_back.job, auth.uid(), btrim(hand_back.reason), was);
  update dispatch.job_offers o set answer = 'handed_back', answered_at = now()
   where o.job_id = hand_back.job and o.tech_id = auth.uid() and o.answer = 'accepted';
  perform messaging.notify_hand_back(hand_back.business, hand_back.job, auth.uid());
  return jsonb_build_object('outcome', 'handed_back');
end
$$;

revoke execute on function dispatch.refuse_hand_back_change(), jobs.guard_taking_back(),
  jobs.take_back(uuid, uuid, text[]), dispatch.open_offer_sent_at(uuid, uuid, uuid),
  messaging.notify_hand_back(uuid, uuid, uuid), dispatch.hand_back(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.hand_back(uuid, uuid, text) to jovi_api;
