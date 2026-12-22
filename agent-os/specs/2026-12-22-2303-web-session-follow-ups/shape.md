# Shape: Web session follow-ups (B442)

Four small gaps left by `2026-12-22-2004-web-session-order` (B394, B396), from the review of PR 687.
Its four rules, its event order table (rows 1 to 34) and every acceptance line stay as they are.

No new screen, words, route, contract, table, cookie or storage key.

## What changes

| #   | Gap today                                                                                                                                                                                                            | Change                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A box-off tab opens, its refresh fails (503, network) and log in shows, but the session is still in `sessionStorage`. A log out of that person in another tab finds no one signed in here, so a reload signs them in | On the message, with no one signed in, look at the **saved** session. Its person, logged in no later than the press: open and end it in one step, as when a tab is still opening                        |
| 2   | Messages can arrive out of order (a remembered tab sends only after its answer). An older press overwrites a newer one, and a tab still opening then stays signed in                                                 | Keep the later `pressedAt` of each person                                                                                                                                                               |
| 3   | Left-over flag up, Log out is out or failed, and a 401 ends the tab. Log in shows, the retry line is gone, but the browser may still remember the person: a reload signs them in                                     | Once Log out was pressed in a run, neither a 401 nor supabase-js finding the tab's session dead ends that run. The page stays with its button and retry line until the log out works or the tab reloads |
| 4   | Of the older cookies, only the newest 4 are ended at Supabase. The rest are cleared with no trace                                                                                                                    | One `warn` line per request with how many were skipped                                                                                                                                                  |

**Where**: 1 to 3 in `apps/web/src/features/auth/session-owner.ts`, 4 in `endOlder` of
`apps/api/src/modules/identity/application/web-sessions.ts`. `session-end.tsx` needs no change.

- **1** goes through `change(...)` and then `leaveTab()`, so the session run ends and its clean up
  (drafts, saved reads, B390) runs too. Only clearing the storage would leave the person's drafts.
  Don't use `openTab`: it would lower `leftOver`, which a failed look at the cookie must keep up.
  The person comes from the saved access token (`userIdOf`)
- **3** needs one number: the run in which Log out was pressed. A new run makes it void by itself
- **4** logs a count only: no user id, session id or cookie. The field is `skipped`; the logger
  redacts any field with "session" or "cookie" in its name. Nothing skipped, no line

## Event orders considered

"Flag" is `jovi.web-session-left`. Tab 1 is where A presses Log out, unless said.

| #   | What happens, in the order it lands                                                                      | Result                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 35  | Tab 2 (A, box off) opens, its refresh fails, A logs out in tab 1                                         | **New**: tab 2's session is gone, also at Supabase. Reload: log in                                                                                       |
| 36  | A logs out in tab 1 while tab 2's opening refresh is out; then it answers OK, dead or fails              | Ended at the message. supabase-js drops an answer when its stored session changed meanwhile, so nothing is written back. OK is row 34                    |
| 37  | As 35, but the press is from before tab 2's log in, or is B's                                            | Nothing changes: a reload that can refresh opens A                                                                                                       |
| 38  | As 35, while B's log in is on its way in tab 2 (box on or off)                                           | A's saved session ends, B's log in goes on: what it holds is apart from the tab until it is settled                                                      |
| 39  | As 35, while A logs in again in tab 2                                                                    | The old session ends. The new log in is later than the press, so it stays                                                                                |
| 40  | As 38, but B's log in fails after A's held refresh answered                                              | The run is over, so `release` puts nothing of A back in the tab                                                                                          |
| 41  | As 35, and tab 2's look at the cookie is out and answers with a session                                  | Dropped, log in shows; a reload opens whoever the cookie holds. As row 34 today                                                                          |
| 42  | Tab 2 still opening: press at 12:10, then a late message of a press at 12:00; A logged in there at 12:05 | **New**: ends. Today the 12:00 press wins and A stays                                                                                                    |
| 43  | Flag up: Log out is out, a 401 lands, the log out **fails**                                              | **New**: A stays, retry line. A retry that works ends it                                                                                                 |
| 44  | Flag up: as 43, but the log out **works**                                                                | Log in. Supabase answers "already ended" for a dead session, which counts as done                                                                        |
| 45  | Flag up: the log out failed first, then a 401 lands                                                      | **New**: as 43. Else the first poll after the failure takes the line away                                                                                |
| 46  | Flag up: as 43 or 45, but supabase-js finds the session dead and empties the storage                     | **New**: as 43. On the retry only the cookie is left to end                                                                                              |
| 47  | No flag: Log out, then a 401                                                                             | As today: the tab ended at the press                                                                                                                     |
| 48  | Remembered: Log out is out, a 401 lands, its refresh answers 422, the log out fails                      | As today, log in. The 422 means that the session is dead and its cookie cleared, so there is nothing to retry. A late 503 cookie signs no one in (row 7) |
| 49  | Remembered: as 48, but the refresh answers 200, 503 or nothing                                           | As today: same run, so the retry line shows                                                                                                              |
| 50  | A 401 with no Log out pressed in this run, or after a new log in                                         | As today: ends the tab                                                                                                                                   |
| 51  | Flag up in tab 1 with the retry line, then A logs out in tab 2                                           | As today: tab 1 ends too. Ending too much is the safe side (2004 spec)                                                                                   |

## Choices by autopilot

- **Row 43, 45: stay on the page, not log in with a line on it.** A failed log out with the flag up
  already keeps the person signed in (approved in the 2004 spec); this only stops a 401 from undoing
  that. A line on the log in page would be a new state, and there would be no button to retry with
- **A person who works on after a failed log out** and whose session then dies sees reads fail below
  the retry line until they press Log out again or reload. They asked to leave, so that is right
- **A 401 never retries the log out by itself.** It could end a newer log in of the same person from
  another tab (SR 2 of the 2004 spec)
- **4 is only a count.** Ending all of them would let planted cookies cost calls (SR 5)

## Out of scope

- An access token whose `sub` the page can't read gives an empty user id, and then Log out gets a 400
  (a nit on PR 687). It needs a token that our own server signed and the page can't parse. Not in
  the text of B442, so the run decides if it gets a row
- A tab the browser froze or closed during the press hears no message
- A remembered tab whose opening refresh lands after the log out: it shows log in at its next refresh or 401 (B118)
- Two tabs of one person, neither with the flag, whose `endWebSession` fails (2004 spec, Known and left alone)
