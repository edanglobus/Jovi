-- B420: Today also shows open offers, the team and two business settings, so these three tables
-- send the same live signal (B122, B413), only for the columns the board answer reads.
-- Spec: agent-os/specs/2026-12-22-2109-today-live-more
-- Every signal now runs at commit, and writes the row once: the business's one signal row is then
-- the last lock a transaction takes, so two writers can't wait on each other through it. Before,
-- turning a tech off while they set off on a job could deadlock.

-- Swapping triggers on busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- A new business gets its row when the owner's membership is made. With a row always there, a
-- signal only updates it and never waits on the business row (foreign key).
insert into jobs.board_changes (business_id)
  select b.id from identity.businesses b
  on conflict (business_id) do nothing;

-- As before (B122), but one transaction writes the row once. Updating a row the same transaction
-- wrote makes Postgres check the foreign key again: that waits on the business row, which a
-- settings change holds while it waits for this one. xmin is the transaction that wrote the row;
-- the time alone could match another transaction's, and that signal must not be skipped.
-- No signal for a business deleted by hand in the same transaction (a plain read, no lock).
create or replace function jobs.signal_board_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into jobs.board_changes (business_id, changed_at)
  select b.id, now() from identity.businesses b
   where b.id = coalesce(new.business_id, old.business_id)
  on conflict (business_id) do update set changed_at = excluded.changed_at
    where board_changes.changed_at is distinct from excluded.changed_at
       or board_changes.xmin is distinct from pg_current_xact_id()::xid;
  return null;
end
$$;

-- The same for the one table whose id is the business.
create function jobs.signal_business_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into jobs.board_changes (business_id, changed_at)
  select b.id, now() from identity.businesses b where b.id = new.id
  on conflict (business_id) do update set changed_at = excluded.changed_at
    where board_changes.changed_at is distinct from excluded.changed_at
       or board_changes.xmin is distinct from pg_current_xact_id()::xid;
  return null;
end
$$;
revoke execute on function jobs.signal_business_change()
  from public, anon, authenticated, service_role, jovi_api;

-- The older signals, the same events as before, now at commit. A trigger can't be altered to that.
drop trigger signal_board_change on jobs.jobs;
create constraint trigger signal_board_change after insert or update or delete on jobs.jobs
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();

drop trigger signal_board_change on ledger.fix_requests;
create constraint trigger signal_board_change after insert or delete on ledger.fix_requests
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();
drop trigger signal_board_change_on_update on ledger.fix_requests;
create constraint trigger signal_board_change_on_update after update on ledger.fix_requests
  deferrable initially deferred
  for each row
  when (old.answered_at is distinct from new.answered_at
    or old.deleted_at is distinct from new.deleted_at)
  execute function jobs.signal_board_change();

drop trigger signal_board_change on ledger.settlements;
create constraint trigger signal_board_change after insert on ledger.settlements
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();

drop trigger signal_board_change on dispatch.availability;
create constraint trigger signal_board_change after insert or delete on dispatch.availability
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();
drop trigger signal_board_change_on_update on dispatch.availability;
create constraint trigger signal_board_change_on_update after update on dispatch.availability
  deferrable initially deferred
  for each row
  when (old.available is distinct from new.available)
  execute function jobs.signal_board_change();

-- Today counts open offers. Sent again, or one closed answer to another: no signal.
create constraint trigger signal_board_change after insert or delete on dispatch.job_offers
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();
create constraint trigger signal_board_change_on_update after update on dispatch.job_offers
  deferrable initially deferred
  for each row
  when ((old.answer is null) is distinct from (new.answer is null))
  execute function jobs.signal_board_change();

-- Who is on the tech list. A percent alone: no signal.
create constraint trigger signal_board_change after insert or delete on identity.memberships
  deferrable initially deferred
  for each row execute function jobs.signal_board_change();
create constraint trigger signal_board_change_on_update after update on identity.memberships
  deferrable initially deferred
  for each row
  when (old.active is distinct from new.active
    or old.deleted_at is distinct from new.deleted_at
    or old.role_id is distinct from new.role_id)
  execute function jobs.signal_board_change();

-- Which day today is, and when to settle up. No signal on close: nobody may read it any more.
create constraint trigger signal_board_change_on_update after update on identity.businesses
  deferrable initially deferred
  for each row
  when (old.time_zone is distinct from new.time_zone
    or old.settle_up_weekday is distinct from new.settle_up_weekday)
  execute function jobs.signal_business_change();
