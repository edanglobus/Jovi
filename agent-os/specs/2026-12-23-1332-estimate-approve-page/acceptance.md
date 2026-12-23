# Acceptance: estimate email and approve page (B333, B517)

Each line becomes one test with the same words. Sources: roadmap V0 "light F16 (estimates approved by email link)", backlog B333 and
B517, `reference/v0-acceptance.md` F17 and Security, ADR 0020, design `v4/v0-release`. Numbers and rules: `shape.md`.
"Open": sent, not expired, not replaced, its job not done or canceled.

## Sending

- [x] Given a draft with lines and a customer email, when it is sent, then one email goes to the customer in the business's name with the subject "Your estimate from {name}: $469.81", the number, the total, valid until with the year, a link to `/e/{token}`, the postal footer and an unsubscribe link
- [x] Given a customer with no name, when the email is made, then it starts "Hi,"; a business with no phone has no "Questions?" line
- [x] Given a name, job type or address with HTML in it, when the email and the page are made, then it is escaped
- [x] Given `EstimateSent` arrives twice, when both run, then both sends have the same key and the same body
- [x] Given the provider is down, when the email is sent, then the listener throws and the outbox tries again; refused for good is logged and reported once with ids only
- [x] Given an estimate that was decided, replaced or expired, whose job closed, or whose customer was erased or has no email now, when its event runs, then nothing is sent and the event is done
- [x] Given an unsubscribed address, when an estimate is sent, then it still gets the estimate
- [x] Given a business with no postal address, when an estimate is sent, then it answers 422 no_business_address, stays a draft and the version before it stays sent
- [x] Given an estimate approved by hand from a draft, when it is saved, then no email goes out

## Limits (B517)

- [x] Given 10 estimate emails to one address in an hour from three jobs, when an estimate of a fourth job is sent, then it answers 429 rate_limited with Retry-After, stays a draft, and no `EstimateSent` is written
- [x] Given 5 estimate emails for one job in an hour, or 30 by one person, when another is sent, then it answers 429
- [x] Given two customers of one business with the same address, when their estimates are sent, then they share one count; the same address in another business has its own
- [x] Given an address full of invoice emails, when an estimate is sent to it, then it goes out, and the other way round
- [x] Given a send that filled the limit, when it comes again with the same Idempotency-Key, then it answers 200 and counts nothing; a refused send counts nothing
- [x] Given counted and refused sends, when the counters and the log are read, then neither holds the address or its plain hash
- [x] Given a job a tech added with another email than the saved one, when they send its estimate, then the saved address is emailed and counted, and the answer tells them neither
- [x] Given a job a tech added with an email, when the owner cleared the saved one before the send, then it answers no_customer_email, stays a draft and the typed address gets nothing
- [x] Given `jobs.estimate_inbox` answers null after a send, when the send runs, then it fails and the draft stays a draft
- [x] Given 30 counted emails today over all businesses, when an estimate is sent, then its email goes out; at 40 it waits until one minute past UTC midnight and then goes out once, if still open

## The page (GET)

- [x] Given an open estimate, when its link is opened, then it answers 200 with the business's name, phone and city, "Estimate E-1007 for Sarah Miller", the total, job type, valid until in the business's time zone, each line with quantity, price and total, the tax with its rate, the note, and Approve and Decline
- [x] Given tax 0 or no note, when the page shows, then that row is not there
- [x] Given a business with a logo, when the page shows, then the logo takes the initials' place and only its origins are in `img-src`
- [x] Given an open estimate, when its link is opened many times, then the estimate, the job, the outbox and the notifications do not change
- [x] Given an approved or declined estimate, by link or by hand, when its link is opened, then it shows the answer with its day, the lines and total, and no buttons
- [x] Given an estimate that expired, was replaced, whose job was done or canceled while it was open, or that was decided over 30 days ago, when its link is opened, then it answers 410 with the business's name and phone, and no price, line, note or customer name
- [x] Given an approved estimate whose job is done, when its link is opened within 30 days of the decision, then it still shows
- [x] Given a changed token, a receipt or unsubscribe token, or one of a draft, a deleted estimate or job, a removed business or an erased customer, when it is opened, then it answers the same 404 page
- [x] Given a token that is not well formed, when it is opened, then it answers 404 with no database call
- [x] Given the database is down, when the page is opened or answered, then it answers a 503 page: opened, that nothing changed; answered, to open the link again to see if the answer was saved
- [x] Given the connection is lost while an answer is saved, when Approve is pressed, then it answers the same 503 page, and the log has the error and not the token
- [x] Given the connection is lost or the database is too slow, when Approve is pressed, then the error is logged once and reported once with the request and the route pattern, never the token
- [x] Given any answer of the page, when its headers are read, then it has no-store, no-referrer, noindex, no script, no framing and `form-action 'self'`, and no log line holds the token, a name or an address
- [x] Given the owner web is hosted, when `/e/` or an unknown path under it is asked for, then the API answers, never the web page
- [x] Given one address over the public page cap, when it opens `/e/{token}`, then it answers 429
- [x] Given the receipt page, when it shows after the shared parts moved, then its tests pass unchanged

## The answer (POST)

- [x] Given an open estimate, when Approve is pressed, then it answers 200 "Estimate approved", the estimate is approved by `email_link` and the job's quoted price is its total
- [x] Given an open estimate, when Decline is pressed, then it answers 200 "Estimate declined" and the job's quoted price does not change
- [x] Given Approve pressed twice at once, when both run, then both answer 200, with one decision, one event and one set of notices
- [x] Given a declined estimate, when Approve is posted, then it answers 409 with "Estimate declined" and nothing changes; and the other way round
- [x] Given a page left open, when a new version is sent, the estimate expires, the owner decides it by hand or the job is canceled before the press, then the page shows how it stands now and nothing changes
- [x] Given a version 1 link after version 2 was sent, when version 1 is approved, then it answers 410 and version 2 stays sent
- [x] Given no `decision`, another value, two values or a JSON body, when it is posted, then it answers 400 and nothing changes; over 1 KB answers 413
- [x] Given an erased customer, when their link is posted, then it answers 404 and nothing changes

## Notices

- [x] Given a job with a tech, when the customer approves, then each person with `job.view_all` and the tech get one `estimate_approved` notice with the job, and a push outside their quiet hours; a decline gives `estimate_declined`
- [x] Given a job with no tech, or whose tech was removed, when the customer answers, then only the `job.view_all` holders are told
- [x] Given an owner who is also the job's tech, when the customer answers, then they get one notice
- [x] Given the owner marks it by hand, when it is saved, then the tech and other `job.view_all` holders are told, and that owner is not
- [x] Given a declined version 1 and an approved version 2, when both are answered, then there is one notice for each
- [x] Given a person who turned `estimate_approved` off, when the customer approves, then they get no row and no push, and a decline still comes
- [x] Given the settings of an owner and of a tech, when they are read, then both kinds are there with audience `everyone`, and each shows once on the phone
- [x] Given a client that does not know the audience of a kind it does not know, when it reads the settings, then the rest come back (guard, B511)
- [x] Given each kind on phone, web and push, when its row shows, then it reads "Estimate approved" or "Estimate declined" with the job and business, and no amount
- [x] Given a tap on it on the phone, when the person has `job.view_all` in that business, then the owner's job screen opens, else the tech's job screen

## Deploy, and an API rolled back (B527)

- [x] Given the API version from before this change, when it marks an estimate by hand, then the decision is saved and nobody gets a notice it can't read; the new API in the same database gets them written
- [x] Given that version and a business with no postal address, when it sends, then the estimate is marked sent as before
- [x] Given a notice of a kind this API does not know, when the list is read, then it is left out, the rest come, and the next page follows
- [x] Given such a kind, when the settings are read, then the rest come; when that notice is marked read, then it answers 404
- [x] Given a `NotificationSaved` of such a kind, when it runs, then nothing is pushed, a log line names the kind, and it is not tried again

## Web

- [x] Given a saved draft, when Send by email is pressed, then a check shows the total and says the customer gets an email with a link to approve or decline and that it can't be changed after; nothing is sent before Confirm
- [x] Given 422 no_business_address or 429 rate_limited, when the send answers, then the check stays open with that reason (429: "Too many tries. Try again later.") and the draft stays
- [x] Given a customer with no email, when the draft shows, then Send by email is off, the line says to add one, and by hand still works

## Permissions

- [x] Given an estimate of business B, when `messaging.estimate_page`, `messaging.estimate_email` or `jobs.decide_estimate` is asked with business A, then it answers not_found
- [x] Given a signed-in caller, when they run `messaging.estimate_email` or `messaging.estimate_page`, then it is refused with 42501; anon, authenticated and service_role may run none of the new functions
- [x] Given a tech of another job or an owner of another business, when they ask for `jobs.estimate_inbox`, then they get null; the job's own tech gets the hash, never the address; a member without job.close gets 42501
- [x] Given a tech sends their own job's estimate, when it answers, also with 429, then no customer email, phone or name is in it

## By eye (no test)

- [x] Real browser at 320 and 390 px and wide: page against the design, long names and lines wrap, focus shows, a 200 character line never widens the page

## Tests that change

- B334: the lines that say "Mark as sent", "no email goes out" and "never says an email was sent or that the customer can approve
  online" get the new words; what they check stays
- B332: "Given a send ... nothing is emailed by B332": the event is still written once
- `estimates.routes` tests give their business a postal address, as sending needs one

## Out of scope

- A mark, notice and Resend for an estimate email that failed (next row, as B451)
- Emails for estimates sent before this ships; a reply address; reminders; signature; phone estimate screens
