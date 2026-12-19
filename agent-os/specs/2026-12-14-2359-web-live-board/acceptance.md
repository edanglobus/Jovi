# Acceptance: Web dashboard live through Supabase Realtime (B122)

Source: product spec F7 ("Live via Supabase Realtime. Same screen on the owner web"),
`reference/v0-acceptance.md` F3 ("The owner sees the change on the board within 5 seconds
without refresh"), backlog B20 ("realtime under 5 s"). Logic in `features/dashboard/live.ts`
(node tests), the hook with a fake `LiveJobs` (`*.dom.test.tsx`), the DB in pgTAP.

## Subscribe

- [x] Given the dashboard shows business A, when it mounts, then it watches job changes of business A only (`jobs.board_changes`, filter `business_id=eq.A`)
- [x] Given the dashboard is watching, when the person leaves the dashboard, then the watch stops
- [x] Given the dashboard is watching, when the person logs out, then the watch stops and no new one starts
- [x] Given no business giving `job.view_all`, when the dashboard shows, then nothing is watched
- [x] Given no Supabase in config, when the dashboard shows, then the watch stays down and the board is asked every 4 s

## Live changes (F3: within 5 seconds)

- [x] Given the watch is live and the tab visible, when a job of the business changes, then the board is asked again at once
- [x] Given the watch is live and balances are shown, when a job changes, then balances are asked again with the board
- [x] Given an event with a row payload, when it arrives, then nothing from the payload is used (only the ask again)
- [x] Given the board was just asked for an event, when 4 more events come within 1 second, then the board is asked once more at the end of that second, not 4 times
- [x] Given the tab is hidden, when a job changes, then the board is not asked until the tab is visible, then it is asked once
- [x] Given an event, then hide, then 1 s passes, then the board is asked nothing until shown
- [x] Given the board answered 403 or 404, when a job changes, then the board is not asked

## Poll fallback

- [x] Given the watch is connecting or down and the tab visible, when time passes, then the board is asked every 4 s
- [x] Given the watch is live and the tab visible, when time passes with no event, then the board is asked every 60 s, not every 4 s
- [x] Given the watch was connecting or down, when it becomes live, then the board is asked once at once
- [x] Given the watch is live, when it goes down, then the 4 s poll starts again
- [x] Given the tab is hidden, when time passes, then the board is not asked (live or not)

## Database (pgTAP)

- [x] Given the migrations ran, when the `supabase_realtime` publication is read, then it holds `jobs.board_changes` exactly once
- [x] Given the migrations ran, when the `supabase_realtime` publication is read, then `jobs.jobs` is not in it (whole rows hold personal data, ADR 0011)
- [x] Given `jobs.board_changes`, when its columns are read, then it has `business_id` and `changed_at` only
- [x] Given a job of A is created, changed or soft deleted, when `jobs.board_changes` is read, then A's row is there (and B's is not)

## Permissions

- [x] Given owner A, when they read `jobs.board_changes` as `authenticated`, then they see only A's row; owner B sees only B's
- [x] Given a tech of A without `job.view_all`, when they read `jobs.board_changes`, then they see no rows
- [x] Given `anon`, when it reads `jobs.board_changes`, then it is refused
- [x] Given an owner, when they insert, update or delete `jobs.board_changes`, then it is refused

## Out of scope

- Phone app board on Realtime (mobile still polls; own backlog row if wanted)
- Realtime for offers, ledger and balances tables (60 s check covers them on the web)
- Showing a "live" or "connecting" mark on the page (no design for it)
- Calendar page live updates (B104 owns it)
- Any change to `/v1/board`, `jobs.jobs` columns, policies, grants or indexes (only the new trigger), the access token hook
