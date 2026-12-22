# Shape: Techs log in to the web too

Asked by Edan on 2026-12-22: "I want that also tech will have account like owner but they will just
see him as employer/ contractor or something like that", then "In web". Later that day: "Yes i want
that tech will also be able to run their stuff but that they wont steal customer from owners and
stuff like that, in the end a tech can be also a employer". And: "Also make the abillity of the tech
to create a job for the owner somehow. Let say it is a return customer to the tech". Status: **screens
approved by Edan on 2026-12-22** ("Yes noce" to screens 1 to 12; 13 to 16, the wrong business case,
were drawn right after for his question and shown to him).

**First release**: a tech adds a job for a business they work for, from the phone (B435, B436), with the
wrong-business protections (B439), "Added by" for the owner (B438) and customer details hidden at
close (B433). **After the pilot**: techs on the web, the label, and a tech's own business in the pick
(all other rows). This split is our default, told to Edan; he can still change it. Until then a person who also owns a business keeps the
owner's New job on "+" as today, and the pick lists only businesses they work for.

How we read it: a tech signs in to the web app like an owner does and gets a real account there. The
business that sends the jobs shows as the one they work for, and that business sees the tech as its
contractor (or employee).

## Today

- One login already holds both: a person can own business A and be a tech in B (Edan, #210; B313)
- The API already answers a tech for their own things: offers, schedule, jobs, balance, settle-ups,
  month. Checked in `packages/shared/src/contract` on 2026-12-22
- The web is what stops them: `pageFor` sends anyone without `job.view_all` to "Use the Jovi phone
  app" (ADR 0016, "Owners only"). ADR 0023 changes that line
- A new tech who signs up on the web lands in business setup, with no way to join a team there

## What a tech sees on the web

| Page     | Path          | Shows                                                                   | API (exists)                                    |
| -------- | ------------- | ----------------------------------------------------------------------- | ----------------------------------------------- |
| My work  | `/work`       | Offers with Pass and Accept, next job, later today, this week           | `listMyOffers`, `getMySchedule`, `acceptOffer`  |
| My jobs  | `/work/jobs`  | Every job they hold or did, search and filters, job drawer with buttons | `searchJobs` (`techIds` = me), `getJobWork`     |
| My pay   | `/work/pay`   | One balance per business, its lines, settle-ups, ask for a fix          | `listBalances`, `listLedgerEntries`, settle-ups |
| My month | `/work/month` | Earnings, jobs, average, best days, one business at a time              | `getMonthInsights` (scope `own`)                |
| Me       | `/work/me`    | Notices, available or not per business, log in details, leave, delete   | as the phone's Me tab                           |

- Same shell and v4 pieces as the owner. The sidebar card names the business with "You're a
  contractor" under it; with several, "You work with 2 businesses"
- **Owner and tech in one person**: the sidebar has two groups, "My business" (today's owner pages,
  unchanged) and "My work". No mode to switch, as ADR 0010 says. Only-owner: no "My work" group.
  Only-tech: only "My work", and `/` opens it
- "My work" shows when some business gives `job.update_status` without `job.view_all`. It lists every
  job the person holds, in their own business too; My pay lists only the businesses they work for
- On the way and Arrived work without a GPS point (it is optional). Closing waits for the web close
  drawer (B321) and reuses it. No offline mode on the web: a tech in the field still uses the phone

## What stays private

| Who          | Sees                                                                                           | Never sees                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The business | This tech's jobs, balance and availability in this business                                    | That the tech owns a business or works for others (#231), not even as "busy" |
| The tech     | Their own jobs; customer address and phone only from accept to close (#206); their own balance | Other techs, all customers, business revenue                                 |
| Own business | Its jobs, customers and money, as any owner                                                    | Customers of the businesses they work for: nothing copies over               |

Money is never added across businesses (ADR 0010). Every rule is already the API's; the web adds none.

## An owner's customers stay the owner's

Quiet by design: Edan asked earlier that theft prevention stays in the background and never bothers
the customer.

1. **Two separate customer lists.** A customer from an owner's job is a row of that owner's business.
   It never enters the tech's own list, search, suggestions or New job lookup
2. **No way across.** My work has no copy, export or "save customer"
3. **Contact ends at close.** Phone, address, name and notes show from accept to close, then never
   (Edan, #206). The job page does this today. The job list, its search and export, estimate notes
   and invoices still show name, address or notes for 24 h (`TECH_CONTACT_HOURS`): B433 fixes that,
   and it does not wait for the web
4. **The customer keeps the owner's name.** Emails, receipts, estimates and invoices for the job go
   out in the owner's business name, as today
5. **Same phone in the tech's own business** (B434). Edan chose on 2026-12-22: a quiet reminder,
   "You met this customer on a job for Bright Home Services", with a button "Add it for Bright Home Services" (see the next part), and the tech can still save. The owner
   is not told: that would show the tech has a business (#231) and be wrong when the tech knew the
   customer first. Match on phone only (buildings share an address), only against jobs this person
   closed in the last 12 months, so it tells the tech nothing about other customers

**What no app can stop**: a tech writing the number down, taking a screenshot, or the customer calling
the tech from an earlier call. Calls through a business number would hide the real number; that needs
a phone provider, so it is an idea for after V0, not in this plan.

## A tech adds a job for an owner

Edan, 2026-12-22: a returning customer calls the tech, so the tech writes the job (B435-B438). It also
gives the tech an honest way to send that customer back to the owner. Defaults, all easy to change:

- **Whose**: the job and the customer belong to the owner's business. One employer: the form names it.
  Several, or an own business too: "Who is this job for?" is the first question, and nothing is picked
  until the tech picks
- **Who does it**: the tech who wrote it, accepted at once, no offer step, the usual split. An overlap
  is allowed without a warning, as when a tech accepts one (#243). To pass it on, they give it back
- **The owner** gets a notice (`job_added`) and sees "Added by Dani Reyes". They edit, change the tech,
  set the share or cancel as on any job. The tech can't edit or cancel it: that stays the owner's
- **Known customer**: same phone joins the owner's customer. The tech gets the same answer whether the
  customer is new or known: no past jobs, no saved name or address filled in
- **After close** the details hide as on any job, though the tech typed them. While it is open the tech
  also sees the customer's email they typed (#310)
- An owner setting "approve jobs my techs add" can come later. Not in this plan

### The wrong business picked

Edan, 2026-12-22: "But if the tech is go confused in the owner assignment to the job?" (B435, B439)

1. **Hard to get wrong.** Nothing is picked for them, job types show only after the pick, and the
   business's logo and name stay on the form, the button, the job page and the close screen
2. **Undo** for 10 seconds after saving. The owner's notice waits until it ends, so an undone job
   never reaches them. The notice names the job type and time, never the customer
3. **"Wrong business?"** on the job until it closes. The tech picks the right business and its job type
   (types differ per business). In the database this is a new job there and a delete here, in one
   transaction: the number and the business of a saved job never change
4. **What the wrong business keeps**: a notice "Dani removed a job added by mistake", never where it
   went (#231). The address, notes and fields are wiped from the removed job. A customer this job
   created goes too, unless another job uses them; a customer they already had stays, as it was before. The
   move sheet always says only "The job leaves Bright Home Services": saying whether the customer
   goes too would tell the tech who their customers are
5. **Only jobs this tech added and still holds.** Never a job the owner sent, or one with an estimate or
   invoice sent, or that the owner gave to someone else: those are the owner's to cancel
6. **After close** only the owner fixes it: they correct the amount to $0 with a reason (the ledger
   keeps both lines), and the tech adds the job again for the right business
7. **What can't be taken back**: an "On the way" email already sent in the wrong business's name, and
   what the owner saw before the move. The tech is told about the email when moving

What clashes with the build today, and the answer:

| Today                                                                                   | Change                                                                                  |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Spec 8.6: a tech can't create jobs. `job.create` also opens editing any job             | New narrow action `job.add_own` for techs; `job.create` stays the owner's               |
| Create and assign are two calls, and assign needs `job.assign`                          | One new call does both in one transaction, only ever to the caller                      |
| Saving a job overwrites the customer's saved name, last address and email               | From a tech: fills only what is empty. The job keeps what the tech typed                |
| An open job for that phone answers `open_job_exists`, which tells the tech about others | A tech hears it only for a job they hold. Else it saves, and the owner's notice says so |
| Address suggestions need `job.create`                                                   | `job.add_own` may use them too, same limits                                             |

## Words

- The business sees **Contractor** or **Employee** next to the tech. Contractor by default (most
  techs are), picked on the invite and changed in the member drawer
- The tech sees the same word for themselves and the business by its name. No "employer" label: it
  is wrong for a contractor
- It is a label only: no pay, permission or tax effect, and the code role stays `technician`. The
  glossary says a tech is never called "employee": that stays the rule for the role and the code, and
  B428 adds a glossary row for this label as the one exception (Edan asked for such a word)

## Signing up and invites

- Invite: as today. Opened by someone with an account, it adds the business to that account
- Web create account asks "Start my business" or "Join a team". Join a team takes the pasted invite
  link (`joinInvite`). An https link that opens by itself waits for the domain (B315)
- A tech opens their own business with "Start your own business" in Me. It runs the owner setup

## Price

- Techs never pay to work for a business, on web or phone. The business pays per active tech, as in
  `business-model.md`
- Their own business is a normal business: Solo when billing starts (V1). V0 has no billing, so free

## Small choices made here (reversible)

1. The tech web comes after the pilot, where techs use the phone
2. Own business is opt-in, not made for every tech: empty businesses would confuse and count as users
3. The phone changes only by the label and a link to start a business (setup is on the web)
4. Work pages live under `/work`, so a link means the same for an owner, a tech and a person who is both

## New API

The reminder (B434), adding a job (B435, shape in its own spec) and the label (B428). The label's shape to be fixed in its own spec: `relation: "contractor" | "employee"` on
the membership, `POST /v1/invites` takes it (optional), `listMembers` and `listMyBusinesses` answer
it, and `team.manage` may change it.
