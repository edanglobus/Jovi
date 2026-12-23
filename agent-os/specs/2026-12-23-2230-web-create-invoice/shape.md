# Shape: create an invoice and edit a draft on the web (B562)

A job without an invoice offers "Create invoice"; a draft is a form like the estimate's; "Make a new version" of
a sent invoice opens that form. Builds on B336 (`../2026-12-23-1930-web-invoice-screens`). Look: the approved
`design/v4/v0-release/web-estimate.png` for a draft, `web-invoice.png` for the rest. **No API change.**

## Routes used

New here: `createInvoice`, `editInvoice`, `getCustomer` (the email, with `customer.view`), `getJobMoney` (how a done job was paid). As before: `getJobInvoice`,
`getInvoice`, `sendInvoice`, `reviseInvoice`, `getJobDetail`.

## Create

- **Who and when, as the API says**: `job.close` (the page also asks `job.view_all`), any open or done job. Not on a
  canceled job, nor once the customer is erased (404); the
  drawer's job says so, so its card offers none either
- **Card** in the drawer: "Create invoice", a link to `/jobs/<id>/invoice`. `JobPanel` passes the job and
  whether the person has `customer.view`
- **Page**: nothing is made by looking. It says what the invoice starts with and has one button, Create invoice
- The button sends `createInvoice` with only the business. **The API picks the lines**: the approved estimate's lines and tax
  (on a done job only when its total is the amount charged), else one line with the job type and price, else none. The
  page never copies an estimate or a price itself. The answer opens as the draft's form
- The number is used at once, and a draft can't be deleted (no route)

## The draft's form

- Items with quantity and price, tax and the note: all that `editInvoice` takes. Beside them: Send to, Options, History.
  No Payment card on a form. Save draft and Send by email on top
- Amounts are the last saved answer. When an item or the tax changes they read "—" with "Save to see the new total"
- Send by email saves first when something is unsaved, then opens B336's check with the saved total
- With no customer email, Send by email is off and a line says why; saving still works. An email that isn't known (no
  `customer.view`, or that read failed) blocks nothing: the API's 422 says it

## Send as already paid

- B335's rule: who paid at the close never gets a bill that says money is due. `sendInvoice` takes `paymentMethod` for
  that, and the invoice goes out paid. An owner can now invoice every done job, so it is in scope here
- The check asks how it was paid: Not paid yet, Cash, Card, Check, Zelle, Venmo. Not paid yet sends no `paymentMethod`
- Done job: the payment method it was closed with is picked, read from `getJobMoney` (`job.view_all`) once a draft shows as
  a form. While that loads or when it fails nothing is picked, and the send waits for a pick (decided by autopilot). Open
  job: Not paid yet is picked. Either can be changed
- The job is read again right before the send, and a done one's payment method too. Closed or paid another way meanwhile:
  nothing is sent and the check asks again with the job's payment method; canceled: a line says so; not readable: nothing is
  sent. A payment method that never could be read doesn't stop a pick by hand
- The way is part of the send's Idempotency-Key action: another way is another send. After a lost answer the read before the
  next Confirm finds it sent the way it was tried (`paid` with that method, or unpaid): that counts as sent

## What a version offers now (`invoiceActions`)

| Version shown                                                    | Offers                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Draft                                                            | the form: Save draft, Send by email                        |
| Draft, job canceled, customer erased, or another version is paid | nothing, read only as the paper                            |
| Sent, the newest version                                         | Download PDF, Resend, **Make a new version**, Mark as paid |
| Sent and `wentOutPaid`, the newest version                       | Download PDF, Make a new version, Mark as paid             |
| Sent, a newer draft exists                                       | as before, no Make a new version; See version 2            |

Paid, replaced, erased and canceled rows stay as in B336. A sent version of a canceled job has no new version.

## Changed meanwhile and lost answers

- **`editInvoice` and `sendInvoice` don't check `updatedAt`** (the estimate's do, B486). So the page reads the version
  again right before a save or send and stops if it moved. This narrows the race, it doesn't close it (row proposed)
- A stopped save keeps the typed text under a banner with Show the saved one
- **Create** has one `Idempotency-Key` per page until it is answered: Try again never makes two
- **Save** is a PATCH with no key. After a lost answer the read before Try again finds the draft holding what was typed: that
  counts as saved
- With nothing typed, Send by email reads the draft before its check opens; a changed one shows with a line instead
- A refusal (409, 403, 404) of a save or send reads the invoice again, drops the typed text (nothing can save it) and says why in one line.
  `total_too_large` keeps it
- A background read never takes typed text away. Typed text is not kept in `sessionStorage`: the note may name a customer

## Where code goes (shared parts move down, none is copied)

- `packages/shared/src/priced-form.ts`: lines, tax and note as typed, their check, `changed`, blank lines, percent
  text; out of `estimate-form.ts`, which adds "valid for" and keeps its exports. Limits stay `estimateLimits`
- `apps/web/src/features/ui`: the items table with fields, the tax and note fields with their problem words, the Send to card,
  the leave check, `use-field-focus`, one action at a time (`use-one-action`), the customer email's query, and the typed state (form over its saved base, problems,
  focus). Words that both use move to shared keys; "estimate" or "invoice" comes in as a prop
- `features/estimates` uses them from there: **no behavior or word changes, its tests stay as they are**
- `features/invoices`: the create part, the draft's form, `invoiceActions`

## Two leftovers of #842

- "Invoice 1001 is marked paid" is said only when the answer is `paid`. A repeat answers the invoice as it is now, so
  if it was undone meanwhile the line is "This invoice isn't marked paid any more"
- In `use-invoice-actions.ts` the comment about `updatedAt` moves from `write` to where the keys are made

## Decisions (decided by autopilot, small and reversible)

- The card links to the page and the button there creates: a number is never used by a stray press in the drawer
- Make a new version shows on every unpaid newest version, not only `wentOutPaid`, now that there is a form. The line under
  History says the design's thought: to fix a sent invoice, make a new version; the old one stays in history
- No empty form before the create (unlike estimates): only the API knows the lines to start from
- See version 1 from a draft with unsaved text keeps that text; coming back shows it. Leaving the page asks
- A draft while another version is paid is read only (it had Send by email in B336, which the API always refused)
- Typed text goes from view, unasked, once nothing can save it: the job is canceled, the customer erased or another
  version paid. Over a draft someone else sent it stays, and Save draft says it changed
- Read only drafts keep the paper and the Payment card, as in B336

## Proposed rows

- API: `editInvoice` and `sendInvoice` refuse when it changed since the app read it (`updatedAt`), as B486 for estimates
