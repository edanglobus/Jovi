# Acceptance: Clean after deploy

Each line becomes one test with the same words. Lines marked (kept) already have a test that must stay
green, unchanged.

## Dropped functions (pgTAP)

- [x] Given the migrated database, when its functions are read, then `jobs.stored_job_number` is gone, and `identity.email_send_counts` and `identity.email_add_code` each exist once, with the purpose and with the person
- [x] (kept) Given rows of two purposes for one address and IP, when email_send_counts runs with a purpose, then by_address and last_to_address_at read only that purpose, and by_ip and today read both

## Dropped settings (pgTAP)

- [x] Given the migrated database, when the source of every function is read, then none names `documents.paid_mark` or `jobs.emails_estimates`
- [x] Given a transaction that sets neither setting, when a paid invoice is resent, then the queue item has paidMark with the day and the method
- [x] Given a transaction that sets neither setting, when an estimate is decided by hand, then the decision is saved and the job's tech gets the notice and its push
- [x] Given a transaction that sets neither setting and a business with no postal address, when an estimate is sent, then it answers no_business_address and the estimate stays a draft
- [x] Given the API version now on dev, which still sets both settings, when it resends a paid invoice and decides an estimate, then the queue item and the notices are the same as without them

## API

- [x] Given the API, when it sends an invoice or an estimate, or saves a decision, then no query it runs sets `documents.paid_mark` or `jobs.emails_estimates`
- [x] Given a paid invoice, when its email is written, then it says "$97.43 paid. Thank you." and "The PDF is attached."
- [x] Given an unpaid invoice, when its email is written, then it says "Total $97.43, due on receipt." and "The PDF is attached."
- [x] Given an item queued before B452 with paid true and no paidMark, when it runs, then one email goes out that says "$97.43 paid. Thank you." and the PDF is as it was sent

## One Refused class (kept tests, no answer changes)

- [x] (kept) A refused hand back, a job type with a taken name or over the cap, and a refused fix request answer the same codes as before and keep no idempotency key
- [ ] Checked in review: `class Refused` is written once in `apps/api/src`, in `platform/idempotency.ts`

## Permissions

- [x] Given anon, authenticated and service_role, when the grants of the three replaced functions and the two kept email code functions are read, then they may run none; `jovi_api` may run `jobs.send_estimate`, `identity.email_send_counts` and `identity.email_add_code`, not the two inner ones
- [x] (kept) Business A never reads or writes business B's rows (`business_isolation.sql`, its list without the three dropped functions)

## Out of scope

- Other functions kept for older versions that these rows don't name: the 3-argument `dispatch.send_offers`, the 5-argument `identity.create_invite`, the 3-argument `identity.resend_invite`. They need their own check and backlog row
- Errors that carry something else than a refusal code: `EmailRefused` (invites), `NotSettled`, `NotMember`, `NewKey`, `StorageRefused`, `PushKeysRefused`, and the web test fake's `Refused` (status and path, another app)
- `outcome` answers of the three repos, and moving them to `onceAsCaller`: a repeat would answer differently
- The `paid` field and the shape of the queue item: the version now on dev reads them
