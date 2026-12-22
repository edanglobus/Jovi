# Shape: Clear the saved reads when the session ends (B390)

`main.tsx` makes one `QueryClient` for the life of the page. Keys like `["shell", "login"]` don't
say whose they are, so the next person to log in on the tab sees the last person's name or lists.

Sources, named on each acceptance line:

- **B390**: the backlog row, "the next person on the tab never sees the last person's name or lists"
- **PS security**: `product-spec.md`, Encryption and secrets, "minimal phone cache wiped on
  sign-out". Read here as the same rule for the web tab
- **PS 8.6**: `product-spec.md` permission matrix, "See customer details"
- **V0 F1**: `v0-acceptance.md`, "An unsent draft is saved and comes back"

No new screen, words, route or table.

## When a session ends

One rule covers every way: the store's signed-in `userId` was a person and is now someone else or
no one. The idea is the phone's `followSignedInRun` (B359).

| Way                                                 | What the session store sees    | Ends the run |
| --------------------------------------------------- | ------------------------------ | ------------ |
| `logOut()` (see below)                              | person, then no one            | yes          |
| 401 for the current token (tab or remembered)       | person, then no one            | yes          |
| Log out in another tab (supabase-js tells all tabs) | person, then no one            | yes          |
| The auth client drops the session (refresh ended)   | person, then no one            | yes          |
| Another person, no gap (log in here or another tab) | person A, then B               | yes          |
| Remembered: A's refresh answers B (see Design)      | person A, then B               | yes          |
| Token refresh, or "signed in" again on tab focus    | same person                    | no           |
| Page open, log in                                   | loading or no one, then person | no           |
| Log out that failed (remembered session stays)      | same person                    | no           |

**Signed-in owners have no Log out button on the web today.** Only the "use the phone app" page has
one. The tests call `logOut()` from the auth door, which is what a button runs. The button is its
own backlog row, B393 (owner Log out button on the web).

## Design

- `features/auth/session-run.ts`: `createSessionRun(sessionStore)` with `current()` (a number, one
  up each time a run ends), `subscribe` and `onEnd(step)`. Made in `getWebAuth()` with the store, so
  it listens before any page. A number, not the user id: A, out, A again is a new run
- `src/session-end.tsx`: holds the page's current `QueryClient`. On end: `clear()` the old one (stops
  its retries and polls), then make a **new** one. The provider and router below it are mounted
  again with `key={run}`. Why not only `clear()`: a late `setQueryData` would write into the shared
  cache, and mounted `useQuery` observers keep the old rows (learning #261). A new client alone is
  not enough either: a mounted observer keeps the client it was made with
- `AuthGate` picks by the page on screen (the router's matches), not the address: the address is
  `/log-in` a moment before the page is, and the shell mounted again would read with the tab's token
- `src/api.ts`: `getApi().call` notes the run before it sends. Any answer that comes back in a
  later run, OK or not, is dropped as a failure (`session_ended`), and the retry after a remembered
  refresh is not sent in a later run. Refusals too: an export's `export_too_large` sends a next
  step. A call that still waits for its token when the run ends goes out with no token, so the API
  refuses it. The write already sent stands
- Writes in many steps: `getApi()` stops the next step when the step before it went through it. Two
  steps do not, and check the run themselves: the logo's file PUT to Storage
  (`use-business-logo.ts`) and the token refresh in the business setup (`refresher` in
  `web-auth.ts` answers false). Create job and offer, setup job types, export and mark read were
  checked: every step of theirs goes through `getApi()`
- `supabase-auth-client.ts` (remembered): each log in and end is a new run there too, counted, not
  the person's id. A refresh answer from an earlier run is dropped, "ended" as well, so it never signs
  a person back in or ends their new session, and the next person never joins it. An answer for
  someone else in the same run is kept: the cookie is theirs now, so the tab becomes theirs. Their
  cookie is not ended. The first refresh of a page open follows the same rule: log in already shows
  while it is out, so someone can log in before it answers. Any accepted log in, box on or off,
  replaces what the cookie gave
- `features/new-job/draft-store.ts`: the draft holds a customer's name, phone and address. Key
  becomes `jovi.newJob.<userId>.<businessId>`, and `clearDrafts(storage)` removes every
  `jovi.newJob.` key on end (wired in `session-end.tsx`). Both are needed: a session that dies while
  the page is closed never reaches `onEnd`. No wipe on plain "no one signed in": the store says that
  for a moment on each page open of a remembered session. Drafts under the old key are not read

## Per-person state found outside the QueryClient

| State                                                | Verdict                                     |
| ---------------------------------------------------- | ------------------------------------------- |
| New job draft (`sessionStorage`)                     | Covered above                               |
| Page state: open drawers, filters, typed forms       | Covered by the remount                      |
| Logo upload in steps (start, PUT, finish)            | Covered: run check after the PUT            |
| Export runs (mutation cache) and their late download | Covered: new client, dropped answer         |
| Live jobs channel                                    | Closed by the dashboard's unmount           |
| Setup hold (`setup-hold.ts`)                         | Released by the setup page's unmount        |
| Session in the tab, access token in memory           | Already ended by sign out                   |
| `jovi.device-id` (`localStorage`)                    | Stays: the browser's, not a person's (B276) |
| Ids in the URL or browser history (`?customer=<id>`) | Stays: no names; the API checks each read   |

## Out of scope, and what it costs until then

Both rows below are done in `2026-12-22-2004-web-session-order` (B394, B396).

Tabs that share a browser are backlog row B394: ignore another tab's events for a different person,
and the server's log out checks whose cookie it ends.

- **Box off, another tab logs out or logs in as B**: supabase-js tells this tab, so A's run ends
  here too. A's New job draft is wiped, the open form closes, and a write on its way answers
  `session_ended` though it may have been saved
- **Log out in a stale tab**: it ends the session of whoever's cookie the browser holds, so A's old
  tab can log B out

The order of cookie calls in one tab is backlog row B396. The fault is older than B390.

- **The fault**: with "stay logged in" on, a refresh or log out answer of A that lands after B's
  `start` replaces or clears B's cookie. The page drops the answer, but the browser still takes its
  `Set-Cookie`. So the tab can turn into A, or lose B's session, at the next refresh or reload
- **Tried here and taken out**: commit 41e41a5d (PR #659) let `start` wait up to 3 s for older cookie
  calls, then kept the log in tab-only. It brought a new fault: a late tab-only log out called
  `moveToTab` and released the next person's hold

What B396 has to know:

- Aborting the old call is unproven: nothing shows that the browser then ignores its cookie
- Waiting before `start` with a 3 s limit is not enough alone: after the limit, a late cookie
  survives a log out
- A log out must end the cookie also when the tab is tab-only
- A log out answer may only touch the session it was asked for. That goes for `signOut` in
  `packages/shared/src/auth/session.ts` too: it runs `set(null)` even if someone else has logged in
  since
- Test with a last-write-wins cookie jar, then a refresh and a reload

The owner Log out button on the web is backlog row B393.

## Not shared with the phone now

The phone's copy sits in `features/notifications`, which open PR #658 changes. Its three watchers
also do more than this one. Moving a common helper to `@jovi/shared` is a later cleanup.
