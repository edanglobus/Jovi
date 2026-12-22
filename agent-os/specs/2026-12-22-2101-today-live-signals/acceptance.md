# Acceptance: Today refreshes live on questions, settle-ups and availability (B413)

Source: `reference/product-spec.md` F7 ("Live via Supabase Realtime. Same screen on the owner web").
Each line is one pgTAP test in `supabase/tests/today_live_signals.sql`. "Signals" means: the
business's `jobs.board_changes` row is cleared, the write runs, and that business's row, and no other
business's, is back.

## Questions

- [x] Given a done job, when its tech asks for a fix, then their business signals
- [x] Given an open ask, when the tech asks again, then nothing signals
- [x] Given an open ask, when it is marked answered, then its business signals
- [x] Given an open ask, when it is soft deleted, then its business signals
- [x] Given an ask, when it is hard deleted, then its business signals
- [x] Given an ask with a note, when only the note is cleared (erase), then nothing signals

## Settle-ups

- [x] Given a tech with entries not settled, when the owner settles up, then the business signals
- [x] Given a tech with nothing to settle, when the owner settles up, then nothing signals
- [x] Given a done job, when the owner corrects its amount, then the business signals (true before this item, through the job)

## Availability

- [x] Given a tech with no saved choice, when they turn offers off, then their business signals
- [x] Given a tech who is off, when they turn offers on, then their business signals
- [x] Given a tech who is off, when they save off again, then nothing signals
- [x] Given a tech who is off, when their row is deleted, then their business signals

## Permissions

- [x] Given a question, a settle-up and an availability change in business A, when the owner of A reads `jobs.board_changes`, then they see A's row, and the owner of B sees none of it
- [x] Given the same, when the tech who asked, was settled or changed availability reads it, then they see no row
- [x] Given the same, when the row is read, then it has `business_id` and `changed_at` only
- [x] Given the `supabase_realtime` publication, when it is read, then `jobs.board_changes` is still its only table

## Contract text

- [x] Given the API docs, when `question`, `balance` and `techsOweCents` are read, then they name both `balance.view_all` and `balance.view_own` (text only, no test)

## Out of scope

- The phone on Realtime: it asks every 4 seconds
- A signal for offers, team changes (join, turn off, rename, role) and business settings: the 60
  second check still covers them on the web
- A signal of its own for people with balance rights (see "Who receives it" in `shape.md`)
