# Shape: the phone closes only the caller's own job, one bad saved entry never drops the others (B572, B573)

- **B572**: an owner who works as a tech has `job.view_all`, so their close still passes after the job went
  to Mike, most likely one saved offline: Mike's percent and a ledger move on Mike, from the owner's
  money. The API can refuse it since #863 (`techId`, 409 `job_tech_changed`), but the phone sends no `techId`
- **B573**: the phone checks its saved list as one. One entry it can't read makes the whole list count as
  empty, and the next save writes over it: every waiting close is lost, without a word on Today

Source: B535 (`../2026-12-23-2336-close-for-the-seen-tech`), review of #847
(`../2026-12-23-2045-job-text-and-lock-guard`), F3, F15. Phone only: no route, contract, table or permission changes.

## B572: the caller's own id

The phone's close page opens only from the person's own job (`getJobWork` answers 404 for any other), so
the tech the person saw is always the person signed in.

- `closeBody` (done and customer canceled) and `previewBody` get the signed-in `userId` and put it in as
  `techId`. The argument is required, `string | null`, so a caller that forgets it fails typecheck; null (signed out) leaves the field out
- The preview sends it too: else the page shows Mike's split and only then refuses the close
- **Closes saved with no `techId`** (older app, both lists): the list belongs to one person, so the read
  adds that person's id. A `techId` already there stays. The key stays
- Adding the id is **not** "cleaning changed the text": B552 sends a `validation_failed` close once more when
  its text changed. The id goes in after that check, else every such close would be sent again

**An old close that had landed.** Its answer was lost, so it is sent again, now with another body: the API answers
409 `idempotency_key_reused`. A close's key is made for that one close and a refusal keeps no key, so this
answer means the close is in. A saved close with this answer counts as sent (leaves the list, the job is
read again), not as "not sent". The same is true for a text B552 cleaned

**When the refusal comes back**

| Where                 | 409 `job_tech_changed`                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Close page, online    | As today for a changed job: "This job changed or is no longer yours.", what was typed stays, the job is read again                                                                            |
| Split card            | The same words, as today for a changed job                                                                                                                                                    |
| A saved close (round) | Never sent again by itself. Stays as not sent, with its key, until dismissed. Today: "A saved close (Cash $450.00) was not sent: This job is with another tech now." The next closes are sent |

New text `errors.job_tech_changed`, so the phone does not show the API's own message.

## B573: entry by entry

- The text is parsed once, then each entry is checked alone: a good one goes in the list, in order, a
  broken one is **kept aside as it was read**. Text that is no JSON, or no list, is one broken entry
- Moves and photos are in the same list, so the same rule covers them
- **Where**: under the same storage key, in the same write, after the good entries. One write can't lose one half,
  the wipe clears both, and a later app version that can read the entry takes it back by itself
- Entries from the B28 list go through the same reader with `kind: "close"` added, are written into the one list first, and
  only then the old list goes. The same broken text is not kept twice (app killed between the two)
- **Bounded**: at most 50 kept aside (`MAX_BROKEN`), the oldest leave first. The app makes no broken entries
  itself, so this is only a stop
- A broken entry is never sent and holds nothing: a later close of its job still goes, and the job shows Close
  again, so the tech can close it anew. If the lost one had landed, the API refuses the second
- A read that fails (locked keychain) stays a throw, tried again later: that is not a broken entry
- **Never in a log**: nothing about it is logged, no text, key, id or count

**What the person sees**: on Today, in the box of the not sent rows, one row for all of them, with Dismiss:
"1 saved change on this phone can't be read, so it was not sent. Check your open jobs." /
"3 saved changes on this phone can't be read, so they were not sent. Check your open jobs."
Dismiss drops them for good. They are not in the "waiting" count of the offline bar.

**Sign out**: they hold customer data and nobody else can see them later, so they are named in the
warning ("1 change that can't be read", counted in the title) and leave with "Sign out and drop them". Also when nothing else waits.
**Delete my account**: as today ("Some changes on this phone can't be read. They will be dropped."), and the wipe takes them.

## Where in the code

- `tech-job/close-outbox.ts`: the reader (`parseList`, the two schemas become one), the kept-aside list, `isBroken`
  from it, its count and dismiss, `dropWaiting`, `readUnsent`, the reused answer in the round
- `tech-job/close-form.ts`, `close-preview.ts`, `hooks/use-close-page.ts`, `hooks/use-close-preview.ts`, `components/OutboxBar.tsx`
- `shell/sign-out-warning.ts` (`UnsentChanges` gets an optional `broken` count), `i18n/unsent-words.ts`, `i18n/en.ts`
- The phone bundle is near its cap: replace code, don't add beside it, and measure

## Autopilot defaults

- One row with a count, not one per entry: nothing in a broken entry can be trusted enough to show
- Broken entries leave at "Sign out and drop them"; refused rows still stay for the person, as today (B243)
- Same key, not a second one. An app rolled back to a build before this reads the whole list as broken, as it does today
- A photo entry kept aside leaves its file on the phone until the account wipe, as today
- After 24 hours the API forgets a key: an old close that had landed then shows as not sent, as today
