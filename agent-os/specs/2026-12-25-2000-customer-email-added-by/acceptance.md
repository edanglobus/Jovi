# Acceptance: the owner sees who added a customer's email (B596)

Each line becomes one test with the same words. Dani Reyes is a tech, Olive the owner. "The card" is `getCustomer`.

## Who added it (pgTAP, `supabase/tests/customer_email_added_by.sql`)

- [ ] Given a customer with no email, when Dani closes their job with one, then the card's `email_added_by` is Dani Reyes
- [ ] Given Dani adds a job with an email for a customer with none, then it is Dani Reyes
- [ ] Given a customer with no email, then it is null
- [ ] Given Olive typed the email, on a new job, at a close or in an edit, then it is null
- [ ] Given Dani typed it, when Olive replaces it, then it is null; when she changes only the name, it is still Dani Reyes
- [ ] Given Dani typed it, when another tech closes a later job with another email, then it is still Dani Reyes
- [ ] Given Tom's and Dani's added jobs both had an email, when Tom undoes his and Dani's email takes its place, then it is Dani Reyes, not Tom
- [ ] Given Dani typed it, when Dani is turned off or removed from the team, then it is still Dani Reyes
- [ ] Given Dani typed it, when Dani is erased or deletes their account, then it is there with a null name
- [ ] Given Dani typed it, when Dani's role gets `job.create`, then it is null

## API (`customers.routes.db.test.ts`, `customer-edit.routes.db.test.ts`)

- [ ] Given Dani closed a job with an email, when Olive opens the customer, then `emailAddedBy` is `{ name: "Dani Reyes" }`
- [ ] Given that customer, when Olive changes the email, then the answer has `emailAddedBy` null
- [ ] Given a card with no `emailAddedBy` (an older API), then the contract still takes it

## Web, customer panel

- [ ] Given `emailAddedBy` has a name, when the panel opens, then Details shows "Added by Dani Reyes" under the email
- [ ] Given its name is null, then it says "Added by Removed person"
- [ ] Given it is null or missing, then the email stands alone
- [ ] Given Olive saves another email in the panel, then the line is gone

## Phone, customer page

- [ ] Given `emailAddedBy` has a name, then the email's label is "Email, added by Dani Reyes"
- [ ] Given it is null or missing, then the label is "Email"

## Permissions

- [ ] Given Dani, a tech, when they ask for the card, then 403 as before
- [ ] Given the owner of business B, when they ask for a customer of A, then 404 as before
- [ ] Given Dani is a tech in A and an owner in B, when Dani types an email in each, then only A's customer names Dani
- [ ] Given a signed-in person or `jovi_api` at the database, when they call `customers.email_added_by` or `jobs.email_filled_by`, then it is refused

Out of scope: see `shape.md`.
