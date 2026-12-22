# Shape: Late answers touch only their session (B394, B396)

One browser has one cookie slot and one tab store, and every log in, refresh and log out writes to
them. An answer that lands late writes over the next person. Page code can't stop a `Set-Cookie`,
and three piecemeal fixes (PR #659) each brought a new fault. So this is one design for both rows.

Sources, named on each acceptance line:

- **B394**, **B396**: the backlog rows; details in `2026-12-22-1100-clear-reads-on-sign-out/shape.md`, Out of scope
- **R682**: security review of PR 682 (2026-12-22), three ways A's late log out ends B's session
- **PS security**: `product-spec.md`, Encryption and secrets
- **B118**, **B390**: approved specs whose rules still hold, but for the lines replaced below
- **SR**: security review of this design (2026-12-22), points 1 to 12, all accepted by the run

No new screen, words, table, migration, vendor or route.

## The design in four rules

1. **A cookie per session.** The name holds the Supabase session id, so an answer can only set or
   clear the cookie of the session it was asked for. The order answers land in stops mattering
2. **The last log in is the browser's one remembered session.** The server uses only the newest
   cookie (by log in time, not landing time) and ends the older ones. It never falls back to one
3. **One owner in the tab.** `session-owner.ts` alone says who is signed in and writes the tab's
   store. Each log in and end gets a new number (`run`); an answer asked in another run is dropped
4. **Log out names its person.** It ends that person's session, or nothing. It never means
   "whoever is signed in now". Only the button sends it, a 401 never does (SR 2)

## Why this one

| Option                                            | Verdict                                                                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Session id in the cookie **value**, clear if same | No. The server sees the cookie as it was when asked, never as it is when the answer lands                                              |
| "Current session" row in the database             | No. Same gap: a right answer can still land late. Needs a migration too                                                                |
| Queue the cookie calls in the page                | No. A hung call blocks log in; a time limit brings the fault back (tried, 41e41a5d). Other tabs need a lock, and a closed tab drops it |
| Abort the old call                                | No. Nothing proves that the browser then ignores its cookie                                                                            |
| Session id in the cookie **name**                 | **Yes.** Two sessions can't write the same slot, in one tab or many, also after a reload. No wait, no lock, no table                   |
| Which cookie is current: a pointer in the page    | No. A second thing to keep in order across tabs, and a second `localStorage` value. The log in time in the cookie needs neither        |

**Why it is right.** Let A log out, or B log in after A.

- A's answers write only A's cookie. So B's cookie holds what B's own answers wrote
- A's cookie may come back late. While B's cookie is there it is older, so it is never used and the
  next call ends it. After A's log out its session is dead at Supabase, so it signs no one in: the
  server answers 422 and clears it
- In the page, A's answers carry A's run. The owner drops them, so they change neither the store,
  the tab's storage nor the screen

## API (`apps/api/src/modules/identity`)

**Cookie**: `__Host-jovi_web_session.<session id>` = `<ends at, ms>.<user id>.<refresh token>`. Same
flags and `Max-Age` as B118. "Ends at" is log in + 30 days from the database, so a later log in has
a later end; the same value is split by the session id. Split on the first two dots only. The two
new parts only pick and sort: the server still trusts Supabase and `web_session_ends_at` alone, and
ends a session whose ids don't match its cookie. A cookie that can't be read is cleared, no call.

A planted cookie must not win or cost much (SR 3, 5, 11):

- "Ends at" more than 30 days and 5 minutes ahead can't be read. The 5 minutes are for the clocks of
  the API and the database: without them a fresh log in could be refused
- After the rotation in `refreshWebSession`, "ends at" later than `web_session_ends_at` is a lie: end
  that session, 422, and clear all as for an ended newest one (no fallback)
- One request handles at most 5 cookies: the first by the route's rule, then the 4 newest of the
  others it would end, those in parallel. The rest of those are cleared with no call. For
  `startWebSession` the first is its own new session, so at most 4 older ones
- Only names that end in a valid lower case uuid are read or written; any other name is ignored.
  Hono reads names that `setCookie` refuses, and then every call would be a 500

The old name `__Host-jovi_web_session` is never used, only cleared when seen (SR 12).
`WEB_STAY_LOGGED_IN` was never on in any environment (`infra/README.md`) and stays off until this is live.

| Route               | Asks for                              | Does                                                                                                                               |
| ------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `startWebSession`   | as today                              | As today, sets its own cookie. Then ends every **older** cookie in the request. A newer one stays                                  |
| `refreshWebSession` | as today                              | Only the **newest** cookie. 200 or ended: also ends the older ones. Newest ended: 422 and all cleared, no fallback. 503: see below |
| `endWebSession`     | **new body `{ userId }`**, 1-64 chars | Ends each cookie of that user, then the ones older than that user's newest. Others stay. None: 204, nothing set. 503: see below    |

- "Ends an older cookie": rotate, `logOut`, clear. It is best effort: on a failure the cookie is
  still cleared and a line without a token is logged. Today a second log in drops the older cookie
  and leaves its session alive for 30 days, so this is stronger
- **503**: before the rotation every cookie stays. After it (B118) the rotated cookie keeps its new
  token for an hour, and the older ones are ended and cleared too (SR 6). Else an older live cookie
  outlives that hour and a reload opens the last person
- `userId` only picks among the caller's own cookies. It gives no right: no cookie, no effect.
  Header, limit, then body, as today. No body or a bad one is the usual 400
- Answers may hold more than one `Set-Cookie`. None is logged (B118)
- Contract change: `endWebSession` gets the body, and the three summaries say the above.
  `pnpm contract` with the red tests. It is not in this spec commit: the served route and the web's
  caller must change with it, or typecheck and the drift test fail

## Web (`apps/web/src/features/auth`)

`session-owner.ts` holds `run`, and `current`: no one, or `{ userId, session, keptIn: "tab" | "cookie" }`.
`rememberedOn`'s memory, run and listeners move into it. `supabase-auth-client.ts` stays the only
supabase-js importer. The store hears only the owner.

- **`accept(session, keptIn)`**, a log in or the page open: new run, writes one place and **empties
  the other**, tells the store once. Today a tab session that was still opening can stay in
  `sessionStorage` below a remembered log in and come back on reload
- **`refreshed(run, session)`**: dropped if the run is over. For another person (their newer cookie,
  B390) the tab becomes theirs, and that is a new run
- **`end(run)`**: dropped if the run is over
- **A log in shows when it is settled.** supabase-js events count only for a session that the owner
  already keeps in the tab, and only for the same person. So no one can press Log out while
  `startWebSession` is out. The Log in button stays busy for that moment
- **At most 10 s** (SR 4). Then `startWebSession` counts as "answer lost": the session is kept in the
  tab with the flag below. Its late cookie is safe by rule 1. `endWebSession` has the same limit and
  then counts as failed, or a hung one would hold the Log out button for good. A refresh or log out
  call to Supabase has it too: `setSession` waits for supabase-js to start, so B's log in would
  hang on A's refresh (rows 18, 19). The same goes for `/user` and `/verify`: a second log in waits
  for the first. supabase-js retries for up to 30 s, so that is the longest wait
- **While a log in runs** supabase-js may not remove anything from the store it holds: a dead
  refresh of the last person would else remove the new one. One log in at a time; a second waits

**Log out** (`logOut()`, the button): takes the run and person at the press. A second press in the
same run gets the first one's promise, so there is one call.

- Kept in the cookie: `endWebSession({ userId })`. OK: `end(run)`. Failed: stays signed in, retry
  line (B118). It never goes on to a Supabase log out
- Kept in the tab: remove the session from the tab and `end(run)` **in the same step as the press**,
  then log out at Supabase with **the token taken at the press**
  (`supabase.auth.admin.signOut(token, "local")`; it needs no secret key). Not
  `supabase.auth.signOut()`: that reads the store again later. Token past its end: a throwaway
  client in memory (`persistSession: false`) refreshes it first, so the server session still ends.
  A 401 or 403 (a slow device clock hid the end): the same refresh, then log out once more. A
  refused refresh means it is already ended (SR 10). So does "session not found": supabase-js turns
  that 403 into an `AuthSessionMissingError` with status 400, and a retry would else fail forever
- `web-auth.ts` `logOut()` is only this call. The second `sessionStore.signOut()` goes

**Log out ends the cookie also from a box-off tab** (SR 1). With stay logged in on in the config, the
button always calls `endWebSession({ userId })`: another tab may have remembered the same person
since this one opened. With it off no cookie route is called (B118). The flag
`jovi.web-session-left` in `sessionStorage` (a "1", no id) only decides if a failure blocks:

- **Flag up**: the browser may well remember this person, because the look at page open failed or was
  late, or the answer of `startWebSession` or `endWebSession` was lost or an error. `endWebSession`
  goes first, then Supabase: a dead tab session would lose the flag and the button at its next 401.
  If one fails the person stays signed in with the retry line, as when remembered
- **No flag**: the tab ends at the press, whatever the two calls answer
- `accept(…, "tab")` writes it. A 422 on open, or the log out of a remembered person, means nothing is left.
  A tab's log out says nothing of another person's cookie, so the flag stays up for the next log in. A
  clear refusal of start (an HTTP error status) sets no cookie, so it raises no flag

**A 401** ends only this tab's session, by run, and **never calls `endWebSession`** (SR 2): that could
end a newer log in of the same person from another tab. Box off: at once, but after the call has
its answer, so the caller still sees the 401 (`api.ts`), and also at Supabase, as today. Remembered: one refresh
first, as today; its 422 already cleared the dead cookie.

**Other tabs, box off.** supabase-js tells every tab, and its "signed out" names no one.

- Give the client a `storageKey` of its own per page (random), and map it back to today's key in the
  storage adapter. Its channel is named after the key, so no other tab's event can arrive, and
  sessions saved before the deploy still open
- Our own channel `jovi.log-out` carries `{ userId, pressedAt }`. A box-off tab sends it **at the
  press**, so it works offline (SR 8); a remembered one after its log out worked. A box-off tab of
  that person whose log in is not later ends its own session too, also at Supabase, but calls no
  cookie route. A tab that is still opening keeps the message and does the same once its session is
  open (row 34). Any other tab ignores it. A log in is never sent
- Both times are the **device's clock** (SR 9): `pressedAt`, and the log in time that `accept` saves
  in `sessionStorage`, never a time from the token. None saved (a log in before the deploy): it ends
- Remembered tabs do as today: the next refresh says who the browser's session is

## Shared store (`packages/shared/src/auth/session.ts`)

`signOut()` notes who is signed in at the press. After the client's answer, also when it throws, it
clears the state only if no one left or came since (a count, one up when the person changes or goes).
The phone uses the same store and gets the same fix. `signOutIfToken` goes through it.

`start()` uses the same count (SR 7, rows 18, 19): its first read is dropped if someone came or left
since it was asked. A "no one" event while still loading does not count, or it would drop a good read.

## Event order table

A and B are two people. A′ is A again. "On" is the "Stay logged in" box. "Reload" is a reload of the
tab after everything landed. B's log in is always the later one.

| #   | Tabs | A, B box | What happens, in the order it lands                                                                        | Tab shows                                    | Reload opens            | Browser's cookie        |
| --- | ---- | -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------- | ----------------------- |
| 1   | one  | off, off | A presses Log out, B logs in, A's Supabase log out answers (R682 a)                                        | B                                            | B                       | none                    |
| 2   | one  | off, on  | As 1                                                                                                       | B                                            | B                       | B                       |
| 3   | one  | on, off  | A presses Log out twice, one answer, B logs in, any other answer (R682 b)                                  | B, no log out sent for B                     | B                       | none                    |
| 4   | one  | on, on   | As 3                                                                                                       | B                                            | B                       | B                       |
| 5   | one  | on, on   | A presses Log out, a 401 ends A, B logs in, A's log out answers OK (R682 c)                                | B                                            | B                       | B                       |
| 6   | one  | on, off  | As 5                                                                                                       | B                                            | B                       | none                    |
| 7   | one  | on, on   | As 5, but A's log out answers 503 with A's new token                                                       | B                                            | B                       | B; A's never used       |
| 8   | one  | on, on   | A's refresh is out, A logs out, B logs in, the refresh answers 200                                         | B                                            | B                       | B; A's never used       |
| 9   | one  | on, on   | As 8, but the refresh answers 422 (clears A's)                                                             | B                                            | B                       | B                       |
| 10  | one  | on, -    | A's refresh is out, A logs out, the refresh answers 200 last                                               | log in                                       | log in                  | A's, dead: cleared      |
| 11  | one  | on, off  | As 8                                                                                                       | B                                            | B                       | A's, dead: not used     |
| 12  | one  | on, on   | As 8, then B logs out                                                                                      | log in                                       | log in                  | none                    |
| 13  | one  | on, on   | A's log out or refresh is out, A′ logs in, the old answer lands                                            | A′                                           | A′                      | A′                      |
| 14  | one  | on, on   | Page opens with A's cookie, B logs in, the open's refresh answers 200                                      | B                                            | B                       | B; A's never used       |
| 15  | one  | on, off  | As 14                                                                                                      | B                                            | B                       | A's (never logged out)  |
| 16  | one  | on, off  | As 15 with A′ for B, or the open failed (503); then A′ logs out                                            | log in                                       | log in                  | none                    |
| 17  | one  | on, off  | As 15, then B logs out                                                                                     | log in                                       | A, as today             | A's (never logged out)  |
| 18  | one  | off, on  | A's tab session is still opening (token past its end), B logs in, A's Supabase refresh answers, OK or dead | B                                            | B                       | B                       |
| 19  | one  | off, off | As 18                                                                                                      | B                                            | B                       | none                    |
| 20  | one  | -, on    | B's start sets the cookie but its answer is lost (network); later B logs out                               | B in the tab; then log in                    | log in                  | B's; then none          |
| 21  | two  | off, off | Tab 2: B logs in, refreshes or logs out                                                                    | tab 1: A, draft and form stay                | A                       | none                    |
| 22  | two  | off, off | Tab 2: A logs out (own log in or a copied tab)                                                             | tab 1: log in                                | log in                  | none                    |
| 23  | two  | on, on   | Tab 2: B logs in. Tab 1 (A, stale) presses Log out                                                         | tab 1: log in; tab 2: B                      | both B                  | B                       |
| 24  | two  | off, on  | Tab 2: B logs in. Tab 1 (A) presses Log out                                                                | tab 1: log in; tab 2: B                      | both B                  | B                       |
| 25  | two  | on, on   | Tab 2: B logs in. Tab 1 (A) refreshes or gets a 401                                                        | both B, no log in between                    | both B                  | B                       |
| 26  | two  | on, on   | Tab 1: A's refresh is out. Tab 2: B logs in. A's refresh answers 200                                       | tab 1: A until its next refresh, then B      | both B                  | B; A's never used       |
| 27  | two  | on, on   | A logs in first, but A's start answers after B's                                                           | tab 1: A until its next refresh, then B      | both B                  | B; A's never used       |
| 28  | two  | on, on   | As 27, then B logs out in tab 2                                                                            | tab 2: log in; tab 1: log in at its next 401 | log in                  | none                    |
| 29  | two  | off, -   | Tab 1 opens (422, no flag). Tab 2: A logs in, box on. Tab 1: A logs in, box off, and logs out (SR 1)       | tab 1: log in; tab 2: log in at its next 401 | log in                  | none                    |
| 30  | two  | on, -    | Tab 1: a 401, its refresh is out. Tab 2: A′ logs in, box on. The refresh answers 422 (SR 2)                | tab 1: log in; tab 2: A′                     | both A′                 | A′                      |
| 31  | one  | -, on    | B's start hangs 10 s, B logs out, then the start answers 200 (SR 4)                                        | B in the tab; then log in                    | log in                  | B's, dead: cleared      |
| 32  | one  | on, on   | A's older cookie is live. B's refresh answers 503 after the rotation, and an hour passes (SR 6)            | B; log in when B's ends                      | B, then log in, never A | B's, an hour; then none |
| 33  | two  | off, off | Both tabs are A. Offline, A logs out in tab 1 (SR 8)                                                       | both log in                                  | log in                  | none                    |
| 34  | two  | off, off | Both tabs are A. Tab 2 is still opening, A logs out in tab 1, then the refresh of tab 2 answers            | both log in                                  | log in                  | none                    |

Rows 28 and 29: a timed refresh that answers 422 keeps the page on screen until the next 401 (B118).
Row 15 and 17: A chose 30 days and never logged out. A box-off log in does not end that, as today.

## What people can notice

Only the faults go, and a few small things follow from the rules:

- The page moves on when "stay logged in" is set up, not a moment before
- Box off, with the left-over flag: if the API can't be reached, Log out says so and can be tried again
- A box-off log out also ends the same person's "stay logged in" in this browser (SR 1)
- Box off, flag up, log out fails: that tab stays signed in, but the person's other box-off tabs are
  already out. Ending too much is the safe side
- Another tab logged in as B no longer turns a box-off tab into B, or shows B on a log in page

## Lines of earlier specs that this replaces

Test-writer changes only these rules, inputs and names; every other expectation stays.

- **B118 `shape.md`, rule 1**, "With the box off ... the cookie routes are never called": now a
  box-off **log out** calls `endWebSession` when the config is on (SR 1). Log in still calls none
- **B118 `shape.md`, Design 7 and `acceptance.md`**, a 401 whose refresh answers 422 "calls
  `endWebSession`": now it does not, it only shows log in (SR 2)
- B118 route tests: the cookie name and value, and log out sends `{ userId }`. "It clears the cookie"
  means that session's cookie
- B390 `session-end.dom.test.tsx`, log out in another tab: the message comes on `jovi.log-out` and
  names the person
- `web/test/auth.fake.ts`: a cookie jar by name, last write wins, with answers that can be held

## Known and left alone

- Two tabs of the **same** session rotate one token. A refresh answer more than 10 s late can leave
  a used token in that cookie, and Supabase then ends the session. The person logs in again; no one
  else's session shows. As today (B118)
- No flag, and `endWebSession` fails (offline, 503, 429 or the 10 s limit): if the browser remembers
  the same person, a reload opens them again. Another tab may have remembered them, or an earlier
  log in on this one. The flag alone blocks a log out (SR 1). The failure raises it for the next log in
- After a lost start answer the server may have rotated the token the tab holds. Its next refresh
  can then end the session: the person logs in again
- If ending an older session fails at Supabase, or it is past the 5 handled, it lives until its 30 days end with no cookie. As today
- An access token already handed out works until it ends, at most an hour (B118)

## Out of scope

- A Log out button for owners on the web: B393
- Log out on every device: B44. Turning the box on in an environment: B107's hand check
- Two remembered people side by side in one browser
- The phone's own Supabase client. Only the shared store's check reaches it
