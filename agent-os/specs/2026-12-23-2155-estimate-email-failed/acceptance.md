# Acceptance: an estimate email that failed, or went to an old address (B532)

Each line becomes one test with the same words. Source: backlog B532, B533 (what it left), B451. Rules: `shape.md`.

## The marks (pgTAP, `supabase/tests/estimate_email_failed.sql`)

- [x] Given a sent estimate, when its `EstimateSent` fails the 10th time, then one `messaging.estimate_email_failed` item is planned with ids only; 9 failures, a wait for tomorrow (`event_later`) or another event plan none
- [x] Given a sent estimate, when its newest email is settled as failed, twice, then `email_failed_at` keeps the first time, `updated_at` stays, and each `job.view_all` holder has one `estimate_email_failed` notice, the tech none
- [x] Given a decided, expired or replaced estimate, a closed job or an older email, when it is settled as failed, then nothing is marked and nobody is told
- [x] Given a failed email, when its event is rerun and settled as sent, then the mark is cleared; an email that worked at once writes nothing
- [x] Given a sent estimate, when the customer's email is corrected or removed, then `email_changed` is true; set back, or saved in other case, it is false
- [x] Given a mark, when the estimate is decided, expires or is replaced, or its job closes, then it answers null and false

## Resend (`estimates.routes.db.test.ts`, `estimate.page.db.test.ts`)

- [x] Given a failed email, when it is resent, then one email goes out, the mark is null, and status, `updatedAt` and `validUntil` stay; when that fails too, there is one more notice
- [x] Given a corrected email, when it is resent, then the new address gets the email, its link opens and approves, the old link stays closed and `emailChanged` is false
- [x] Given two presses with different keys, also at the same time, when both answer 200, then that address gets one email; the same key again sends nothing
- [x] Given an email that waits for tomorrow, when the email is corrected and it is resent, then only the new address gets one email
- [x] Given an email corrected after the send but before the listener ran, when it ran, then `emailChanged` is false and a resend sends nothing
- [x] Given a draft, replaced, approved, declined or expired estimate, one with another version approved, or a closed job, when it is resent, then 409 with its own code and no email
- [x] Given no customer email or no business address, then 422; given the 6th send or resend of a job in an hour, then 429 with `Retry-After` and the mark stays

## The listener (`estimate-email.test.ts`)

- [x] Given a provider that refuses, or a business with no address, when it runs, then it settles as failed and is not tried again; given one that is down, it throws and settles nothing
- [x] Given a retry, then key and body are the same; given the address changed between two tries, then the key is another; neither shows an address or its hash, nor does the log
- [x] Given an event with no `emailId`, or the API before this one (two arguments), when it runs, then the email goes out as before

## Words and screens

- [x] Given an `estimate_email_failed` notice, when it shows as a push, on the web and on the phone, then it says "Estimate email failed", it has its own owner switch, and a tap on the phone opens the owner's job; an app that does not know it shows a plain notice
- [x] Given each mark on the web's estimate page and drawer card, also on the version before a draft, when it shows, then it says which, and Resend sends once and the banner goes; text typed over the draft stays, also when it is refused
- [x] Given no saved email, a decided estimate or a closed job, when the page shows, then there is no Resend; given a refused resend, then the page says why and reads again

## Permissions

- [x] Given a tech who added the job, when the email failed or was corrected, then they read null and false and the owner the marks; a tech with the job given to them reads both and may resend; another tech or business B gets 404
- [x] Given a signed-in caller, when they run `estimate_email` or `settle_estimate_email`, then 42501; no role may run the doors, and no member can enqueue `messaging.estimate_email_failed`
- [x] Given an erased customer, when `jobs.estimates` and the audit log are read, then no hash of their email is left, also when the listener was saving one during the erase

## Out of scope

- Phone estimate screens (B485), "waits for tomorrow" (B525), bounces reported later, a resend while nothing is wrong
