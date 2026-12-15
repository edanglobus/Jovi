# Acceptance: optional customer email at create job and close (B124)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B124; ADR 0020 point 5 ("optional field at job create and at close, saved on the
customer"); `reference/product-spec.md` F6 ("only when the customer gave an email (optional field
at create and close)") and 8.6 (privacy, CCPA); ADR 0011 (email is personal); earlier specs
`2026-12-13-2115-customers-lookup` (B09 save rule), `2026-12-13-2230-create-job` (B10),
`2026-12-14-0400-close-job` (B16), `2026-12-15-0059-customer-erase` (B59),
`2026-12-15-0157-customer-history` (B25).

## Contract

- [ ] Given a createJob body with customerEmail " Dana@Example.COM ", when it is parsed, then customerEmail is "dana@example.com"
- [ ] Given a createJob body with customerEmail "dana@", when it is parsed, then it is refused at path customerEmail
- [ ] Given a createJob body with a customerEmail over 254 characters, when it is parsed, then it is refused
- [ ] Given a createJob body without customerEmail, when it is parsed, then it is accepted
- [ ] Given a createJob body with a non-ASCII customerEmail, when it is parsed, then it is refused (the database check takes ASCII only)
- [ ] Given a done closeJob body with customerEmail, when it is parsed, then it is accepted; a bad one is refused at path customerEmail
- [ ] Given a customer answer without email, when it is checked against customerSchema, then it is refused (email is required, may be null)

## Create job

- [ ] Given an owner, when they create a job with customerEmail, then the customer is saved with that email and the answer's customer shows it
- [ ] Given a customer with a saved email, when a new job is created for their phone without customerEmail, then the saved email stays
- [ ] Given a customer with a saved email, when a new job is created for their phone with another email, then the new email is saved
- [ ] Given a job created with customerEmail, when the same job id is sent again with another email, then the saved job answers and the email does not change
- [ ] Given a createJob with customerEmail "dana@", when it is sent, then it answers 400 validation_failed at path customerEmail and no job is saved

## Close

- [ ] Given a tech with their own arrived job, when they close it done with customerEmail, then the job's customer is saved with that email
- [ ] Given a tech with their own arrived job, when they close it done without customerEmail, then the customer's saved email stays
- [ ] Given a done close with customerEmail, when the same Idempotency-Key is sent again, then the same answer comes back and the email is written once
- [ ] Given a done close with customerEmail, when it is answered, then the close answer has no email in it
- [ ] Given a done close with a bad customerEmail, when it is sent, then it answers 400 validation_failed and the job stays open

## Customer history

- [ ] Given a customer with a saved email, when the owner opens the customer card (getCustomer), then the answer shows the email
- [ ] Given a customer with no email, when the owner opens the customer card or looks them up by phone, then email is null
- [ ] Given a customer with a saved email, when the owner looks them up by phone, then the answer shows the email

## Privacy

- [ ] Given a customer's email is saved or changed, when the audit log row is written, then the email column shows "changed", never the address
- [ ] Given a customer with an email, when the owner erases the customer, then the email is gone (null) with the phone, name and last address
- [ ] Given customers.customers, when the audit column check runs, then email is listed as personal
- [ ] Given the email check, when the migrations ran, then it is the named constraint customers_email_check, added not valid and validated later
- [ ] Given a new job with customerEmail, when save_customer_email answers not_found, then the job is still created and a warn without the email is logged

## Permissions

- [ ] Given a tech without customer.view, when they close their job done with customerEmail, then the email is saved and nothing in the answer shows the customer's email
- [ ] Given a tech, when they open the work view of their job, then the contact shows name and phone only, no email
- [ ] Given a tech, when they call jobs.save_customer_email for a job they did not close, then it is refused
- [ ] Given a tech without customer.view, when they save the email of the job they closed, then the answer is saved without the customer
- [ ] Given a tech who closed a job done more than 24 h ago, when they save its customer's email, then it is refused and the email stays
- [ ] Given a member without job.create who closed no job, when they call jobs.save_customer_email, then it is refused
- [ ] Given business A's job and a user of business B, when B calls jobs.save_customer_email for it, then it is refused and A's customer keeps its email
- [ ] Given business A's customer with an email, when a user of business B looks up or opens that customer, then they get 404 and no email
- [ ] Given the authenticated role, when it calls customers.set_email or jobs.save_customer_email directly, then it is refused (granted to jovi_api only, set_email to no one)

## Out of scope

- Sending email, consent, unsubscribe (B123, B125, receipt and review rows)
- Screens (B133) and the web customer card
- Whether the tech sees the saved email on the close screen: question for Edan (needs-edan)
- Search by email, email on the list row, editing or clearing the email from the card
- Email on a customer canceled close
