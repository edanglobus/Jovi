# Shape: an owner closes a job before Arrived (B508)

Someone with `job.view_all` can close a job as done from `accepted` or `on_the_way`. Edan said yes
to option A of issue 770 on 2026-12-23: "The job closes with the real close time, and no "on the way"
or "arrived" time is made up and no customer message goes out." A tech still needs Arrived.
Source: F3, F4. Builds on `../2026-12-14-0400-close-job/` and `../2026-12-14-2105-close-split-preview/`.

## Who closes as done, from where

| Caller (all need `job.close`)                    | accepted, on the way | arrived | new, offered, done, canceled |
| ------------------------------------------------ | -------------------- | ------- | ---------------------------- |
| `job.view_all`, any job, their own too           | **yes, new**         | yes     | 409                          |
| No `job.view_all`, their own job                 | 409                  | yes     | 409                          |
| No `job.view_all`, another's job; other business | 404                  | 404     | 404                          |

- The action decides, not the role: an owner who is the job's tech may close it early
- Customer canceled does not change

## Contract

No new route, field or error code. Only the words change (in this commit, with `openapi.yaml`):

| Route             | Method and path                    | Access      | 409 `illegal_status_change`                                       |
| ----------------- | ---------------------------------- | ----------- | ----------------------------------------------------------------- |
| `closeJob`        | `POST /v1/jobs/{id}/close`         | `job.close` | Done needs arrived, or accepted or on the way with `job.view_all` |
| `previewJobClose` | `POST /v1/jobs/{id}/close-preview` | `job.close` | The same rule                                                     |

## Database (one migration, `20261223227000_owner_close_early.sql`)

Signatures and answers stay, so the API version still running keeps working. No table changes.

- `jobs.can_close_done(status text, sees_all boolean)`: the one rule, asked by `jobs.close_check`
  (locks; used by `close_view` and `close_job`) and `jobs.close_peek` (preview). Granted to no one
- `jobs.is_legal_move` does **not** change: accepted to done stays illegal for every other writer.
  `jobs.close_job` sets `jobs.closing_early` to the job id around its own update, as
  `jobs.take_back` does with `jobs.taking_back`. `jobs.check_status_move` lets `accepted` and
  `on_the_way` go to `done` only for that job, and a guard trigger refuses the flag from any role
  but the owner of `jobs.close_job` (`service_role` can update jobs, and could set it)
- Start from the newest body of each function: `close_check` 20261214040000, `close_job`
  20261218160218, `close_peek` 20261220190000, `check_status_move` 20261218180000
- `jobs.close_tells_customer(from_status text)`: the one rule for the receipt and the review request,
  true only from `arrived`. Triggers `queue_receipt` and `plan_review_request` on `jobs.job_events`
  ask it (`create or replace trigger`, nothing dropped)

## What follows from a close that skipped a step

| Part                 | What happens                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Events               | One row, `accepted` or `on_the_way` to `done`, by the closer, no GPS point. No other row                                    |
| "On the way" email   | None: only an `on_the_way` event queues it. One still waiting is `skipped`, `not_on_the_way`                                |
| Receipt, review      | None, see below                                                                                                             |
| Ledger               | One move, for the job's tech, with today's percents. The owner's own job: the owner's move                                  |
| Office               | `job_closed` to the other `job.view_all` holders, as today                                                                  |
| Stuck and late       | `alert_stuck_job` finds no job on the way and skips. Late, needs you and Today read open jobs                               |
| Analytics, Insights  | No number reads an arrived or on the way time: they use `closed_at` and the job's start. Nothing to fix; a test keeps it so |
| Undo, reopen         | Done is final, as today. `correctJobAmount` fixes the money. `undo_own_job` answers too late                                |
| Retry                | Same key, same answer, one move. Two people at once: the row lock, the second gets 409                                      |
| Job given to another | The close reads the tech under the lock. Taken back meanwhile (`new`): 409                                                  |

## No receipt and no review request

The issue Edan approved says "no customer message goes out", and `product-spec.md` counts the
receipt and the review request as customer messages. So a close that skips Arrived sends neither, also
when `customerEmail` came with it (the email is saved). A close from Arrived sends both as today.
**The later note in `../2026-12-23-0016-web-close-job/shape.md` is narrower** ("for the skipped steps"),
so issue #802 asks Edan if they should go. If yes, only `jobs.close_tells_customer` changes.

## The tech's phone, no change here

- The tech is not told, as when the office closes an arrived job today
- **Offline queue**: a move or close saved on the phone gets 409 and writes nothing: no event, no "on
  the way" email, no second ledger move. The phone reads the job again, gets 404 (no longer active)
  and shows "not sent" with the reason. A saved close behind that move waits until it is dismissed

## Clients, after this PR

- **Web** (B521): `closeShown` in `apps/web/src/features/jobs/close.ts` is the one place, for the footer
  and for the open form's "this job changed". No new words.
  Autopilot default (Edan can change): on accepted and on the way the button is a secondary one,
  because the usual next step is the tech's; on arrived it stays the main one
- **Another tech under the open form** (B521): the form remembers the tech it opened with. Another one is
  "this job changed", and no split is asked or shown. Opened again it keeps what is about the customer or the business, never what
  the old tech had or paid (`forAnotherTech` in `close.ts`)
- **Still open**: `closeJob` and `previewJobClose` don't name a tech, so a change the web has not read
  yet is not caught. A `techId` the caller saw, checked under the job's lock, would close that gap
- **Phone**: there is no owner close. `OwnerJobScreen` has none, and `CloseJobScreen` reads
  `getJobWork`, which answers only the caller's own active job. It needs a Close button on
  `owner-job`, the close screen fed from `getJobDetail`, and a design. An owner on their own job
  still sees On my way, Arrived, Close there

## Risks (money)

- **Closed by mistake on a job not done yet**: possible for `job.view_all` only. The close is on
  record with the closer, the amount can be corrected, the status can't go back
- **The jump used elsewhere**: the flag names one job, is cleared after the update, and is guarded
