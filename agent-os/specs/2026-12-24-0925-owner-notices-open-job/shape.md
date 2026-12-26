# Shape: Owner job notices open the job (B584)

Status: approved (autopilot dfcaf991). Checked again on 2026-12-26 against the code: nothing of it was
built yet, there is no new kind of notice, and Close job (B522) and the share sheet are added below

Rows: B584, and three follow-ups from the reviews of #901

## Scope

1. An owner's notice about a job opens that job, from its row and from its push
2. Owner job says what is true when the notice is old: done, canceled, or still with no tech
3. A 403 or 404 on a re-read clears the inbox rows and the settings switches
4. "You hear from us when" follows the permission the API sends by

Phone only. No API, contract or database change. Source: v0-acceptance F17 ("tapping it opens the
job"); the item left by `2026-12-24-0430-push-opens-job` (B389); reviews of #901 (B354).

## What a notice opens (`openTarget` in `inbox.ts`, for the row and the push)

| Notice                                                                    | Opens            | Needs in that business        |
| ------------------------------------------------------------------------- | ---------------- | ----------------------------- |
| `job_closed`, `fix_requested`                                             | Past job         | `job.view_all`                |
| `job_taken`, `job_not_taken`, `job_handed_back`, `job_stuck`, `job_added` | Owner job        | `job.view_all`, `team.manage` |
| Any of them without that right; `evening_summary`; unknown kinds          | Today, as before |                               |
| The rest (tech kinds, failed emails, estimate answers)                    | as before        |                               |

- These are the rights the screens' own reads need, and the rule of the Jobs tab (`jobRowRoute`):
  `getJobDetail` and `getJobMoney` ask `job.view_all`, `previewJobPercent` asks `team.manage`
- The push only carries the category, so the first screen follows the category. A closed job stays
  closed, and only a closed job gets a fix request: Past job is always right for those two
- `notificationAudience` stays the test for an owner kind. A new owner kind with a job opens Owner
  job by default

## Owner job, when the notice is old (`features/owner-job`)

The job may have moved on since the notice. Owner job reads `previewJobPercent`, which refuses a
closed job (409), so today it says "This job couldn't load" for a done or canceled one. That
already happens on `invoice_email_failed`, whose job is done.

- **Done**: Owner job is replaced by Past job (`<Redirect>`, as `OfferScreen` does), so Back leads
  to where the person came from
- **Canceled**: a card "This job was canceled", with no button. Try again could never help
- Both follow the job's own read, before the time zone and share reads count
- **After Close job** (B522, on the same page): the close page goes back to Owner job as before, and
  the done job now shows as Past job there
- **The Tech share sheet is open**: nothing is replaced under it. A save that finds the job closed goes
  back to the list with its words, as before (B187)
- **Still with no tech** (not taken, handed back): an Assign button that opens "Who should take it?".
  Today has it, and these two notices are there to act on. Close job shows only when a tech has the
  job, so the two never show together. It is `whoTakesItRoute` and the words of
  Today's button; the sheet already reads every query again after a send

## Refused reads (`features/notifications`)

TanStack Query keeps the last answer under an error, so rows with job titles and amounts stay up.
As on My schedule, Today and Customers: the read goes through `orRefused`, a refusal is the answer, and
the view takes it as no data with that error code. The screen shows its failed words with Try again.

- Inbox: a refusal on any page clears the whole list, and has no next page. No connection later does
  not bring the old rows back
- Settings: no switches. A save that ends after a refusal writes nothing back into the held answer
- **Shared key**: My schedule's `useReminderSettings` reads the same `["notificationSettings", id]`
  key and takes the answer as a list. It must read through `orRefused` too, and a refused business gets no
  reminder line (settings not read yet still count as on). Only those lines and `reminderLine` change there

A 500 or no connection keeps the last rows, as today.

## You hear from us when (`hear.ts`)

| Row                                                   | Sent to holders of                                    | Migration                                            |
| ----------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| A tech takes a job (or nobody does), gives a job back | `job.assign`                                          | `20261215170000`, `20261215020100`, `20261215102500` |
| A job is closed                                       | `job.view_all`                                        | `20261218160218`                                     |
| ... with the amount                                   | `job.view_all` and `balance.view_all` in one business | same, `closed_notice_seen_by_caller`                 |
| Offer, job changes                                    | `job.accept`                                          | as today                                             |

The order of the rows stays.

## Autopilot defaults (small, reversible)

- Assign on Owner job, and the canceled card: without them the tap would lead to a dead end
- One line of new words: "This job was canceled"

## Accepted risks

- A tap on an old notice (say "stuck") whose Past job is already on top adds a second Past job
- A tap within 30 s of the last read of that job shows the held answer, as #885 says
- An added job that was undone answers 404: Owner job's failed card, as for any job that is gone
- The switches in the settings still follow `job.view_all` for every owner kind. The two roles today
  (owner, tech) can't tell the difference

## Bundle

At most +1 KB per platform. No new package, screen or read.

## Touches

`apps/mobile/src/features/notifications`, `apps/mobile/src/features/owner-job`,
`apps/mobile/src/features/my-schedule` (`use-my-schedule.ts`, `schedule.ts`), `apps/mobile/src/i18n/en.ts`,
`apps/mobile/AGENTS.md`. No tables. Not `features/tech-job`: open PR 948 changes it.
