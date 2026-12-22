# Shape: Delete my account screens (B324)

A person deletes their own account from the phone (Me > Account) or the web (Settings > My account).
Apple 5.1.1(v) needs it inside the app. The API is done: B323 (`../2026-12-22-0130-delete-my-account/`)
and the emailed code B391 (`../2026-12-22-1804-delete-account-code/`). **No API, contract or database
change.** Design: `design/v4/v0-release/phone-delete-account.png`, `web-delete-account.png`.

Routes used: `getMyLogin`, `getAccountDeletion`, `requestAccountDeletionCode`, `deleteMyAccount`,
`exportJobs`, `queueJobsExport`.

## Where

- **Phone**: the Me row and screen "Login & security" (B44) read "Account", as in the design; same
  route and edit rows. Below them: "Download my data" and "Delete my account" (red). Delete opens
  `/delete-account` as a modal
- **Web**: Settings gets two tabs, Business (today's page) and My account (`/settings/account`): email
  and username (read only), and a "Your data" card with the same two actions. Delete opens a `Dialog`.
  Tabs are one list (`settings-tabs.ts`), so Help (B328) adds one line. The picture also has Job
  types and Notifications: not built here, so they don't show

## The flow, same on both

1. **Check** (`getAccountDeletion`, read fresh at each open). Says what is erased, and that money lines
   stay as "Removed person". A business that closes: its techs lose access, and its jobs, customers and
   money records are kept, not erased, and no one can open them. Nothing open: "$0.00 open in Bright
   Home", one line per business. Something open: the open balances come first, then started jobs, and
   there is no DELETE field or button
2. **Type DELETE**, press "Delete my account": this emails the code. A line under the field says so
3. **Code**: "Sent to {email}", 6 digits, resend after 30 s, "Delete my account" again. The press reads
   step 1 again first: a new `closes` or a new block goes back to step 1 and sends nothing
4. **200**: the phone wipes the person's saved work; then the app logs out. Welcome or log in shows

| Answer                                    | Screen                                                              |
| ----------------------------------------- | ------------------------------------------------------------------- |
| send: 429 `resend_too_soon`               | Code step: a code went out under 30 s ago                           |
| send: 429 `rate_limited`                  | Stays, "Too many codes. Try again later."                           |
| send: 5xx, offline                        | Stays, says that no code could be sent                              |
| send or delete: 409 `no_login_email`      | "This account has no login email. If you just deleted it, log out." |
| delete: 422 `code_invalid`                | Digits emptied, "That code didn't work. Ask for a new one."         |
| delete: 429 `rate_limited`                | "Too many tries. Wait a few minutes, then try again."               |
| delete: 409 `open_balance`, `started_job` | Back to step 1, read again, what blocks shows                       |
| delete: sent, no answer or 5xx            | "We don't know yet if your account was deleted", Try again is main  |
| any: 401, `session_ended`                 | The flow stops; the session's own end shows log in                  |

The API gives one `code_invalid` for wrong, expired, replaced and out of tries, so the words fit all.
A repeat after a lost answer is safe: the API answers the first delete again. While we don't know, resend
is off (a new code would kill the one that Try again sends). The digits are gone after a reopen; then the
code request tells: a deleted account has no login email.

## Log out after the delete (web)

- Log out runs only after the 200, never before or beside the call, through the one door `logOut()`
  of `features/auth` (B396). `features/auth` does not change
- It ends the browser's cookie or the tab's session. The API already killed every session, so a dead
  one counts as ended, there and at Supabase
- `logOut()` can fail (API down, 10 s) and then keeps the person signed in. The dialog then shows only
  "Your account is deleted. We couldn't log you out on this browser." and Try again, which calls
  `logOut()` alone, never the delete. It can't be closed. A reload also ends at log in
- **Back in the browser** would take the dialog away. The router holds back and forward while the delete is
  on its way, not known, or the log out is left. It never traps: Cancel lets go when not known, Try again
  logs out, and a reload and the page's own way to log in always go through
- `getApi()` drops an answer whose run is over, so a late 200 never logs out the next person

## Unsent work (phone)

Saved moves, closes and photos can't be sent once the account is gone, and a close is money. While
some wait, step 1 names them with "Keep my account" and "Delete and drop them". Refused ones are named
too, as "not accepted": they go as well. They are dropped only after the 200, so a refusal loses nothing.
A list that can't be read now (locked keychain, no source) stops with Try again. A broken list reads as
empty today (`parseList`): here it is named and can be dropped, or its owner could never delete.

## Whose answer is it (phone)

The phone's `api` has no run guard like the web's. So the flow keeps the user id and the unsent source of
who opened it. Before each send, after each answer, and between wipe and log out it stops if `sessionStore`
holds someone else or no one. A late 200 may still write that person's own mark, nothing else.
`wipe(userId)` always takes the id, never "who is signed in".

## The mark (phone)

One device storage key, `jovi.accountDelete`: a list of `{ userId, state, tokenEndsAt, leftAt }`, no email
or code. It says that a wipe may be owed after a lost answer, a crash or a failed wipe.

- **"sent"**, saved before the call. We don't know if the delete ran
- **"deleted"**, after a 200, or a code request answering `no_login_email` while "sent". The wipe is owed
  now and at each app start until it worked. Then the mark goes
- 409 and 422 say that the account is alive: the mark goes. A code request answering 202 too: it also
  replaces the code of the lost send
- 401, 429 and other 4xx come before the delete looks at the account, so they prove nothing: the mark goes
  back to what it was before that send, but keeps what was seen since (the session's end, a new log in)
- The delete ends every session, so a **token refresh that works after it** proves that the account is alive:
  the mark goes. A plain 200 proves nothing: an old token lives up to an hour. So the mark
  holds `tokenEndsAt`, the `exp` of the token in use at the send, and only a token whose `iat` is 5 minutes
  or more past it counts: the API took the delete before that end, so a refresh by the call itself, or while
  the delete was landing, proves nothing. Both are the server's times; the phone's clock may be wrong by
  days. A refresh done while the app was closed counts too. A token that can't be read proves nothing. The
  first refresh comes just before that end, so the proof may take a second one, about an hour later
- **`no_login_email`** means two things. The code request says it for a deleted account, so "sent" becomes
  "deleted". The delete says it only for a live account that has no email (a deleted one answers 200 again,
  `delete-account.ts` and `identity.delete_my_account(boolean)`), so there it is a 409 like the others
- **The session ends while "sent"**: no wipe yet. The person did pick "Delete and drop them", but a delete
  that never landed must not cost them a close. The list is kept per person, so no one else sees or sends
  it. If the same person logs in again, the account is alive: the mark goes and the closes are sent. If
  not, the first app start 7 days after the session ended wipes it. An app killed before it saw the end
  has no `leftAt`: the next start with that person not signed in sets it to now. A `leftAt` still to come
  (the clock was set back) is set to now too, or the work would stay for longer. The 7 days run on the
  phone's clock: one set ahead wipes earlier, one set back later. Accepted: no server time is at hand
  once the person is signed out, and the wipe is only of a delete that the person did send
- **The same token back** (its `exp` is `tokenEndsAt`) after the session looked ended is no new log in: the
  mark stays, without the end of the session
- The wipe removes both saved lists (`QUEUE_KEY_PREFIX`, `OUTBOX_KEY_PREFIX`), the person's whole kept photo
  folder and their export folder in the cache. It goes through the live queue if there is one, or a round
  still running would write the list back. Over 5 s it no longer holds the log out; the mark stays
- The app remembers until it closes that an account is deleted, also when the wipe took the mark away. So
  an export that lands between the wipe and the log out is removed, not shared

## Decisions (autopilot)

- **No "30 days to change your mind"** though the web design says it: the undo (B387) is not built and
  nobody can use it today. The words say that it can't be undone. Question for Edan below
- **The code step has no picture**: built from the approved email code step (B278) in the same sheet
- **Name and Password rows**: `getMyLogin` has no name, so no Name row. The web has no change password
  screen, so no Password row there. The phone keeps Username
- **Export is offered, never required** (#623). It is the jobs Excel with their money, all businesses,
  so the row says "jobs, with customers and money"
- **Over 2,000 jobs**: queued per business where the person has `export.run`, and the screen says to wait
  for the notice first, as the file can't be opened after the delete. A business without `export.run` is
  named as not included; with none: History, by month. Each export keeps its id for Try again and
  Download again, and one already queued is not asked for again. If only some are queued, the screen still
  says to wait
- **`permission_denied`** refuses the whole file and names no business: the screen names those where the
  person sees all jobs but has no `export.run` (from the token, display only)
- **A lost answer and the session's end**: saved closes are kept 7 days, not wiped at once (The mark)
- **"$0.00 open"** shows only when nothing blocks: the read hides the balance of a business the person left
- **DELETE** counts in any case, spaces around it ignored
- **Nothing is saved or logged**: digits and email stay in memory, never in a URL or log
- **A person with no business** sees what is erased and no business lines
- The web `Dialog` icon tile is red as in the picture: `iconTone="danger"`, new in `packages/ui`

## Questions for Edan

1. Should the web promise 30 days to get a closed business back? [no, until B387 is built]

## Code

- `packages/shared/src/auth/delete-account-steps.ts` (new, exported): the steps, what blocks as data,
  one call at a time. `my-data-steps.ts` beside it: the download, the queue and Try again. Both apps use
  them; words stay in each app's `t()`
- Web `features/settings`: `settings-tabs.ts`, `pages/account-page.tsx`, `components/DeleteAccountDialog.tsx`,
  `components/YourDataCard.tsx`, `hooks/use-delete-account.ts`, `hooks/use-my-data.ts`, `account.ts`;
  `routes/settings-account.tsx`. `downloadFile` moves from `features/insights` to `features/ui`.
  `packages/ui`: `Dialog` gets `iconTone`
- Phone `features/me`: `screens/DeleteAccountScreen.tsx`, `components/YourDataCard.tsx`,
  `hooks/use-delete-account.ts`, `hooks/use-my-data.ts`, `delete-account.ts`; `app/delete-account.tsx`,
  one line in `app/_layout.tsx`. `features/shell` exports the unsent source and its words; the
  source also names refused and broken lists. New `features/shell/account-wipe.ts`: the mark, the sweep at
  app start and session end, and `onAccountWipe(step)`. `features/tech-job` adds its `wipe(userId)` at
  module load, as `phone-reads.ts` does. `features/photos` gains "remove this person's kept folder".
  `shell/share-device.ts` writes "Download my data" to a cache folder per person and can remove it

## Touches

`apps/web/src/features/settings`, `apps/web/src/features/ui`, `apps/web/src/features/insights` (one file
moved, two imports), `apps/web/src/routes`, `apps/web/src/router.ts`, `apps/mobile/src/features/me`,
`apps/mobile/src/features/shell` (the mark, app start sweep, share file),
`apps/mobile/src/features/tech-job` (saved actions storage), `apps/mobile/src/features/photos` (kept folder),
`apps/mobile/src/app`, `packages/shared/src/auth`,
`packages/ui/src/web/Dialog.tsx`, `i18n/en.ts` of both apps. No tables.
Phone storage: new key `jovi.accountDelete`; the saved actions keys are removed, their shape stays.
