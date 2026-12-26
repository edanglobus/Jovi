# Shape: jobs to settle

Asked by Edan on 2026-12-25: "the unsetteled job will be aggregated that the user will see what jobs he still have to
settle down payment with the tech / customer". Status: **approved by Edan on 2026-12-25** (`design/v4/job-by-link`: `phone-7`,
`phone-12`, `phone-13`, `web-6`). For all jobs, not only jobs by link.

Builds on: `2026-12-15-0630-owner-balances`, `2026-12-14-0700-settlement`, `2026-12-24-0141-unpaid-in-job-lists` (the word Unpaid),
`2026-12-25-2200-job-by-link` (agree later).

## The page

Money gets one row, "14 jobs to settle", that opens the list. Money itself keeps its totals and Settle up.

| Group              | A job is in it when                                                             | Button                     |
| ------------------ | ------------------------------------------------------------------------------- | -------------------------- |
| Pay to set         | It is done, sent with agree later, and has no share yet (from B665)             | Set pay, on the job        |
| Customers owe you  | It is done and has an unpaid invoice (the glossary's Unpaid), of any age        | Mark paid, on the job      |
| One group per tech | It has ledger entries after the tech's last settle-up, as `listBalances` counts | Settle up, **on the tech** |

- **Settle up stays per tech**: it closes the whole balance, as today. A job can't be settled alone, so the button is on the group
- The group's title is the balance: "Dani owes $310.00", "You owe Carlos $63.00". A job's amount is the sum of its open entries, so the
  jobs add up to the title. The ledger refuses an entry without a job, so there is no line for one
- A job can owe both ways: it shows in both groups and counts once. All 14, Techs 13, Customers 2
- Order: pay to set, customers (oldest first), then techs by the size of the balance; jobs newest first, 2 shown, then "4 more jobs"
- A customer waiting more than 7 days is amber, the same age as Needs you on Today
- People who left or work by link are in it while something is open. A job the owner did alone has no split and is never under a tech
- **Autopilot default** (2026-12-25): an owner has a group while their open balance is not 0, as in `listBalances`, so Settle up can
  close it: jobs closed before owners had no split (B641), corrections, a tech who became an owner. Their jobs that sum to 0 are
  left out. A new owner job moves 0, so the line above stays true for it
- A canceled or not done job with an unpaid invoice is not listed; Unpaid and Insights still count it (B591)
- Nothing open: "All settled", one green line. A group with nothing is not shown
- Today, the Unpaid view in Jobs and the Insights card stay. They use the same rule for Unpaid, but also count jobs that
  are not done, so their total can be higher

## Contract (`packages/shared/src/contract/ledger.ts`)

`GET /v1/jobs-to-settle`, `businessId`. Access `balance.view_all`; "Customers owe you" also needs `job.close` and "Pay to set" `team.manage`, else the
group is left out. Answer: the three counts, the totals, and the groups with their jobs (customer name, job type, day, amount in
cents, which side owes, and for customers the invoice and its age). The API counts and sums; the apps only show. Errors: 400, 403, 404.

- At most 50 jobs per group, with the full count. Past 50, a tech's group links to the tech's page in Money, customers' to the Unpaid view
- Read in one snapshot, so a settle-up in between can't make the titles and the jobs disagree
- The buttons use today's routes: `closeSettlement` with the balance the owner saw (hidden without `settlement.manage`), mark paid, and set pay (B665)
- `kind` of a group is open text for the app: an older app skips a group it doesn't know

## In the apps (B670). Autopilot default (Edan can change)

- 2 jobs per group, then "4 more jobs" opens the rest in place, on web and phone
- The row in Money stays when nothing is open and says "All settled"; without a number when the count can't be read
- A balance of 0 with open jobs says "You and Mike are even". Without `customer.view` a job goes by its number
- When the last group of the filter that is on leaves, All is on, so the page is never blank
- An open Settle up or Mark paid can't send while the list is old or the phone is offline; another business closes both
- The phone has its own Mark paid sheet, with the web's words. A follow-up joins it with the one in `features/invoices` (B589)

## Out of scope

Part payments by a customer (an invoice is paid or not, as today), a done job with no invoice, reminders to customers, a
tech's own list (My pay has it), export.

Later: "works by link" in a tech's band (the API has no flag for it yet, B657 and B658), and customers past 50 on the phone, which
has no Unpaid list yet (B589): it says "See them on the web".
