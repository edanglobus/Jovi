# Shape: tax on top of the job's price (B718 to B721)

Edan, 2026-12-26, on issue #887: "the prices doesn't include the taxes. Give the ability of the tech owner, the one who closed
the job, or the owner that create the job to put the taxes by percentage."

A job's price and amount are **before tax**. The tax is a percent on top. The customer pays amount + tax.

## Who sets it, and when

- The owner on New job and Edit job, next to the price (`job.create`). It starts with the business's saved rate (B487)
- Whoever closes the job, tech or owner, on the close form (`job.close`). It starts with the job's rate, else the saved one
- The owner after the close, with Correct amount (`job.change_amount_after_close`)
- Empty means no tax. 0 to 100 with two decimals, as on an estimate

## Money

`tax = amount x rate`, rounded half up to a cent: `taxOf`, the one rule for estimates, invoices and jobs.

**The business keeps all the tax**, as it pays it to the state. The split is on the amount before tax, so shares, percents,
monthly numbers and history don't change. Only who owes whom moves, when the tech holds the money:

| $100 job, 8% tax, tech gets 40% | Tech's ledger move       |
| ------------------------------- | ------------------------ |
| The tech took $108 cash         | -$68: $60 share + $8 tax |
| The business took $108 by card  | +$40, as without tax     |

Edan chose this on 2026-12-26.

An owner who does the job has no split and no move (B641), with tax too.

## Data

`jobs.jobs`: `tax_basis_points` (0 to 10000, null: nobody set it) and `tax_cents` (set at close). Jobs closed before have
null in both and count as no tax: nobody is billed again.

## Contract (B718, no new route, only optional fields)

| Route                                        | Change                                                              |
| -------------------------------------------- | ------------------------------------------------------------------- |
| `createJob`, `editJob`                       | body `taxBasisPoints`, null clears it                               |
| `closeJob`, `previewJobClose`                | body `taxBasisPoints`, left out: no tax (an older app shows none)   |
| `correctJobAmount`, `previewJobCorrection`   | `taxBasisPoints`, left out: the rate it closed with                 |
| their answers, `getJobMoney`, `getJobDetail` | `taxBasisPoints`, `taxCents`, `totalCents` where there is an amount |

## Documents

- **Receipt**: with tax it shows the price, "Tax (8.25%)" and the total paid; the email says the total
- **Invoice** made without an approved estimate: a done job's own rate; an open job's own rate, else the saved one. A done job
  with no tax gets none: the invoice must equal what was charged
- **Approved estimate**: today its total with tax becomes the job's price. Now its amount before tax becomes the price and its rate
  the job's rate. Jobs priced before this keep their number and have no rate, so nothing is taxed twice

## Slices

- B718 API and database. B719 web. B720 phone. B721 tax in the jobs export and settle-up lines, and the month's tax to hand over

## Out of scope

Rates by state or ZIP, items without tax, voiding an invoice (B591, still open on #887)
