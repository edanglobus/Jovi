-- B413: Today also shows techs' questions, balances and who takes jobs, so these three tables send
-- the same live signal as jobs.jobs (B122). Triggers only: who reads the signal does not change.

-- An erase only clears the note, which changes nothing on Today: no signal.
create trigger signal_board_change after insert or delete on ledger.fix_requests
  for each row execute function jobs.signal_board_change();
create trigger signal_board_change_on_update after update on ledger.fix_requests
  for each row
  when (old.answered_at is distinct from new.answered_at
    or old.deleted_at is distinct from new.deleted_at)
  execute function jobs.signal_board_change();

-- One row per settle-up, append-only.
create trigger signal_board_change after insert on ledger.settlements
  for each row execute function jobs.signal_board_change();

-- Saving the same choice again: no signal.
create trigger signal_board_change after insert or delete on dispatch.availability
  for each row execute function jobs.signal_board_change();
create trigger signal_board_change_on_update after update on dispatch.availability
  for each row
  when (old.available is distinct from new.available)
  execute function jobs.signal_board_change();
