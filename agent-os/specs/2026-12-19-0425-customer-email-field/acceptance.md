# Acceptance: customer email field on create job and close (B133)

Each line becomes one test with the same words. Sources: backlog B133, closed issue #310 (Edan's
answer 2026-12-18), ADR 0020 point 5, `reference/product-spec.md` F6 and 8.6, designs
`design/mobile/new-new-job-extras-sign-out-and-notices` N.1 and N.3, spec
`2026-12-15-1700-customer-email` (B124).

## Contract

- [ ] Given a getJobWork answer whose customer has email null, when it is checked, then it is accepted
- [ ] Given a getJobWork answer whose customer has no email key, when it is checked, then it is refused

## Work view (who sees the saved email, #310)

- [ ] Given a tech who created their own job and its customer has a saved email, when they open the work view, then customer.email is that email
- [ ] Given a tech working a job the owner created and its customer has a saved email, when they open the work view, then customer.email is null
- [ ] Given a tech who created their own job and its customer has no email, when they open the work view, then customer.email is null
- [ ] Given jobs.work_view after the migration, when it runs for a job of another tech or another business, then it still answers not_found

## New job (phone)

- [ ] Given a new draft, when it is made, then customerEmail is empty
- [ ] Given a draft saved before B133 without customerEmail, when it is loaded, then customerEmail is empty
- [ ] Given a draft with customerEmail " Dana@Example.com ", when the body is built, then customerEmail is "dana@example.com"
- [ ] Given a draft with customerEmail empty, when the body is built, then it has no customerEmail
- [ ] Given a draft with customerEmail "dana@", when the form is checked, then it shows problem emailInvalid at customerEmail and nothing is sent
- [ ] Given the New job screen text, when it is read, then the email label is "Customer email (optional)" and the hint is "For the receipt and the review request."

## Close the job (phone)

- [ ] Given the work view customer email "dana@example.com" (the tech's own job), when the close form starts, then the email field holds "dana@example.com"
- [ ] Given the work view customer email null (a job the owner made), when the close form starts, then the email field is empty
- [ ] Given a done close with email " Dana@Example.com ", when the body is built, then customerEmail is "dana@example.com"
- [ ] Given a done close with email empty, when the body is built, then it has no customerEmail
- [ ] Given a done close with email "dana@", when the body is built, then it is refused (null) and the problem is emailInvalid
- [ ] Given a done close with email "dana@", when the footer shows (any step, also before the parts question), then it is disabled
- [ ] Given a customer canceled close, when the body is built, then it has no customerEmail
- [ ] Given the Close the job screen text, when it is read, then the email label is "Customer email (optional)" and the hint is "For the receipt and review request."

## Permissions

- [ ] Given business A's job created by a tech and a user of business B, when B opens its work view, then they get not_found and no email
- [ ] Given a tech who created a job that is now assigned to another tech, when the other tech opens the work view, then customer.email is null

## Out of scope

- N.1 Business row (B80) and Length (B143); N.3 receipt info box; web (already built in B124)
