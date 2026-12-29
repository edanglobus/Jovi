# Shape: close a job as Not paid (B933)

Edan, 2026-12-29: "I want that the user will be able to close a job like without a price and to put it
only under not paid, or to close it with a price, and then he can also put not paid but with the price
that he closed with the customer."

Today a close always needs a price and how the customer paid. A job done on credit has to stay open or
gets a false "Cash".

## Rules

| The person closes with | They can choose             | Later                                                    |
| ---------------------- | --------------------------- | -------------------------------------------------------- |
| No price               | Only Not paid               | Mark paid asks for the price, how, and who has the money |
| A price                | How it was paid or Not paid | Mark paid has the price filled in, and asks how and who  |

- A price of 0 is a price. An empty field is no price
- The job is done, with the real close time: the customer's messages after a job go out as for any close
- **Who marks it paid**: who could close it. The job's tech, or someone who sees every job; both with `job.close`
- **The tech's part** (our default, Edan was told): counted at Mark paid, not before. The percent, the tax
  rule and the parts are those of the close, so a percent changed since then changes nothing. The ledger
  move is written at Mark paid, so it is in the open week and never in a week already settled
- **Reports** count money customers paid: a not paid job is in no money number, list of earnings, average
  until it is paid. Then it counts on the day it was closed. It is a done job on Today
- **Not paid** in lists and filters means both: an invoice sent and not marked paid, and a job closed as
  not paid. One job counts once. With both, the invoice
  is what is owed: its total in lists, and its price is what Mark paid starts with
- **Paid before the close**: a job whose invoice is marked paid can't be closed as not paid (`invoice_paid`)
- **Insights** "Unpaid" counts not paid jobs too, from the day of the close: it says what customers owe, not
  what they paid
- **A tech who leaves**: an outside tech with a not paid job can't be removed (`has_open_job`). A member who is
  erased or deletes their account can: their part goes to the past member's balance when the job is paid
- **One Mark paid**: marking the job paid also marks its sent invoice paid, the same way. The other way
  round is refused (`job_not_paid`), as an invoice doesn't know who has the money; the app opens the job
- No receipt and no amount fix before it is paid. An invoice for it takes its price
- Mark paid can't be undone; the amount can be corrected after it, as after any close

## Contract

- `closeJob`: a third `result`, `not_paid`: `amountCents` optional, tax, parts, email and note as `done`,
  no `paymentMethod` or `paidTo`. The answer is `done` with `money: null` and `notPaid`
- `markJobPaid`, `POST /v1/jobs/{jobId}/mark-paid`, `job.close`, idempotent: `amountCents`,
  `paymentMethod`, `paidTo?`, `confirmPartsAboveAmount`. Answers as `closeJob`
- `notPaid` `{ amountCents, taxBasisPoints, taxCents, totalCents }` (amounts null: no price yet) on a close
  answer, on list and table rows and on the job's detail. Optional, so older apps and APIs keep working

## Database

- `jobs.unpaid_closes`, one row for each job closed as not paid: the price if any, the percent and tax rule
  of the close, `paid_at` and `paid_by`. No grant. The job's own money columns stay null until paid
- No `deleted_at`: the row is part of the job's money and is never taken back
- `jobs.lock_closed_money` lets them be filled once, under the mark `jobs.paying`

## Not here

- A tech's Today lists what they earned, so a not paid job shows only in their Jobs (row B947)
- The parts of a not paid job show on its page once it is paid
- Part payments and deposits, a due date, reminders to the customer
- Not paid on the page of a job link (a tech with no app): they tell the owner, who marks it
