# Shape: unpaid invoices in Jobs and on Today, on the phone (B589, B590's phone half)

The web has both. Sources: V0 F16; `../2026-12-24-0141-unpaid-in-job-lists` (what unpaid means, the contract, Mark
paid); `../2026-12-24-0935-unpaid-needs-you` (the row on Today); `design/v4/calendar-customers/phone-jobs.png`
(the Unpaid chip, "$95 not paid, Sat", Mark paid). No API, table or shared rule changes: the routes answer all of it.

## Jobs

| Part         | What changes                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Every read   | The table's ask sends `withUnpaid: true`                                                                                        |
| Chips        | All, Needs you, In progress, **Unpaid**, Canceled. Unpaid sends `unpaid: true` and drops a picked status                        |
| Count line   | With something unpaid: "8 jobs", "$835 paid, $95 unpaid"; with nothing paid only "$95 unpaid". Else "$835 total" as today       |
| Needs you    | An unpaid done job: "$95 not paid, Dec 19", amber; a job of today says its time                                                 |
| Other rows   | "$95 not paid" is first on an open, canceled or paid-ahead row, amber. A late one keeps its line and color, and it ends with it |
| Button       | The one of its reason first (Assign, Call). Else **Mark paid**, read aloud with the job                                         |
| Empty Unpaid | "No unpaid jobs", "Invoices you sent that aren't paid yet show here."                                                           |

The money is the invoice's total. The day is "Dec 19", as on the other rows of the tab, not the picture's "Sat": an
unpaid job can be months old.

**Mark paid** is `features/invoices`' own check, words and keys, through its door:

- `MarkPaidCheck` (B670, Jobs to settle has it too) works over the row's id, number and total, so opening it reads nothing.
  `PageCheck` draws it for the invoice page and for the lists. No second dialog
- Confirm needs a payment method. One `payInvoice` at a time; Confirm again in the same open check keeps its key, a check
  opened again is a new action
- Worked: the check closes, "Invoice 1042 is marked paid" shows over the list, and the list is read again
- Refused (`invoice_paid`, `invoice_replaced`, 403, 404): the check closes, the line says why, the list is read again. Any
  other failure keeps the check open with its line. A repeat that answers an invoice not paid any more says so
- The line goes when a chip, a filter, a saved set or a search changes, or another check opens (B598 on the web)
- A list that is refused closes the check: it holds the invoice's number and total

## Today

One more row, the last one, under Needs you, from the board's `unpaid`:

| Part   | Words                                                                   |
| ------ | ----------------------------------------------------------------------- |
| Title  | "2 unpaid invoices", "1 unpaid invoice"                                 |
| Line   | "$815, sent over a week ago", gray                                      |
| Button | Review, "Review: 2 unpaid invoices": opens Jobs with the Unpaid chip on |

- The card's count adds 1 for the row, as it counts the rows. "3 more" still counts only the API's rows
- Review opens Jobs with `view=unpaid`. Jobs turns the chip on, drops the search and other filters, and takes the param
  away, so the next Review works again. The first filter a page gives to the Jobs tab: B592 can use the same way

## Permissions

Display only, the API decides. The chip needs `job.view_all` and `job.close`, as the invoice page. A tech's own list does
not change. Without `job.close` the API sends no unpaid invoice, so there is no word and no Mark paid.

## Decisions (small and reversible)

- Two businesses: Jobs shows one of them, so the row of the other has no Review, never the first one's jobs
- "$835 total" stays when nothing is unpaid: the same done money as before

## Left out: no picture, or not asked

- A two-line amount ("$185" over "Paid"): the phone's list row has one line there
- "See unpaid jobs" from Insights (B592), Mark paid on Today, voiding an invoice (B591)

## Touches

`apps/mobile/src/features/search`, `features/invoices`, `features/board`, `features/job-words`, `apps/mobile/src/i18n/en.ts`,
`apps/mobile/test`, `apps/mobile/AGENTS.md`. Tables: none.
