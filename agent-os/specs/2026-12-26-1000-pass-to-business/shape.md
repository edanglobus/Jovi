# Shape: pass a job to another business

## Changed by Edan on 2027-01-02

These win over the text below. Approved screens: `design/v4/servlex-look/pass-to-business`; the rest wait for approval, in Figma 617:18; the API parts that exist (B661) stay.

- **The two businesses connect first**: one invites, the other accepts, and only then can jobs pass. This replaces step 1 and 2 of Flow as the
  way in. Either side can end it: no new jobs, the jobs under way finish (row B1038)
- **The split can change on each job**. The invite sets the usual one (default). The 100% limit stays as it is
- **The service fee is split like the rest**
- **Sent right from New job**, to several at once, and the first yes wins: `2027-01-02-0945-new-job-and-who-goes`

Asked by Edan on 2026-12-26 ("Let's do that on the pilot"), answering: a business gets the job, does it or sends one of its
techs, and both see the same balance. Status: **approved by Edan on 2026-12-26**: "first option, but we need to
see that it most can be 100%". So the tech's percent counts on the whole job after parts, and the shares can never pass 100% (see The 100% limit). The numbers and rules marked "default" are Claude's.

Replaces step 2 of `2026-12-25-2200-job-by-link` (B661). Builds on its links, outside techs and page (B652 to B659), on tax on
top (B718) and on Jobs to settle (B669). ADR 0026. Pictures: `design/v4/pass-to-business`.

**Sender**: the business that got the customer. **Receiver**: the business that takes the job.

Rules Edan gave earlier: the sender sets the share, stays responsible to the customer, and messages and the receipt go in its name.
Parts go back first to whoever paid. The receiver pays nothing for Servlex (proposed, prices not decided).

## Flow

1. The first time is a normal job link. The receiver's owner types the digits and accepts, so nobody else takes it meanwhile
2. The page has one new row, **Send one of your techs**. It opens the web app: log in or make an account, pick the business, and the job is in it
3. From then on the two businesses are **linked**: the sender picks North Key & Lock and it shows in their app. No link, no digits
4. The receiver gives the job to a tech (assign, offer, or a link to one person), or does it. Doing it on the page still works without any account
5. Their tech closes it. Both businesses get their own numbers from the one close, and the sender settles up

## Two jobs, one truth

The receiver gets **its own job**, a copy tied to the sender's (`dispatch.passes`). So its techs, offers, calendar, close and
money work as for any job, with its own number. The sender's job stays as it is with a job by link: accepted by that outside person.

| Fact                                                              | Who decides                       | The other side                                                         |
| ----------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------- |
| Type, time, address, notes, customer, price told, tax rate, share | Sender                            | Copied at once, receiver and its tech get the usual notice. Read only  |
| Which tech, and what they get                                     | Receiver                          | Sender sees the first name and the status, never the pay               |
| On the way, arrived                                               | Receiver's tech                   | Sender's job moves too; the customer's email goes in the sender's name |
| Amount, method, who has the money, parts                          | Who closes, in the receiver's app | Same amounts on the sender's job, in the same transaction              |
| A corrected amount or tax                                         | Sender                            | Receiver's job and its tech's line are corrected with it               |
| Settled up                                                        | Sender                            | Receiver sees it and gets a notice                                     |

- The receiver changes techs, or its tech gives the job back to it: the sender's job stays Accepted by the receiver. If the tech was on
  the way, it goes back to Accepted. The customer gets no second "on the way" email for the same job
- **Give it back**: until arrived, as today. **Take back**: until closed, as today. **Cancel** by either side, with the reason: both are
  canceled. In all three the receiver's copy ends, its tech is told not to go, and the customer's details leave both
- Nobody picked by the job's start: `job_stuck` to the receiver, and to the sender
- The sender can't close the job while the receiver has it, because the two splits need who holds the money. It can take it back
- The receiver can't pass it on to a third business, nor make an open link. One link to one person is fine (default)

## The customer stays the sender's

- After Accept the receiver's owner and the tech on the job see what a tech sees. Other techs see the usual offer
- The customer never shows in the receiver's Customers, search, returning customers, exports or reminders, also when they already have a customer
  with the same phone. The two are never matched and nobody is told
- At close, take back, give back and cancel, name, phone, email, street, notes and fields are erased from the copy. It keeps job type,
  city and ZIP, time, amounts and who did it. The daily backup of the receiver drops them as after any erase
- Only the sender emails the customer. The copy sends nothing, and has no estimate, invoice or receipt
- The sender's own rule for closed jobs does not change: it keeps its customer

## Money

`rest = amount - parts`. The receiver keeps its share of the rest plus the parts its side paid, as any outside tech today. The
sender gets the remainder, and the tax (it pays it to the state).

The receiver then pays its own tech **by its usual rule: the tech's percent of the whole rest**, not of the receiver's part (Edan, 2026-12-26). So a
tech's percent means the same on every job.

Example: $200 cash with Leo, $20 parts paid by Leo, share 50%, Leo gets 35%.

| Who      | Counts                     | Gets                             |
| -------- | -------------------------- | -------------------------------- |
| Sender   | 50% of $180                | $90. The receiver owes it $90    |
| Leo      | 35% of $180, plus $20 back | $83. Leo owes the receiver $117  |
| Receiver | $180 - $90 - $63           | $27. In: $117 from Leo, out: $90 |

- Every split sums to the amount, odd cents as `splitJob` does it
- **Who has the money**: the tech, the receiver, or the sender (the customer paid them by Zelle or card). For the receiver's tech, the sender
  holding it counts as the business holding it
- **Parts**: paid by the tech or the receiver. Both count as the receiver's side for the sender
- **Fixed amount** (B659): the receiver keeps that plus parts, whatever the customer paid
- **Agree later** (B665): both close as usual. The receiver's tech is paid by its percent. "To Bright Home" says "Not agreed yet" until the sender sets it
- **Tax** (B718): the sender's `techSharesTax` decides between the two businesses. On a copy the receiver's tech never shares the tax
- A receiver's owner who does the job has no split with themselves (B641): the receiver keeps its whole share
- $0 paid: only parts move. Canceled: no line, unless there is an amount, as in the app

### The 100% limit

**Share** always means what the receiver gets, in percent of the rest; the sender's part is 100% less the share.

Sender's part + tech's percent is at most 100%. So a tech can get at most the receiver's share: passed at 50%, a tech gets 50% or less. Exactly 100%
is allowed: the receiver keeps $0. Parts are outside of it, they go back first. The rules below are Claude's way to keep Edan's limit.

- **The API refuses it**, with the pass locked: assign, offer, a link to one person and a job percent on the copy answer 409 `over_100_percent` with
  `maxTechPercent`. The app shows the limit before the press and offers the highest percent for this job. There is no "assign anyway"
- **An offer to several techs** is refused as a whole when one of them is over; the app asks for one percent for this job, for all of them
- **The percent is saved when the job is given out**, on the offer or the assign, and used at the close. So a later change of the tech's, the job
  type's or the business's percent never moves a job that is already out. A new tech is checked again
- **The sender changes the share**: free until the receiver gave the job to someone. From then on it can go up, not down: 409
  `passed_job_given_out`, the same whatever the tech gets, so it tells nothing about the tech's pay. It is open again when no tech has or is offered the job.
  After the close the share is as closed; the sender corrects amounts, not the share
- **Agree later**: when the sender sets the pay, the receiver confirms it. Under its tech's percent it can't, and must agree on more with the sender. The
  sender sees only "Waiting for North Key & Lock"
- **Fixed amount**: the limit is in dollars. The tech gets their percent of the rest, but never more than the fixed amount. The offer says so: "35%, at
  most $90.00". When the customer paid less than the fixed amount the sender covers the difference, as in job by link
- **Odd cents and the last guard**: the close never gives the tech more than the receiver's share of the rest, also when an owner on the job stopped
  being one. The three parts are never negative with a percent, and always sum to the amount
- An owner of the receiver who does the job has no percent, so there is nothing to check

**One balance, written once.** The line between the businesses is the sender's normal ledger line for that outside person. The receiver
**reads the same rows**, with the sign turned. There is no second ledger to disagree with.

- Money shows "You owe Bright Home Services $150.00" and its jobs, each with both numbers known only to its own side
- Jobs to settle gets a group for it, with no button: the sender settles up. An installed app skips a group it doesn't know
- Jobs both ways are two balances: one per sender (default). Netting them is B728
- Insights of the receiver: the amount counts as income, the sender's part as a cost. The sender's Insights work as with any tech

## Linking

- It happens only when someone with `job.assign` and `team.manage` in the receiver puts an accepted job in their business. A typed phone never
  links, and the sender is never told that a phone has an account
- The page gives a one-time code, 30 minutes, tied to the browser that accepted. The web app exchanges it after log in. It holds no job facts
- Until the job is put in the business it stays on the page, so a slow sign-up never loses it. Not after On my way
- Then the link page says "This job is in North Key & Lock now" and opens nothing else
- A person who once did jobs by link keeps their old lines and balance: they are the same outside person, now linked
- The sender sees "North Key & Lock is on Servlex now" under Work by link. The sender keeps the name it typed
- Either side can stop it: next jobs go by link again. Open jobs and the balance stay
- A business can't be linked to itself. One outside person links to one business

An offer to a linked business goes to everyone there who can assign, by push and on Today. It ends by the link's rule: at the job's start, or
2 hours. First accept wins against techs, links and other businesses, under the same lock.

## Contract (new or changed)

| Route                                               | Access                         | Does                                                                          |
| --------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------- |
| POST `/j/{token}/to-business`                       | The page's browser             | Makes the one-time code, sends the browser to the web app                     |
| GET `/v1/passed-jobs/take?code`                     | Any account                    | Type, time, city, share, and the businesses the caller can put it in          |
| POST `/v1/passed-jobs/take`                         | `job.assign` and `team.manage` | `Idempotency-Key`, code, `businessId`: links and makes the copy. 201, its job |
| POST `/v1/jobs/{jobId}/links`                       | as today                       | For a linked person the answer has no url: `sentTo: "app"`                    |
| GET `/v1/passed-jobs`                               | `job.assign`                   | Offers waiting for this business                                              |
| POST `/v1/passed-jobs/{offerId}/accept`, `/decline` | `job.assign`                   | 409 `job_not_open` when someone else has it                                   |
| POST `/v1/jobs/{jobId}/give-back`                   | `job.assign`                   | Receiver only, with a reason                                                  |
| GET `/v1/partner-balances`                          | `balance.view_all`             | Each sender: total, jobs, settle-ups                                          |
| DELETE `/v1/partners/{partnerId}`                   | `team.manage`                  | Stop getting jobs in the app                                                  |

- A job's answer gets an optional `passedFrom` (sender's name, phone, share, state) for the receiver, and `passedTo` (name, share, the tech's
  first name) for the sender. Shares need `team.manage`
- Close and its preview take `paidTo: "sender"` only on a copy. An installed app without it sends tech or business, which stays right
- Giving a copy out, or a job percent on it: 409 `over_100_percent` with `maxTechPercent`. The sender lowering the share: 409 `passed_job_given_out`
- POST `/v1/passed-jobs/{jobId}/confirm-pay` (`team.manage`, receiver): agree later only, 409 `over_100_percent`, `job_changed`
- On a copy, edit, estimate, invoice, receipt, correct amount and pass on are 409 `passed_job`

## Database

- `dispatch.passes`: sender business and job, receiver business and job, outside person, link, state, made, ended, `sender_cents` (what the
  sender gets, null until closed or agreed). One live pass per sender job. RLS on, no policy, no app grant: read through functions of each side
- `identity.outside_techs.partner_business_id`, unique with `business_id` while live
- The copy needs a `customer_id`: a customer row of the receiver marked `passed`, out of the unique phone index and of every list, erased with
  `customers.erase` when the pass ends. A test walks every reader of `customers.customers`
- **Lock order**: a door that writes a copy first reads its pass, which never changes sides, and locks the **sender's job**, then offer, link, then the
  copy. No trigger writes across businesses, so no order is turned around
- Both splits are counted in the API, in one transaction, with both jobs locked, and refused together
- Each function names both businesses and checks the caller in their own. Audit rows go to each business for its own rows only
- Closing or erasing one business: open passes end as take back or give back. The other keeps its closed job, its amounts and the name

## Notices

Receiver: a job offered, taken back, canceled, changed, settled up, amount corrected. Sender: the notices of job by link. Existing categories
and switches are used; only the words name the other business.

## Out of scope

Netting two balances and passing on to a third business (B728), chat between businesses, a list of businesses to find, ratings, photos going
to the sender, a different share per job type, paying each other through the app.
