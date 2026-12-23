# Shape: estimate email and approve page (B333, with B517)

Sending an estimate emails the customer a link. The page `/e/{token}` shows the estimate in the
business's name with Approve and Decline. The owner and the assigned tech are told the answer.
B517 (a cap per address on estimate emails) was due "when B333 starts to email", so it is here and this PR closes both.

Builds on B332 (`2026-12-22-1400-estimates`: frozen versions, `jobs.decide_estimate`, `EstimateSent`), B385 (by
hand), B126 (receipt page), B410 and B455 (invoice email and its limits), B467 (daily cap), B511 (new notice kinds).
Design: `design/v4/v0-release/email-estimate.png`, `customer-approve-estimate.png`.

## Flow

```
sendEstimate -> jobs.send_estimate, limits counted, same transaction -> EstimateSent (outbox)
  -> messaging listener -> messaging.estimate_email -> daily cap -> email with /e/{token}
GET  /e/{token} -> messaging.estimate_page -> HTML. Changes nothing
POST /e/{token} -> read the page; open? -> jobs.decide_estimate (exists) -> HTML (refused: read again)
  -> jobs.save_estimate_decision writes the notices in the decision's own transaction
```

## Contract (`packages/shared/src/contract`, written with this spec)

| Page             | Method, path      | Input                                                                            |
| ---------------- | ----------------- | -------------------------------------------------------------------------------- |
| `showEstimate`   | GET `/e/{token}`  | token                                                                            |
| `answerEstimate` | POST `/e/{token}` | token; form `decision=approved` or `declined`, 1 KB (`estimateAnswerFormSchema`) |

All page contracts now sit in `contract/messaging-pages.ts`, so the web does not load them (first load: 348,189 of 350,000
bytes). Both are in `messagingPages` (drift test).

| Status | Page                                                                                                                       |
| ------ | -------------------------------------------------------------------------------------------------------------------------- |
| 200    | open (both buttons), or decided (no buttons)                                                                               |
| 400    | POST with no or another `decision`: nothing changes                                                                        |
| 404    | "This link does not work": not our token, another kind of token, draft, deleted estimate or job, business or customer gone |
| 409    | POST the other answer after a decision: shows the one that stands                                                          |
| 410    | expired, replaced, job done or canceled while open, or decided over 30 days ago: business name and phone only              |
| 413    | body too large                                                                                                             |
| 503    | database down or the connection lost. GET: nothing changed. POST: open the link again to see if the answer was saved       |

`sendEstimate` gains 422 `no_business_address` (the listener would skip it silently; invoices refuse the same way)
and 429 `rate_limited` with `Retry-After`. No other JSON route changes.

Notifications: kinds `estimate_approved` and `estimate_declined`, audience `everyone`, and `everyone` joins the
settings `audience` enum. Safe for older apps: the client reads of B511 show an unknown kind as a plain notice and
leave out its switch before looking at its audience. `test-writer` adds these, as every word list must follow.

## Deploy, and an API rolled back (B527)

The API version before this one can run on the new database: during a deploy, or after one that failed. Its reader refuses the
two new kinds (500 on the whole list) and `no_business_address` (500 on a send). So the API sets `jobs.emails_estimates = on`
in the transaction of a send and a decision, as `documents.paid_mark` (B452); without it `jobs.save_estimate_decision` writes no
notices and `jobs.send_estimate` does not look at the address. This does not cover notices already written: once the new API
wrote one, the version before still answers 500 on that person's list, at the switch and after a rollback by hand. For the next new kind the API's own reader is no longer strict:
the list and the settings leave out a kind it does not know, reading one answers 404, and its push is dropped with a log line.

## Link token

As the receipt token: sealed `{k: "estimate", b, e: estimateId}`, own key label from `EMAIL_LINK_SECRET`, stable iv, no
table, no time in it. It names one version, whose lines and total never change, so nobody can approve a
price they did not see. A new version has a new link; the old one answers 410 once the new one is sent.

## Page (as drawn)

- Header: logo or initials, name, phone, "City, ST" from the business address
- "Estimate E-1007 for Sarah Miller" (as drawn, the full name), total, job type and "valid until Jan 21" (business time zone)
- Lines, "2 × $45.00", line total; Tax with its rate (left out at 0); Total; the note in quotes, line breaks kept
- Approve estimate, Decline, "By approving you agree to this price. {name} will contact you to book a time. Sent with Jovi."
- Decided: "Estimate approved" or "Estimate declined" with the day, the same lines, no buttons. Neutral words, as it
  may have been marked by hand. Declined adds "Changed your mind? Call {phone}"
- No script. Headers as the receipt page (`no-store`, `no-referrer`, `noindex`, `default-src 'none'`, no frames) plus
  `form-action 'self'`. The API never logs the token (Cloud Run's own request log: a next row)
- Shell, header, initials, phone and headers move from `receipt.page.ts` to one `customer-page.ts` that both use. The
  receipt's look does not change. Works at 320 px, buttons at least 44 px, visible focus
- `/e/*` gets the per address cap of the public pages (`app.ts`) and joins `API_PREFIXES` and `API_PATHS` in `web-host.ts`

## Email (`application/estimate-email.ts`)

- Sender name: the business. Subject "Your estimate from {name}: $469.81". "Hi Sarah," ("Hi," with no name), job type and
  street, number, total, "Valid until Jan 21, 2027", View and approve, "Questions? Call {phone}." (left out with no phone).
  Text part says the same. No initials badge when there is no logo, as every customer email. `composeCustomerEmail` adds logo, postal footer and unsubscribe link
- Read when it is sent: skipped (logged, nothing retried) when the estimate is not open any more, the email is gone or the
  customer is erased. Key `estimate-<estimateId>`: one email per version
- A provider that is down: the outbox tries again. Refused for good: log and Sentry, as the receipt
- Unsubscribed addresses still get it (`ALWAYS_SENT`): that page only promises to stop review requests, and an
  estimate answers a job the customer asked for, as an invoice does

## Limits (B517)

`documents/application/email-limits.ts` moves to `platform/document-email-limits.ts` and takes `"invoice" | "estimate"`.
Same numbers, own counters: 5 an hour per job, **10 per address and business**, 30 per person. Counted in the send's transaction
(`estimates.repo.ts`), so a refusal, a repeat of the key or a full limit counts nothing and the draft stays a draft.

A job a tech added (B435): the email goes to the saved address and name, also when the tech typed others, as
invoices do, and nothing tells the tech. No saved address any more: `no_customer_email`.

`jobs.estimate_inbox(business, estimate_id)` answers the hash of the address, never the address, with the rights
of the send; null after a send throws, so no email goes uncounted. Like `documents.invoice_inbox`.

Daily cap: kind `estimate` counts at the height of invoices (40 in all, 30 per business), as the B467 spec says. Over it, it
waits for the next UTC day.

## Notices

- To each person with `job.view_all` and to the job's tech if still an active member. Once each, never to the person who marked it
  by hand (B385), through `messaging.record` (own switch per kind) and quiet hours. By hand tells the others too
- Written by `messaging.notify_estimate_decided`, called in `jobs.save_estimate_decision`, as `notify_job_closed` and
  `notify_job_taken` are: once by itself, with no marker. A listener could run twice, and one job can have
  a declined and later an approved version. `EstimateDecided` stays for others; `architecture.md` changes
- Words: "Estimate approved", "Estimate declined" (push, phone, web). Channel `jobs`. The row shows job and business, no amount
- Tap on the phone: the owner's job screen with `job.view_all`, else the tech's

## Database (one migration, version after `20261223239000`)

- New, `security definer`, `jovi_api` only, no caller (42501 with one): `messaging.estimate_email`, `messaging.estimate_page`
- New, as the caller, `jovi_api` only: `jobs.estimate_inbox`
- New, granted to no one: `jobs.estimate_for_customer` (live status, lines, totals, job type, address, customer id),
  `messaging.notify_estimate_decided`
- Replaced, from their newest bodies: `jobs.send_estimate` (`no_business_address`, before anything is written),
  `jobs.save_estimate_decision`, `messaging.is_category`. No table changes

## Web

Only words and two refusals, no new layout. "Mark as sent" becomes "Send by email" (design), its check says the
customer gets an email with a link to approve or decline and that it can't be changed after. No email: "Add one to
send the estimate". `no_business_address` and `rate_limited` get their own line in the open check.

## Autopilot defaults (Edan can change)

- A decided estimate stays readable for 30 days, then 410
- One press decides, as drawn. A wrong Decline is fixed by a call: the owner makes a new version
- Estimates sent before this ships are not emailed later: the owner was told to give the price themselves
- Unsubscribed addresses still get estimates; the cap numbers are those of invoices

## For Edan (does not stop the build)

- The design says "Reply to this email". No customer email has a reply address today, so ours says only "call". Which address
  should replies go to? (ADR 0020: the business email, which we don't save)
- `estimates@mail.jovi.app` in the design: we send from `EMAIL_FROM`, as every email

## Known risk

- The link is the only proof of who answers. When the first address was mistyped, whoever got that email can still open the
  link and answer until a new version is sent (or it expires or its job closes). Fixed by B533: correcting the email closes it, see
  `2026-12-23-2046-estimate-link-email`

## Out of scope: next rows

- **Estimate email failed**: mark it, tell the owner, Resend, as B451 did for invoices. Until then a new version sends again
- **Mistyped address**: a way to close a sent link when the customer's email is corrected (Known risk). Done in B533
- **Request log**: Cloud Run's own request log keeps full paths, so also `/e/`, `/r/` and unsubscribe tokens; leave them out
- **Clean up**: drop `jobs.emails_estimates` when no older API version runs (with B529)
- The phone estimate screens (B485), with their help question; a reply address; reminders before it expires; a signature (V1)

## Overlap

`apps/web/src/i18n` is also claimed by #815 (B518, words by section): whoever merges second moves the few `estimates.*` words.
