# Glossary

Use these words in code, UI and docs. One name per idea. If you need a new term, add it here
first. Source of truth for behavior: `reference/product-spec.md`.

| Term              | Meaning                                                                                                                                     | Code name                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Product name      | "Servlex" to customers since 2026-12-22, may still change. "Jovi" stays the code name (packages, ids, links). Change it: `design/brand`     | `PRODUCT_NAME`                                 |
| Business          | A service company using Jovi (first: locksmiths). Every row belongs to one                                                                  | `business`, `businessId`                       |
| User              | One person with a phone and name. Not tied to a business                                                                                    | `user`, `userId`                               |
| Phone             | A phone number, always stored and compared as E.164 ("+15551234567"). Normalize with `toE164`                                               | `phone`, type `PhoneE164`                      |
| Membership        | A user's role in one business, with split percent and active flag. A tech can have several                                                  | `membership`                                   |
| Leave business    | A person ends their own membership in one business. Not "turn off", which the owner does                                                    | `leaveBusiness`                                |
| Erase (member)    | The owner erases a person's GPS points and personal fields in one business on their request. Money and ledger lines stay                    | `eraseMember`, `team.erase`                    |
| Removed person    | A tech with no name any more (erased or deleted). Money rows keep the tech id; apps show "Removed person"                                   | `techName: null`                               |
| Username          | Optional login name a person picks, saved lowercase, never reused. Lives on the person, not a business                                      | `username`                                     |
| Owner             | Runs the business. Full access                                                                                                              | role `owner`                                   |
| Partner           | Second owner-like role (V1), no tech or settings management. Not a linked business                                                          | role `partner`                                 |
| Dispatcher        | Office role (V2): creates and assigns jobs, no money                                                                                        | role `dispatcher`                              |
| Technician (tech) | Does the jobs. Usually a subcontractor                                                                                                      | role `technician` (never "worker", "employee") |
| Outside tech      | A person or business with no login who gets jobs by link. "Works by link" in the apps                                                       | `outside_tech`                                 |
| Jobs to settle    | Done jobs with open money: with the tech since the last settle-up, or an unpaid invoice                                                     | `jobsToSettle`                                 |
| Passed job        | A job its tech put in their own business: the sender keeps its job, the receiver works on the copy                                          | `passedJob`, table `dispatch.passes`           |
| Copy              | The receiver's own job made from a passed job. Only the sender changes its details; its customer is in no list                              | `isCopy`, `is_copy`                            |
| Linked business   | The business an outside tech put a passed job in. `partner_business_id` means this, never the Partner role                                  | `partner_business_id`                          |
| Passed share      | The percent of the rest a business gets for a job passed to it. The sender keeps 100% less it. UI word: "share"                             | `passedShare`                                  |
| Pay to set        | A done job sent with agree later whose share is not set yet: no ledger line, in no total                                                    | `payLater`                                     |
| Open link         | A job link for anyone, with no phone number: people ask, the owner picks                                                                    | `openLink`, `linkAsk`                          |
| Customer          | Person who needs the service. Gets email (SMS in V1), has no account                                                                        | `customer`                                     |
| Job               | One service call at an address                                                                                                              | `job` (never "task", "order", "ticket")        |
| Job number        | Running number per business from 1001, shown as #1042. For people; the id stays a UUID                                                      | `number`, `JOB_NUMBER_START`                   |
| Job type          | Kind of job (lockout, rekey...). Defines custom fields, duration, price range                                                               | `jobType`                                      |
| Job length        | Minutes a job takes. Starts from its job type, saved on the job; calendar, overlap and free techs read it (B143). UI word: "Length"         | `durationMinutes`, `duration_minutes`          |
| Queue item        | Slow work the API runs later in the background (an export, a cleanup). Ids only. Never call it a "job"                                      | `QueueItem`, `platform.queue`, `kind`          |
| Trade pack        | Data bundle for one trade: job types, fields, parts catalog, terms, templates                                                               | `tradePack`                                    |
| Custom field      | A per-trade field defined as data, value stored in `custom_fields`                                                                          | `fieldDefinition`, `customFields`              |
| Offer             | A job sent to a tech who can accept or decline                                                                                              | `jobOffer`                                     |
| Area              | The job's general place on an offer: city, else ZIP. All a tech sees of where before accepting                                              | `area`, table `jobs.job_places`                |
| Dispatch          | Choosing techs and sending offers. Direct assign skips the accept step                                                                      | `dispatch`                                     |
| Hand back         | The tech who holds a job gives it back before arriving, with a reason; it needs a tech again                                                | `handBackJob`                                  |
| Take back         | The owner takes a job from the tech who holds it, before arriving: it needs a tech, or goes straight to another person                      | `takeBackJob`                                  |
| Pull back         | Undo a send: the open offers, or the job a tech just took, come back and the job needs a tech again. No cancel, no reason                   | `pullBackJob`                                  |
| Status            | `new`, `offered`, `accepted`, `on_the_way`, `arrived`, `done`, `canceled`                                                                   | `JobStatus`                                    |
| Status word       | What both apps call a status: Needs a tech (new, offered), Accepted, On the way, Arrived, Done, Canceled. Late and unpaid are notes         | `statusWord`                                   |
| Mascot            | The product's character, today Bax, a blue toolbox. At moments, never in tables or to the business's customers                              | `Mascot`, `MASCOT_NAME`                        |
| Stuck job         | Not accepted in X minutes, or on the way for more than 60 minutes                                                                           | `isStuck`                                      |
| Needs you         | A job the owner must act on now. First reason that fits: late, no tech, not closed                                                          | `needsYou`, `jobs.needs_you`                   |
| Late              | Accepted and 15 minutes past its start, or on the way for 60 minutes. UI: "40 min late", but "On the way for 1 h" before the start          | `lateSince`, `lateNote`                        |
| Not closed        | On the way or arrived, from an earlier day. An accepted job is never this: it turns late                                                    | `not_closed`                                   |
| Close             | Finish a job with amount, parts, payment method, photo (or canceled with reason)                                                            | `closeJob`                                     |
| Part line         | One part used on a job: name or catalog item, quantity, cost, who paid                                                                      | `jobPart`                                      |
| Parts cost        | Paid back to whoever paid for the parts, before the split                                                                                   | `partsCents`                                   |
| Split             | The rest between business and tech. Job percent beats tech percent beats business default; leftover cent: business. None if an owner did it | `split`, `SplitRule`                           |
| Earnings          | What a tech earned: their share less the parts they paid (paid back, not pay). Of done jobs, can be below 0. UI word: "You earned"          | `earningsCents`                                |
| Tax on top        | A percent added to a job's price at the close. The price never has it. The owner sets who keeps it: the business (default), or split        | `taxOf`, `taxBasisPoints`, `techSharesTax`     |
| Ledger entry      | One signed money line for a tech. Never edited or deleted; fixes are new entries                                                            | `ledgerEntry`                                  |
| Balance           | Sum of a tech's ledger entries since the last settlement. Never stored                                                                      | `balanceCents`                                 |
| Settlement        | Closing a period with a tech: records payment, resets balance; never changes after (a fix is a new correction in the open week)             | `settlement`                                   |
| Settle-up         | UI word for a closed settlement on the phone (Settle-ups list, One settle-up). Same thing as Settlement                                     | `settleUp`, `listSettleUps`                    |
| Fix request       | A tech's ask to fix a done job's amount (reason, note). Changes no money; answered when the owner corrects that job                         | `fixRequest`                                   |
| Attachment        | A stored file (photo, receipt, signature) with path, size, MIME, hash                                                                       | `attachment`                                   |
| Estimate          | Priced line items sent to the customer before the work; approved by email link or by hand. Say "estimate", never "quote" (V0 light F16)     | `estimate`, `estimateId`                       |
| Invoice           | The receipt with line items and an invoice number per business; frozen once sent, paid marked by hand in V0                                 | `invoice`, `invoiceId`                         |
| Unpaid            | A job with a sent invoice not marked paid, whatever its status. It owes the total. Needs you once done (B564), Today after a week (B590)    | `unpaidInvoice`, `unpaidCents`                 |
| Undo paid         | The owner takes back a paid mark made by mistake: the invoice is unpaid (`sent`) again. Moves no money, not a refund (B421)                 | `undoInvoicePaid`, `paid_undone_at`            |
| Canceled invoice  | A sent, unpaid invoice the owner canceled: owed no more, kept with its number and PDF. A draft is deleted instead (B591)                    | `cancelInvoice`, `canceledAt`                  |
| Went out paid     | The invoice was sent marked paid, that was undone and it is unpaid now: its PDF still says paid, so make a new version, not a resend (B494) | `wentOutPaid`, `sent_as_paid`                  |
| Delete my account | A person deletes their own login and personal data. Not "erase", which the owner does to a member                                           | `deleteMyAccount`                              |
| Lead source       | Where the customer came from: Google, Yelp, repeat, referral, other                                                                         | `leadSource`                                   |
| Paid feature      | A feature that costs us money each time. The plan, or a change for one business, says if it is on (B677)                                    | `PaidFeature`, `billing.features`              |
| Cents             | All money is a whole number of cents                                                                                                        | `Cents`, fields end in `Cents`                 |
| Mint a session    | The API makes a real Supabase session for a person after its own check (ADR 0015); the app never does                                       |
