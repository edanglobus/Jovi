# Acceptance: Customer details end for a tech at close (B433)

Each line becomes one test with the same words. "Closed" is done or customer canceled, from the
moment of the close. Rules: `shape.md`.

## The helper (pgTAP, `supabase/tests/contact_ends_at_close.sql`)

- [x] Given a tech's own job that is accepted, on the way or arrived, when `jobs.sees_customer` is asked,
      then yes; done, canceled, or done with no close time, then no
- [x] Given a job another tech holds, or one nobody holds, when a tech is asked for, then no
- [x] Given someone with `customer.view` in the job's business, then yes for every status; with
      `customer.view` only in another business, then no
- [x] Given jovi_api or authenticated, when they call the helper themselves, then it is refused
- [x] Given every function of the database, when their text is read, then none compares `closed_at` with
      24 hours to show a customer (only `jobs.save_customer_email` keeps that window)

## Job list and search (`job_search.sql`, `job_number.sql`, `customer_history.sql`)

- [x] Given a tech closed a job a minute ago, when they list their jobs, then the row shows with
      customer name and address null
- [x] Given that job, when they search its customer's name, phone digits, address or notes, then it is
      not found; by its number, then it is found with name and address null
- [x] Given that job, when the owner lists or searches it, then name and address show and it is found
- [x] Given a tech's open job, when they list or search it, then name and address show as today

## Close answer (`close_job.sql`, `job-close.routes.db.test.ts`)

- [x] Given a tech, when they close a job (done, and customer canceled), then the answer has the job with
      address "", notes null and custom fields empty, and the money as before
- [x] Given the same close sent again with the same key, then the answer hides the same
- [x] Given the owner closes or corrects a job, then the answer has address, notes and custom fields

## Settlement export (`settlement_export.sql`)

- [x] Given a tech's own settlement with a job closed a minute ago, when they export it, then its
      customer is empty and the amounts are there
- [x] Given the owner exports the same settlement, then the customer names are there

## Estimates and invoices (`estimates.routes.db.test.ts`, `invoices.routes.db.test.ts`, `invoice-files.db.test.ts`)

- [x] Given a tech's job just closed, when the tech reads its estimate, then the note is null and the
      lines and totals are there; for the owner the note is there
- [x] Given a tech's job just closed, when the tech reads its invoice, then `billTo` and `note` are null; for
      the owner they are there
- [x] Given a tech's job just closed, when the tech creates, edits, sends, revises, resends and marks paid
      its invoice, then each works and each answer has `billTo`, `note` and `sentTo` null
- [x] Given that sent invoice, when the owner reads it, then it has the customer's name and address and the
      note the tech wrote, and the email is queued to the customer
- [x] Given an invoice sent before the close, when the same send is repeated with its key after the close,
      then `billTo` and `note` are null
- [x] Given a tech's job just closed, when the tech asks for the PDF link, then it answers 404 and the
      Storage policy refuses the file; the owner still gets both
- [x] Given a tech closed a job done less than 24 h ago, when they save its customer's email, then it is
      saved and the answer has no customer

## Phone (`saved-reads.test.ts`, `close-outbox.test.ts`, `moved-job.test.ts`)

- [x] Given a saved job, when the API takes its close, then its schedule row and saved job leave the
      phone, and with no network neither shows
- [x] Given a close saved offline, when it waits, then the copy stays; when a later round sends it, then
      the job leaves the copy
- [x] Given a saved job, when its hand back is taken, then it leaves the copy
- [x] Given a saved job, when its read answers `not_found`, `permission_denied` or `no_business`, then it
      leaves the copy and the page shows gone; other saved jobs stay
- [x] Given a saved job, when its read answers `internal_error` or finds no network, then the copy stays
- [x] Given a saved schedule, when its read answers `permission_denied` or `no_business`, then the whole
      copy leaves the phone
- [x] Given a schedule or job read that started before the job left, when its answer comes after, then
      the job does not come back
- [x] Given two reads of one job, when the one that started first answers last, then the newer answer stays
- [x] Given a job that left and is given to the tech again, when a new read answers it, then it is saved
- [x] Given two saves at the same time, then both are in the copy
- [x] Given the phone can't write when the job leaves, then the job still does not show while the app
      runs, and the next good change removes it
- [x] Given a close was taken and the network is lost before the next read, when the job page shows,
      then no address, phone, name or notes show
- [x] Given a still-open job from before today, when its close or hand back is taken and the network is
      lost, then its row leaves My schedule, a read on its way does not bring it back, and other rows
      stay (`earlier-rows.test.ts`)
- [x] Given a copy older than 24 h, when read with no network, then it is removed (as today)

## Permissions

- [x] Given a tech, when they read another tech's estimate, invoice or PDF, then they get 404 (as today)
- [x] Given the owner of A, when they ask for a job, estimate or invoice of B, then they get 404 (as today)
- [x] Given a person who owns A and is a tech in B, when they list a job they closed for B, then its name
      and address are null; their closed jobs in A show both

## Out of scope

- The same-phone reminder (B434), techs on the web, taking names out of free text in lines
- New screens or words: every screen already shows a job without a customer
