# Acceptance: close a job as Not paid (B933)

Olive is the owner, Ann a tech at 30% without `job.view_all`.

## Close

- [x] Given Ann's arrived job, when she closes it as not paid with $200, then it is done, `money` is null, `notPaid` has $200, and no ledger row is written
- [x] Given no price, when it is closed as not paid, then it is done and `notPaid` amounts are null
- [x] Given a tax rate of 8.25%, then `notPaid.totalCents` has the tax on top
- [x] Given parts above the price and no confirm, then 409 `parts_above_amount_not_confirmed`; with no price nothing is asked
- [x] Given another tech's job, then 404; given a new, done or canceled job, then 409
- [x] Given a customer email and a note for next time, then both are saved with the close

## Mark paid

- [x] Given Ann's job closed not paid at $200, when it is marked paid in cash that Ann has, then its money is as if closed so, and one ledger move of -$140 is Ann's
- [x] Given a job closed with no price, when it is marked paid with $150 by card, then the amount is $150 and the move is +$45
- [x] Given Ann's percent changed after the close, then the percent of the close is used
- [x] Given a part Ann paid, then she gets it back first
- [x] Given an owner's own job, then no money moves
- [x] Given a job already paid, or closed as paid, then 409 `illegal_status_change`; another tech gets 404
- [x] Given the same key twice, then one move; two people at once, then one gets 409
- [x] Given its invoice was sent, then the invoice is paid too, the same way
- [x] Given a job closed not paid, when its invoice is marked paid, then 409 `job_not_paid` and nothing changes

## Lists and numbers

- [x] Given jobs closed not paid, when `unpaid` is asked in search or the table, then they are there with `notPaid`, and paid ones are not
- [x] Given `withUnpaid`, then the job is under Needs you as `unpaid` and its total is in `unpaidCents`, once, also with a sent invoice
- [x] Given a not paid job closed today, then Today shows it as not paid and paid today doesn't count it
- [x] Given it was closed more than 7 days ago, then Today's not paid line counts it
- [x] Given a not paid job, then the month, the tech's pay and the reports leave it out, and count it on its close day once paid; Insights counts it as unpaid
- [x] Given a not paid job, when the job list is exported, then its row says Not paid with no amount, and the money totals leave it out
- [x] Given a job whose invoice is paid, when it is closed as not paid, then 409 `invoice_paid`
- [x] Given an invoice sent after the close at another price, then what is owed is the price of the invoice
- [x] Given an outside tech with a not paid job, when they are removed, then it is refused
- [x] Given a not paid job, then a receipt and an amount fix are refused, and a new invoice takes its price

## Screens (web and phone)

- [x] Given the close form with no price, then only Not paid can close it, and it says the price is asked later
- [x] Given Not paid is chosen, then who has the money is not asked and the button says so
- [x] Given a not paid job, then its page and row say Not paid with what is owed or "No price yet", and offer Mark paid
- [x] Given Mark paid, then the price is filled in when there is one, and it can't be sent without a price and how
- [x] Given no connection on the phone, then a not paid close waits and is sent later, as any close
