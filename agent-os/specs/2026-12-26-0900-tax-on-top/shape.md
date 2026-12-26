# Shape: tax on top of the job's price (B718 to B721)

Edan, 2026-12-26, on issue #887: "the prices doesn't include the taxes. Give the ability of the tech owner, the one who closed
the job, or the owner that create the job to put the taxes by percentage."

A job's price and amount are **before tax**. The tax is a percent on top. The customer pays amount + tax.

## Who sets it, and when

- The owner on New job and Edit job, next to the price (`job.create`). New job starts with the
  business's saved rate (B487); Edit job shows only the job's own rate, so opening it changes nothing
- Whoever closes the job, tech or owner, on the close form (`job.close`). It starts with the job's rate, else the saved one
- Who keeps the tax: Settings, Business, under the tax rate (web B719, phone B720)
- The owner after the close, with Correct amount (`job.change_amount_after_close`). "Accept and pay"
  keeps the rate and asks for the price before tax
- Empty means no tax. 0 to 100 with two decimals, as on an estimate

## Money

`tax = amount x rate`, rounded half up to a cent: `taxOf`, the one rule for estimates, invoices and jobs.

**Each business decides who keeps the tax** (Edan, 2026-12-26), in its settings: `techSharesTax`, false by default.

- **The business keeps it all** (default): the tech's share is their percent of the amount before tax
- **Split like the price**: the tech's percent counts on amount + tax

Either way the business is the one that pays the tax to the state, so `business share = amount - tech share` and the two still add up
to the amount: monthly numbers, profit and history keep working. The job keeps the choice it closed with, so a change counts only for jobs
closed after it, and a later correction uses the old one.

Whoever holds the money owes the other: the tech owes business share + tax, or the business owes the tech share.

| $100 job, 8% tax, tech gets 40% | Business keeps it | Split like the price |
| ------------------------------- | ----------------- | -------------------- |
| The tech's share                | $40               | $43.20               |
| The tech took $108 cash         | -$68              | -$64.80              |
| The business took $108 by card  | +$40              | +$43.20              |

An owner who does the job has no split and no move (B641), with tax too.

## Data

`jobs.jobs`: `tax_basis_points` (0 to 10000, null: nobody set it) and `tax_cents` and `tech_shares_tax` (set
at close). Jobs closed before have null and count as no tax: nobody is billed again. `identity.businesses.tech_shares_tax`, not null, false.

## Contract (B718, no new route, only optional fields)

| Route                                                  | Change                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| `createJob`, `editJob`                                 | body `taxBasisPoints`, null clears it                               |
| `closeJob`, `previewJobClose`                          | body `taxBasisPoints`, left out, null or 0: no tax                  |
| `correctJobAmount`, `previewJobCorrection`             | `taxBasisPoints`, left out: the rate it closed with; 0: no tax      |
| `getBusinessDetails`, `updateBusinessDetails`          | `techSharesTax` (`business.manage`)                                 |
| the job routes' answers, `getJobMoney`, `getJobDetail` | `taxBasisPoints`, `taxCents`, `totalCents` where there is an amount |

A tech may close with another rate than the owner's (Edan: "the one who closed the job"). The new close form starts with
the job's rate, else the saved one, and sends it. An app from before this asks for "Customer paid" and sends no rate: its
number is all the customer paid, so tax is never added on top of it. The owner always sees a job's rate and tax on the job.

The owner's preview of a tech percent (`previewJobPercent`) counts the shared tax too, so it says what the close will do.

## Documents

- **Receipt**: with tax it shows the price, "Tax 8.25%" and the total paid; the email says the total
- **Invoice** made without an approved estimate: a done job's own rate; an open job's own rate, else the saved one. A done job
  with no tax gets none: the invoice must equal what was charged
- **Approved estimate**: today its total with tax becomes the job's price. Now its amount before tax becomes the price and its rate
  the job's rate. Open jobs priced before this are changed the same way, so nothing is taxed twice.
  Closed ones keep what was charged

## Slices

- B718 API and database. B719 web. B720 phone. B721 tax in the jobs export and settle-up lines, and the month's tax to hand over

## Out of scope

Rates by state or ZIP, items without tax, canceling an invoice (B591)
