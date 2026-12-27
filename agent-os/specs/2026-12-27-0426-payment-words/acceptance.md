# Acceptance: payment method words (B808)

- [x] Given the shared list, when it is read, then it has Cash, Card, Check, Zelle and Venmo, one for each payment method
- [x] Given the job link close page, when it asks how the customer paid, then it shows Cash, Card, Zelle, Check, Venmo in that order, with every payment method once
- [x] Given an invoice paid by each method, when its document is made, then the Paid line ends with that method's shared word
- [x] Given a job paid by each method, when jobs are exported, then the payment column has that method's shared word

## Permissions

- Nothing changes: no route, no data read

## Out of scope

- The apps' `en.ts`, the receipt page and the "in cash" phrases of the job link page
