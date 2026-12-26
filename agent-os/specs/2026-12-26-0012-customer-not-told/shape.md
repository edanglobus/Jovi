# Shape: the customer got no message (B686)

Parent, approved by Edan on 2026-12-25: `agent-os/specs/2026-12-25-2350-paid-features` (shape.md, the "Texts" row and
"Tech"; tasks.md point 10). Picture: `design/v4/paid-features/phone-5-tech-tells-customer.png`.

V0 sends email only. When a tech goes on the way and no email can go out, the customer hears nothing and nobody knows.
Now the job says it, with Text and Call. We send nothing: both open the person's own phone app, Text with the words ready.

## When

- Only "on the way", the one message sent while somebody can still tell the customer. The card is there while the job is
  on the way and goes at Arrived, Close, Customer canceled, Cancel, or when the job goes back to the owner
- A message that did not go out is one of: no email saved, the customer unsubscribed, the business has no postal address
  (every email needs one), the day's email limit, the provider refused it, or a send that failed and is tried again

| What happened                             | The job says so                                     |
| ----------------------------------------- | --------------------------------------------------- |
| No email, unsubscribed, no postal address | At once: the mark is saved with the move            |
| Daily limit, or the provider refused it   | When the send was tried, seconds later              |
| The provider was down, we try again       | From the first failed try, until a try gets through |
| Still waiting for its first try, or sent  | Never. We don't guess                               |
| On the way before this shipped            | Never                                               |

- The move never waits for this and never fails because of it. A move saved offline: the card comes once it is sent and
  the job is read again
- Taken back and on the way again: only the newest move counts
- An email typed later does not take the card away: the message was never sent

## Who sees it

- **Tech** (`getJobWork`): on their own job. Not on a job they added, the answer is `false` there: it would tell whether the
  business knew the customer (B435, `jobs.my_typed_contacts`). An owner who works the job sees it, also when they added it
- **Owner** (`getJobDetail`): only with `customer.view`, as the customer's phone. Also on a job a tech added
- No one is told why. After the close nobody reads it, so nothing new to hide from the tech
- Never a word about plans, limits or email settings on the tech's side

## Contract

No new route, no new error. One new field in two answers, in `packages/shared/src/contract/jobs.ts`:

| Route          | Field                           |
| -------------- | ------------------------------- |
| `getJobWork`   | `customerNotTold?: boolean`     |
| `getJobDetail` | `job.customerNotTold?: boolean` |

The API always sends it. Optional so a copy saved by an older app still reads; missing counts as `false`.

## Data (migration `20261226190000_customer_not_told.sql`)

- Table `messaging.untold_moves`: `id`, `business_id`, `job_id`, `event_id`, `told_at`, `created_at`. One row per move with no
  message, or told; `told_at` is set when a try got through. Unique (business_id, event_id), a key to the job. Built like
  `messaging.receipt_sends`: RLS on, no role reads it, audit trigger, `audit.columns` (nothing personal)
- `messaging.settle_on_the_way(business, job, event, told)`: `jovi_api`, no caller (42501 with one). `false` adds the row
  once, `true` sets `told_at` and adds the row when there is none, so a repeat that fails can't undo it. An event that is not this job's on the way move writes nothing
- `messaging.mark_untold(business, job, event)`: the one insert, used by the call above and by the trigger; granted to no one
- `messaging.is_untold(business, job, event)`: the door jobs reads through, granted to no one
- `jobs.queue_on_the_way()` (the trigger that writes `JobMovedOnTheWay`) also asks `messaging.on_the_way_email` whether an
  email can go: `no_email`, a `suppressed` address or no postal address saves the row in the same transaction. An error there is a
  warning, never a failed move; the listener writes the same row again
- `jobs.customer_not_told(saved jobs.jobs)`: status `on_the_way` and its newest event is untold. Granted to no one
- `jobs.work_view` and `jobs.job_detail` get `customer_not_told`. Replace their newest versions (`20261226030000`,
  `20261222200000`), nothing else changed

The listener `messaging/application/on-the-way.ts`: every way out with no email calls `settle(false)`, but not when the job
is gone or not on the way any more. A failed try that is tried again calls it and then throws the first error, also when
the call itself fails. A sent email calls `settle(true)`.

## Screens

**Phone, the tech's job page** (as pictured, under the head card): Card with

- "Tell Kevin you're on the way" and "Kevin got no message from us." First name only. No name: "Tell the customer you're on
  the way", "The customer got no message from us."
- Two secondary buttons: Text (`message` icon) and Call (`phone`). They open `sms:` and `tel:` like those in the head card; no app
  for the link: the page's own "couldn't open" note
- The words of the text: "Hi Kevin, this is Lock Pros. I'm on the way to you." Without a name: "Hi, this is ...". Without the
  business's name on the phone: "Hi Kevin, I'm on the way to you."
- Shown only while the status on screen is On the way: a saved "I've arrived" hides it at once
- The page reads the job again right after the move (as today), once more 15 seconds later while it is open, and when the app
  comes back to the front

**Web, the job panel** (no picture; the panel's own v4 parts, Edan allows that): a `DrawerSection` right under the banners

- Title "Kevin doesn't know Dani is on the way", line "Kevin got no message from us.", and Text and Call as the small secondary
  `ButtonLink`s of the head. Read aloud as "Text Kevin that Dani is on the way" and "Call Kevin", so they differ from the head's
- The words: "Hi Kevin, this is Lock Pros. Dani is on the way to you."
- The owner is the tech of the job: the phone's words ("Tell Kevin you're on the way", "I'm on the way to you")
- The panel reads the job when it opens and when the window gets the focus back, as today. No live signal
- No tech name: "your technician" in the text, "the tech" in the title

**No phone number**: every live customer has one (the database asks for it). An erased customer has none: the tech's job page is gone
and the owner's panel has no customer, so there is no card. Should a number be missing anyway, the words show with no buttons.

The words of the text live once in `@jovi/shared` (`on-the-way-text.ts`), used by both apps with `smsUrl` and `callUrl`.
`firstNameOf` moves from the web's `features/ui` down to shared.

## Autopilot defaults (Edan can change)

- The card stays after Text or Call: we can't know whether the text was sent. It goes at Arrived
- A failed send shows the card while we still try. The customer may hear it twice, which is better than not at all
- "I" in the tech's text and no tech name: the phone doesn't hold the person's own name today
- Today (the next job card, phone) and the owner's lists don't show it. Only the job does
- Only what is sent to say somebody is coming. A receipt that did not go out stays as it is

- A customer already told stays told: if the same move is tried again and fails, no card comes
- The tech's name is the first name only, as the customer's, in the title and in the text
- A close saved on the phone (also "Customer canceled") hides the card at once, like a saved "I've arrived"

## Out of scope

- Sending texts (B30, B687)
- The owner's job page on the phone (`features/owner-job` is held by another PR). `getJobDetail` already gives the field, so it is
  one card later. An owner who works the job themselves has the tech's page
- The card on Today: a tech who presses On my way there and never opens the job doesn't see it. Worth a row of its own
- Telling the customer about a cancel or a new time: nothing is sent for those today
- Adding the missing email from the card
