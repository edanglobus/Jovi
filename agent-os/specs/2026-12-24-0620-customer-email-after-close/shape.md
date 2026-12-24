# Shape: A tech fills an empty customer email, never changes one (B496)

Backlog row B496, from `2026-12-23-0008-contact-ends-at-close` (#752, B433), "Known, not closed here".

## What we found (checked on `pre-develop`, 2026-12-24)

The hole is real, but it is the close itself, not a later save.

| Path                                                                             | Can a tech point the customer's email at themselves?                                                |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /v1/jobs/{jobId}/close` with `customerEmail` -> `jobs.save_customer_email` | **Yes, over a saved one too**: `customers.set_email` replaces it. The receipt goes to the new email |
| The same function in the 24 h after the close                                    | Allowed in SQL, but no route calls it then: only create job and close job do, in their transaction  |
| `sendInvoice`, also of a new version (`documents.send_invoice`)                  | Follows: it reads the saved email, so it goes to the one the tech put there                         |
| `resendInvoice` (`documents.resend_invoice`)                                     | No: it goes to the invoice's own `sent_to`, fixed at the send                                       |
| Receipt and review request (`messaging.receipt_email`, `review_request_email`)   | Follow the saved email, as `sendInvoice`                                                            |
| `sendEstimate`, `resendEstimate`                                                 | Refused once the job is closed. Emails of the customer's next jobs follow the saved email           |
| A job the tech added (`addOwnJob`, and its close)                                | Fills only an empty email already (B435)                                                            |
| `editCustomer`                                                                   | No: needs `customer.edit` and `customer.view`, which only owners hold                               |

Why it matters: the owner's saved email is lost without a word, the customer never gets the receipt that
shows the real amount, and every later email for that customer goes to the tech.

## The rule

**A person without `job.create` fills an empty email, and never changes a saved one.** It is the rule a
tech already has on a job they added (B435), now for every job.

- The honest case stays: the customer has no email, gives it at the door, the tech types it on the close
  and the receipt goes out
- Who creates jobs (the owner) replaces a saved email as today, at create, at close and by editing the customer
- The answer is the same, `saved`, whether it was filled or not. Telling the tech "there is one already"
  would tell what the business knows about the customer (#310, B435). The close never fails for an email
- Two closes at once: the first fills, the second changes nothing (one `update ... where email is null`)
- The audit log already has who filled it (the tech's id, the email only as "changed")

## Change

- Migration `20261224140000_tech_fills_email.sql`: `create or replace` of `jobs.save_customer_email`, from its
  newest version (`20261223230000_edit_customer.sql`). No table, grant or signature changes
  - Same right check and same `not_found` as today
  - Without `job.create`, or on a job the caller added: `customers.lock_customer`, then
    `customers.fill_email` and `jobs.keep_saved_email`; answer `{outcome: saved}`
  - `jobs.tech_adds` (the typed email) is written only on a job the caller added, never on one another
    tech added
  - Else `customers.set_email`, as today
- `packages/shared/src/contract/jobs.ts`: only the text of `customerEmail` in `closeJob` ("fills an empty one;
  only someone who creates jobs replaces a saved one"), then `pnpm contract`. No route, field or error changes
- `supabase/AGENTS.md`: one line on the rule, next to the B433 line

No TypeScript logic, no screen, no words in the app.

## Decisions (Autopilot default, Edan can change)

1. **Fill only, over ending the edit at close**: a close is where the tech types the email, so ending it
   there would stop the honest receipt or change nothing
2. **The 24 h in SQL stay.** With fill only they do no harm, and a later "add the email" screen can use them
3. **A customer who gives a new email at the door**: the tech's typed one is dropped and the receipt goes
   to the saved one. The owner changes it on the customer
4. **A typo by the tech** is also the owner's to fix: a second try finds an email there

## Replaces

Three existing tests had a tech replace a saved email at the close. The last line of "The owner's customer" in
`2026-12-23-0032-tech-adds-job` now says the opposite (`own-jobs.routes.db.test.ts`). In
`idempotency.db.test.ts` and `estimate.page.db.test.ts` the owner closes instead; what they check is the same.

## What stays open

A tech can still type their own address where the customer has **none**. No check can tell it from the
customer's: refusing the tech's log in email only makes them use another. The owner sees the address on the
customer and as `sentTo` on the invoice.

## Out of scope

- Showing the owner "Email added by Dani at the close" on the customer. The audit log has it, but it needs an API
  field and a screen. Suggested as a new backlog row
- Telling the tech that their email was not used
- Repairing emails that a tech replaced before this: the old ones are not kept anywhere
