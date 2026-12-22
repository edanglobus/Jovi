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
  Tabs are one list (`settings-tabs.ts`), so Help (B328) adds one line

## The flow, same on both

1. **Check** (`getAccountDeletion`, read fresh at each open). Says what is erased, which business closes,
   and that money lines stay as "Removed person". Something open: the open balances come first, then
   started jobs, and there is no DELETE field or button
2. **Type DELETE**, press "Delete my account": this emails the code. A line under the field says so
3. **Code**: "Sent to {email}", 6 digits, resend after 30 s, "Delete my account" again
4. **200**: the phone wipes the person's saved actions; then the app logs out. Welcome or log in shows

| Answer                                    | Screen                                                      |
| ----------------------------------------- | ----------------------------------------------------------- |
| send: 429 `resend_too_soon`               | Code step: a code went out under 30 s ago                   |
| send: 429 `rate_limited`                  | Stays, "Too many codes. Try again later."                   |
| send: 503, 409 `no_login_email`           | Stays, says that no code could be sent                      |
| delete: 422 `code_invalid`                | Digits emptied, "That code didn't work. Ask for a new one." |
| delete: 429 `rate_limited`                | "Too many tries. Wait a few minutes, then try again."       |
| delete: 409 `open_balance`, `started_job` | Back to step 1, read again, what blocks shows               |
| offline, 5xx, no answer                   | Digits kept, Try again sends the same code                  |

The API gives one `code_invalid` for wrong, expired, replaced and out of tries, so the words fit all.
A repeat after a lost answer is safe: the API answers the first delete again.

## Log out after the delete (web)

- Log out runs only after the 200, never before or beside the call, through the one door `logOut()`
  of `features/auth` (B396). `features/auth` does not change
- It ends the browser's cookie or the tab's session. The API already killed every session, so a dead
  one counts as ended, there and at Supabase
- `logOut()` can fail (API down, 10 s) and then keeps the person signed in. The dialog then shows only
  "Your account is deleted. We couldn't log you out on this browser." and Try again, which calls
  `logOut()` alone, never the delete. It can't be closed. A reload also ends at log in
- `getApi()` drops an answer whose run is over, so a late 200 never logs out the next person

## Unsent work (phone)

Saved moves, closes and photos can't be sent once the account is gone, and a close is money. While
some wait, step 1 names them with "Keep my account" and "Delete and drop them". They are dropped only
after the 200, so a refusal loses nothing. After the 200 the refused rows and kept photos go too.

## Decisions (autopilot)

- **No "30 days to change your mind"** though the web design says it: the undo (B387) is not built and
  nobody can use it today. The words say that it can't be undone. Question for Edan below
- **The code step has no picture**: built from the approved email code step (B278) in the same sheet
- **Name and Password rows**: `getMyLogin` has no name, so no Name row. The web has no change password
  screen, so no Password row there. The phone keeps Username
- **Export is offered, never required** (#623). It is the jobs Excel with their money, all businesses,
  so the row says "jobs and their money", not "customers and history"
- **Over 2,000 jobs**: queued per business where the person has `export.run`, and the screen says to wait
  for the notice first, as the file can't be opened after the delete. Without `export.run`: History, by month
- **DELETE** counts in any case, spaces around it ignored
- **Nothing is saved or logged**: digits and email stay in memory, never in a URL or log
- **A person with no business** sees what is erased and no business lines
- The web `Dialog` icon tile stays neutral, not red (PR 710 holds `packages/ui`)

## Questions for Edan

1. Should the web promise 30 days to get a closed business back? [no, until B387 is built]

## Code

- `packages/shared/src/auth/delete-account-steps.ts` (new, exported): the steps, what blocks as data,
  one call at a time. Both apps use it; words stay in each app's `t()`
- Web `features/settings`: `settings-tabs.ts`, `pages/account-page.tsx`, `components/DeleteAccountDialog.tsx`,
  `components/YourDataCard.tsx`, `hooks/use-delete-account.ts`, `hooks/use-my-data.ts`, `account.ts`;
  `routes/settings-account.tsx`. `downloadFile` moves from `features/insights` to `features/ui`
- Phone `features/me`: `screens/DeleteAccountScreen.tsx`, `components/YourDataCard.tsx`,
  `hooks/use-delete-account.ts`, `hooks/use-my-data.ts`, `delete-account.ts`; `app/delete-account.tsx`,
  one line in `app/_layout.tsx`. `features/shell` exports the unsent source and its words, which gains
  `wipe()`; `features/tech-job` fills it

## Touches

`apps/web/src/features/settings`, `apps/web/src/features/ui`, `apps/web/src/features/insights` (one file
moved, one import), `apps/web/src/routes`, `apps/web/src/router.ts`, `apps/mobile/src/features/me`,
`apps/mobile/src/features/shell`, `apps/mobile/src/features/tech-job` (saved actions),
`apps/mobile/src/app`, `packages/shared/src/auth`, `i18n/en.ts` of both apps. No tables.
