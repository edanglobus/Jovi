# Shape: Web session follow-ups (B442)

Small gaps left by `2026-12-22-2004-web-session-order` (B394, B396), from the review of PR 687.
Its four rules, its event order table (rows 1 to 34) and every acceptance line stay as they are.
"SR" is the security review of this spec (2026-12-22), points 1 to 11, all in here.

No new words, route, contract, table, cookie or storage key. One new state on the web: a small card
made of parts that exist (SR 1).

## What changes

| #   | Gap today                                                                                                                                                                                                            | Change                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | A box-off tab opens, its refresh fails (503, network) and log in shows, but the session is still in `sessionStorage`. A log out of that person in another tab finds no one signed in here, so a reload signs them in | On the message, with no one signed in, look at the **saved** session. Its person, logged in no later than the press: open and end it in one step |
| 2   | Flag up, Log out is out or failed, and a 401 ends the tab. Log in shows and the retry line is gone, but the browser may still remember the person                                                                    | Such a tab **takes the data away** but keeps the retry: see below                                                                                |
| 3   | After that, or after a log out message from another tab, a reload looks at the cookie and signs them in again                                                                                                        | The flag becomes `"2"` at the press. While it is `"2"` this tab never looks at the cookie. The next log in here writes it anew                   |
| 4   | A remembered log out that fails after its run ended (a 401, 422) tells no other tab                                                                                                                                  | The message goes out when the log out worked **or its run is over**: no one is left here to try again                                            |
| 5   | Of the older cookies, only the newest 4 are ended at Supabase. The rest are cleared with no trace                                                                                                                    | One `warn` line per request with how many were skipped                                                                                           |

**Where**: 1 to 4 in `session-owner.ts` and `tab-session.ts` (`apps/web/src/features/auth`), the card
there too and shown by `apps/web/src/session-end.tsx`; 5 in `endOlder` of
`apps/api/src/modules/identity/application/web-sessions.ts`.

**1, the saved session.** It goes through `change(...)` and then `leaveTab()`, so the session run ends
and its clean up (drafts, saved reads, B390) runs too. Don't use `openTab`: it would lower `leftOver`,
which a failed look at the cookie must keep up. The person is the saved `user.id`, not the token.
The message's own `pressedAt` is compared with the saved log in time, also while the tab still opens,
so the `loggedOutAt` map goes and the order of messages stops mattering (SR 7, row 42).

**2, take the data away.** Only for a session kept in the tab with the flag at `"2"` (SR 6). On a 401 for
its token, or supabase-js finding it dead, in one step:

- The owner keeps its run, its person and the flag, so the log out on its way or the retry still counts
- It tells the page "no one". So the session run ends: reads, drafts and mounted pages go. Realtime
  drops the token
- It removes the tokens and the log in time from the tab, and ends them at Supabase. That is one try:
  the retry then has only the cookie left to end
- From then on `read()` answers no one, and a late token from supabase-js is dropped
- `SessionPage` shows the small card **instead of** the app, so no page or setup step is mounted.
  `AuthCard`, title and button `usePhoneApp.logOut` ("Log out"). While the log out is out: the
  button is disabled, no line. Failed: `logOut.failed` as an alert, `logOut.failedBody`, the button works
- The owner says which of the two it is. `useLogOut` can't: its state is lost when the page is mounted again

**3, the flag** `jovi.web-session-left`: `"1"` as today; `"2"`: as `"1"`, and Log out was pressed here. Both
count as "up". It is written before the calls go out. A log out that worked in its own run removes it, a log in rewrites it.
Every other end (a message from another tab) removes a `"1"` and leaves a `"2"` (SR 3). It holds no id.

**5** logs a count only: no user id, session id or cookie. The field is `skipped`; the logger
redacts any field with "session" or "cookie" in its name. Nothing skipped, no line. Unreadable
cookies are cleared and not counted: there is no session to end.

## Event orders considered

"Flag" is `jovi.web-session-left`. Tab 1 is where A presses Log out, unless said. "Card" is the
small card of change 2, with no data and no token left in the tab.

| #   | What happens, in the order it lands                                                                      | Result                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 35  | Tab 2 (A, box off) opens, its refresh fails, A logs out in tab 1                                         | **New**: tab 2's session is gone from the tab at once; ended at Supabase if it can be reached. Reload: log in                                                                                  |
| 36  | A logs out in tab 1 while tab 2's opening refresh is out; then it answers OK, dead or fails              | **New** for "fails". Ended at the message. supabase-js drops an answer when its stored session changed meanwhile, so nothing is written back. OK is row 34                                     |
| 37  | As 35, but the press is from before tab 2's log in, or is B's                                            | Nothing changes: a reload that can refresh opens A                                                                                                                                             |
| 38  | As 35, while B's log in is on its way in tab 2 (box on or off)                                           | A's saved session ends, B's log in goes on: what it holds is apart from the tab until it is settled. The log in page is mounted again, so its fields are empty; B's log in still counts (SR 8) |
| 39  | As 35, while A logs in again in tab 2                                                                    | The old session ends. The new log in is later than the press, so it stays                                                                                                                      |
| 40  | As 38, but B's log in fails after A's held refresh answered                                              | The run is over, so `release` puts nothing of A back in the tab                                                                                                                                |
| 41  | As 35, and tab 2's look at the cookie is out and answers with a session                                  | Dropped, log in shows; a reload opens whoever the cookie holds. As row 34 today                                                                                                                |
| 42  | Tab 2 still opening: press at 12:10, then a late message of a press at 12:00; A logged in there at 12:05 | **New**: ends at the first message; the second finds no one. Today the 12:00 press wins and A stays                                                                                            |
| 43  | Flag up: Log out is out, a 401 lands, the log out **fails**                                              | **New**: card, with the retry line once it failed. A retry that works: log in                                                                                                                  |
| 44  | Flag up: as 43, but the log out **works**                                                                | Card, then log in. No tokens left, or "already ended" from Supabase, counts as done                                                                                                            |
| 45  | Flag up: the log out failed first, then a 401 lands                                                      | **New**: card with the retry line. Else the first poll after the failure takes the line away                                                                                                   |
| 46  | Flag up: as 43 or 45, but supabase-js finds the session dead and empties the storage                     | **New**: as 43 and 45                                                                                                                                                                          |
| 47  | No flag: Log out, then a 401                                                                             | As today: the tab ended at the press                                                                                                                                                           |
| 48  | Remembered: Log out is out, a 401 lands, its refresh answers 422, the log out fails                      | Log in, as today: the 422 means that the session is dead and its cookie cleared. A late 503 cookie signs no one in (row 7). **New**: A's box-off tabs still get the message (SR 4)             |
| 49  | Remembered: as 48, but the refresh answers 200 for A, 503 or nothing                                     | As today: same run, so the retry line shows                                                                                                                                                    |
| 50  | A 401 with no Log out pressed since the log in                                                           | As today: ends the tab                                                                                                                                                                         |
| 51  | Flag up in tab 1 with the retry line or the card, then A logs out in tab 2, whose cookie call may fail   | Tab 1 ends too, as today: ending too much is the safe side (2004 spec). **New**: its `"2"` stays, so a reload shows log in (SR 3)                                                              |
| 52  | As 43 or 45, then a reload while the API is down                                                         | **New**: log in, now and on every later reload of this tab, until someone logs in here (SR 2)                                                                                                  |
| 53  | Flag up, the log out failed, no 401, then a reload                                                       | A is still in the tab, so A opens, as today. The `"2"` is still there: a later 401 is row 45                                                                                                   |
| 54  | Remembered: as 48, but the refresh answers 200 for B (their newer cookie)                                | The tab becomes B's (row 25). A's late log out changes nothing here; A's box-off tabs get the message                                                                                          |
| 55  | Card, then a token that supabase-js had already saved or sent arrives                                    | Dropped: the card stays, no person and no token come back                                                                                                                                      |

## Choices

- **Rows 43, 45, 46: the data goes, the retry stays** (the run, SR 1). First this spec kept the whole
  page up. But they asked to leave: customer data must not stay on screen behind a dead session. Log in alone would hide that the browser may still remember them
- **The flag's value, not a number in memory, says that Log out was pressed** (autopilot). One mark for
  changes 2 and 3, and it is still right after a reload (row 53)
- **A 401 never retries the log out by itself** (autopilot). It could end a newer log in of the same person from
  another tab (SR 2 of the 2004 spec)
- **5 is only a count** (autopilot). Ending all of them would let planted cookies cost calls (SR 5 of the 2004 spec)

## Out of scope

- After a failed log out a **new** tab still opens the person while the cookie lives (row 52): the flag
  is per tab. The card says so: "You are still logged in on this browser"
- An access token whose `sub` the page can't read gives an empty user id, and then Log out gets a 400
  (a nit on PR 687). Not small: a refresh answer holds no other id, so it needs a contract change or a
  new rule for such an answer. It takes a token that our own server signed and the page can't parse
- A tab the browser froze or closed during the press hears no message
- A remembered tab whose opening refresh lands after the log out: it shows log in at its next refresh or 401 (B118)
- A's log out failed (`"2"`), then B logs in with the box off in that tab: `"2"` becomes `"1"`, so once B
  has logged out a reload opens A from A's live cookie (second security look). Keeping `"2"` needs one more
  value: that a log out worked for B must still let a reload open an A who never pressed Log out (row 17)
- Two tabs of one person, neither with the flag, whose `endWebSession` fails (2004 spec, Known and left alone)
