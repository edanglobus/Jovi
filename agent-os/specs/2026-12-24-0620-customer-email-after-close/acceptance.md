# Acceptance: A tech fills an empty customer email, never changes one (B496)

Each line becomes one test with the same words. "Tech" is a member without `job.create`. Rules: `shape.md`.

## Saving the email (pgTAP, `supabase/tests/customer_email.sql`)

- [ ] Given a customer with no email, when the tech who closed their job saves one, then it is saved and the
      answer is `saved` without the customer
- [ ] Given a customer with a saved email, when the tech who closed their job saves another, then the saved
      one stays and the answer is the same `saved`
- [ ] Given a customer whose email a tech filled, when the same tech saves another within 24 h, then the
      first one stays
- [ ] Given a saved email, when a tech's other one is not used, then the audit log gets no new customer row
- [ ] Given a tech filled an empty email, then its audit row names that tech and shows the email as "changed"
- [ ] Given a customer with a saved email, when the owner saves another for their job, open or closed by the
      owner, then the new one is saved and the answer has the customer
- [ ] Given an erased customer, when the tech who closed their job saves an email, then the answer is
      `not_found` and nothing is saved
- [ ] Given a job tech A added with an email and tech B closed, when B saves another email, then the customer's
      email and what A typed both stay

## Through the API (`job-close.routes.db.test.ts`)

- [ ] Given a customer with no email, when the tech closes the job done with `customerEmail`, then it is saved
      and the receipt goes to it
- [ ] Given a customer with a saved email, when the tech closes the job done with another `customerEmail`, then
      the close answers 200 as without it, the saved email stays and the receipt goes to the saved one
- [ ] Given that closed job, when the tech sends its invoice, then the owner reads `sentTo` as the saved email
- [ ] Given a customer with a saved email, when the owner closes the job done with another `customerEmail`, then
      the new one is saved

## Permissions

- [ ] Given a person who owns A and is a tech in B, when they close a job for B with another `customerEmail`, then
      B's saved email stays; on their own job in A it is replaced
- [ ] Given a tech, when they save the email of a job another tech closed, or one closed more than 24 h ago,
      then it is refused (as today)
- [ ] Given business B's owner, when they save the email of a job of A, then it is refused (as today)
- [ ] Given `authenticated`, when it calls `jobs.save_customer_email`, then it is refused (as today)

## Out of scope

- Who typed the email on the owner's screen, telling the tech it was not used, a tech's own address where the
  customer has none (`shape.md`, "What stays open")
