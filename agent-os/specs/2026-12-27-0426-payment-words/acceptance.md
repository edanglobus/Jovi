# Acceptance: payment method words (B808)

- [ ] Given the shared list, when it is read, then it has Cash, Card, Check, Zelle and Venmo, one for each payment method
- [ ] Given the job link close page, when it asks how the customer paid, then it shows Cash, Card, Zelle, Check, Venmo in that order, with every payment method once
- [ ] Given an invoice paid by each method, when its document is made, then the Paid line ends with that method's shared word
- [ ] Given a job paid by each method, when jobs are exported, then the payment column has that method's shared word

## Permissions

- Nothing changes: no route, no data read

## Out of scope

- The apps' `en.ts`, the receipt page and the "in cash" phrases of the job link page
