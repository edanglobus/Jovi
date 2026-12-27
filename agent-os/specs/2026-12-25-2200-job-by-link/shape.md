# Shape: send a job by link

Asked by Edan on 2026-12-25: "i want that the app will support the option to send a job by link to techs/
business that doesnt work with the app, like on whatapp or sms or what ever". He said go ahead the same day.
He then said "that is good" to the 4 digits, and asked for "an option to send open job , without specific phone
number, and also open job with out specific precetage (will settle down after)". Then: "make the link ui and ux best as you can
it is also a door to attract new customer to the app".
Status: **approved by Edan on 2026-12-25** ("the designs for the link looking great"), pictures in `design/v4/job-by-link`. He added a list of
all jobs with open money: `2026-12-25-2330-jobs-to-settle`. The numbers and rules here are
Claude's defaults, easy to change.

Builds on: offers and first accept wins (F2), `2026-12-22-2345-invite-channels` (own WhatsApp and Messages),
`2026-12-23-1332-estimate-approve-page` (a page with no login), B433 (customer hidden at close), ADR 0024.

## Flow

1. The owner opens "Who should take it?", picks **Send by link**, a person and what they keep
2. WhatsApp or Messages opens on the owner's own phone with the text typed. The owner presses send. Costs nothing
3. The outside tech opens the page: job type, area, time, how long, what they keep. No customer details
4. They type the last 4 digits of their phone and press Accept. The job is theirs, the owner gets "job taken"
5. The page shows the full details, then one button at a time: on my way, arrived, close the job
6. They type what the customer paid, who has the money and their parts, see what they keep, and close
7. The customer's details leave the page. The balance shows in Money, and Settle up works as with any tech

## Rules

**Who can open it**

- The link is a secret, not a proof of who holds it. So before Accept it shows only what an app offer shows, plus the share
- The last 4 digits stop a forwarded link from being taken by mistake. They don't prove a person: whoever
  forwards it can pass them on. 5 wrong tries, counted under the link's row lock, then the link stops
- **The real lock is the browser**: opening the page sets a random secret in a cookie, and Accept ties the job
  to it. From then on the link alone opens nothing: another phone or browser sees "This job is open somewhere else"
- The cookie is set on the first open, before Accept, so a lost answer on bad signal can be pressed again. **Opening saves nothing**: the
  link takes a cookie's hash only at Accept. So a chat app's preview robot, or a second browser, never locks the tech out before that
  A browser that keeps no cookie can't accept and is told to open the link in Safari or Chrome
- Lost phone or cleared browser: the owner presses **New link**. The old link and the old browser stop at once.
  On a taken job the new link shows no job and no customer until the 4 digits are typed. That press ties the new
  browser, under the job's lock, with its own 5 tries
- The owner sees who took it at once, and **Take the job back** closes the page

**What they see**

- Before Accept, as in an app offer: never the address, notes, fields, customer or price. The one difference is
  the share, because an outside person has no agreed one. It is on the page, never in the message
- The message has the job type, city and ZIP, and time, so it is safe in a forwarded chat. The link preview has
  the same facts and no more (see The door)
- After Accept: what a tech sees in the app, as `jobs.sees_customer` decides. At close, take back, give back
  or cancel the details go. A page already on a screen stays there until it loads again: we can't pull it back

**Open link: anyone with the link** (B663)

- For a group chat or to pass around. There is no number to check, so nobody accepts: they type a name and phone and press
  **I want this job**, and **the owner picks**. The page shows the same as before Accept, and waits and loads itself again
- **Give job** takes the job for that person and opens WhatsApp or Messages to the number they typed, with their own link. The
  details open only from that link, with the digits, in one browser. So the number is proven for free: someone who
  typed another person's number gets nothing, the message goes to that person
- Until that link is used the job says "Not opened yet", with Send again. The owner can take it back and pick another
- The list shows the name and number as typed. A saved number shows its own jobs count, never a sign that the person is checked
- **The ask page tells nothing about numbers**: the same answer for a new, saved, member's or repeated number, and a repeat adds
  nobody. Only the browser that asked sees that its ask was picked, with the same words for everyone
- The owner sees "New number", or the saved person's name beside the typed one: a stranger can type a known name. Give never renames a saved person
- An active member's number: Give job is the normal assign in the app with their usual share, never the link's share or agree
  later. The owner confirms that before it is saved
- Stop the link refuses new asks; people who asked can still be given the job. A lost open link: stop it and make a new one
- Given and not opened in 2 hours, or at the job's start: `job_stuck` tells the owner
- One open link per job, next to personal links and app offers. A tech who accepts in the app or by a personal link takes
  the job, and everyone who asked sees "Someone else took this job"
- At most 20 people per link, withdrawn ones count too, one ask per browser and per phone, and `limiter()` per IP and link. The owner can
  remove an ask. New notice `job_asked`, at most one in 10 minutes per job: "2 people want the car key job", with no typed name in it
- A name has at most 60 characters and no web address. Typed names and phones never go to a log
- Typed names and phones are deleted 7 days after the job is taken or the link ends

**The door for new customers** (B668)

Three people meet Servlex here: the tech, people who came too late, and business owners who get a job. The job always
comes first, and the sending business stays the main name on the page.

- **The preview in the chat** is the first look: title "A job from {business}", line "Car key · Today, 3:00 PM · Austin 78702",
  and one fixed picture, the same for every job. Chat apps keep previews, so it holds only what the message already says.
  A link that was accepted, given, taken or ended shows only "A job from {business}"
- **The invitation comes after a good moment or a dead end, never in the middle**: on the closed job, "Someone else took this job"
  and "This link has ended". Never beside Accept, on an error, on a job taken back, or while a job is open
- The closed page has two: "Get your jobs in one app" (Ask, B660) for a tech, "Run your own business?" for an owner
- "Run your own business?" opens `/send-jobs`: what Servlex does, and **Start your business account** (the web's Create account).
  The page names no business and no job, and its link carries only `from=job-link` (other values are dropped), so we count sign-ups by source and
  never tell who came from whose job. No price or trial is promised there until Edan sets the prices
- **The main button is filled Jovi blue on the link pages only.** In the app every main button is white with an ink line, which
  a person who comes once from a chat may not read as the button. The apps don't change

**First accept wins**: a link is a door to a normal offer row, so app offers and links to several people
share one rule and one lock on the job. The second to press sees "Someone else took this job".

**When a link ends**: before Accept, at the job's start time, or 2 hours after it was made when the job is for now or
starts sooner than that. No time limit after Accept. After the close the page shows the money for 30 days. Someone else taking the job,
stop, time out, 5 wrong tries, take back, give back and cancel end a link for good: a new send to the same person (they share
one offer row) never brings an old link back. An unanswered offer closes with its link, and the job needs a tech again when no offer is open.

**Outside tech**: a person the business saved with a name and phone, and no login (ADR 0024). Each business has
its own: two that type the same phone are never told or joined. A phone of an active member is refused: "Dani is on your team".

**Money**

- The share is saved on the link and copied to the job at Accept. Take back and give back put back what the job had
  before, so the next tech never gets the outside tech's share. The person's last share is filled in next time
- Setting or reading a share needs `team.manage`, as a job percent does today (`job.assign` alone does not touch pay)
- **Fixed amount** (B659): the tech keeps that amount plus their own parts, whatever the customer pays, also $0.
  A canceled job pays nothing. The business side can go below zero
- The same split, ledger, correction and settle-up as every tech. Outside techs count in "Techs owe you"
- **Agree later** (B665): the job goes out with no share. Every page says "Not agreed yet". It never falls back to a default
  share in silence, so the job carries its own mark, not an empty percent
- `pay_later` marks how the job was sent and stays; "to set" means it has no share yet. Take back and give back clear it. Set pay and close take the
  job's lock, and Set pay sends the amounts and the pay the owner saw: anything else is 409 `job_changed`, so two presses never write two lines
- Pay to set and `pay_later` show only with `team.manage`. A person with a job waiting for pay can't be deleted (409 `pay_not_set`). They can join;
  the line then goes to the joined account
- The tech closes as usual: what the customer paid, who has the money, own parts. The job is done, the customer gets the
  receipt, and **no ledger line is written**. No balance is wrong meanwhile, because the job is in none
- The owner sets the pay any time, before or after the close: a percent or a fixed amount. After the close that writes the one
  ledger line, with the same split as every job. The tech sees it on the page
- Until then the job stands under "Pay to set" in Jobs to settle (B669, not in the totals) and needs the owner on Today and in Jobs.
  Settle up works for the rest and says one job waits. Insights counts the income and leaves the job out of profit, with a note
- Correcting the amount before the pay is set writes no ledger line. A wrong pay can be set again until it is settled up: a correction line with the
  difference. After that the owner corrects the job as any other, on the next settle-up. The page's 30 days start when the pay is set
- The owner changes the share after Accept: the page shows the new one with "Changed by {business}"
- After the close only the owner corrects. The page then shows the corrected amounts
- They don't count as an active tech for the plan (no billing in V0). See "For Edan"

**Joining the app** (B660)

- "Ask for an invite" on the closed page marks the person in Team. The owner decides, because a member gets offers and may count for the plan
- The owner's normal invite carries the person. When they join, past jobs show in their account, and the open balance
  moves with two ledger lines of a new kind, `moved`, that sum to zero, under both people's settle-up locks taken in id order. No old line changes.
  Installed apps fail on a kind they don't know, so a release that shows an unknown kind as a plain line goes out before B660 writes one,
  and the migration widens `entries_kind_check`
- They can't join while they hold an open job by link: the page says to finish it first
- A later correction of a past job goes to the joined account, not to the old person
- Joining by an invite is the only way: the same phone or name never links anyone

## No answer, or no update

Existing notices, and `job_asked` for an open link: `job_taken`, `job_not_taken`, `job_handed_back`, `job_closed`, `job_stuck`. A no
shows on the job. An owner can still close the job for an outside tech, as today (B508).

## Contract

App routes (JSON, `packages/shared/src/contract/dispatch.ts`), all in the caller's business:

| Route                                        | Access                             | Input                                                                                                           | Answer                                               | Errors besides the usual                                       |
| -------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| GET `/v1/outside-techs`                      | `job.assign` and `team.manage`     | `businessId`, page                                                                                              | name, phone, last share, jobs, asked to join         |                                                                |
| PATCH, DELETE `/v1/outside-techs/{techId}`   | `team.manage`; delete `team.erase` | name, phone, share                                                                                              | the person, or 204                                   | 409 `has_open_job`, `open_balance` (delete)                    |
| GET `/v1/jobs/{jobId}/links`                 | `job.assign`                       |                                                                                                                 | each link: person, state, made, ends. Never the link |                                                                |
| POST `/v1/jobs/{jobId}/links`                | `job.assign` and `team.manage`     | `Idempotency-Key`; `techId` or `name` + `phone`; `techPercent` (or `techFixedCents`, B659; or `payLater`, B665) | 201, the link once, message text                     | 409 `job_not_open`, `already_member`; 429 `rate_limited`       |
| POST `/v1/jobs/{jobId}/open-link`            | `job.assign` and `team.manage`     | `Idempotency-Key`; share as above, or `payLater`                                                                | 201, the link once, message text                     | 409 `job_not_open`, `open_link_exists`; 429                    |
| POST `/v1/jobs/{jobId}/open-link/stop`       | `job.assign`                       |                                                                                                                 | the open link, no share                              |                                                                |
| GET `/v1/jobs/{jobId}/asks`                  | `job.assign` and `team.manage`     |                                                                                                                 | who wants it: name, phone, when, jobs from you       |                                                                |
| POST `/v1/jobs/{jobId}/asks/{askId}/give`    | `job.assign` and `team.manage`     | `Idempotency-Key`                                                                                               | the person's own link once, message text             | 409 `job_not_open`, `ask_withdrawn`                            |
| DELETE `/v1/jobs/{jobId}/asks/{askId}`       | `job.assign` and `team.manage`     |                                                                                                                 | 204                                                  |                                                                |
| POST `/v1/jobs/{jobId}/pay`                  | `team.manage`                      | `Idempotency-Key`; `techPercent` or `techFixedCents`; the amounts the owner saw                                 | the split                                            | 409 `job_changed`, `pay_settled`, `not_pay_later`              |
| POST `/v1/jobs/{jobId}/links/{linkId}/renew` | `job.assign` and `team.manage`     | `Idempotency-Key`                                                                                               | the new link once                                    | 409 `job_closed`, `link_not_theirs` (someone else has the job) |
| POST `/v1/jobs/{jobId}/links/{linkId}/stop`  | `job.assign`                       |                                                                                                                 | the link                                             | 409 `already_taken` (use take back)                            |

The raw link is made once and only its hash is saved, as invites. So a repeat of the same `Idempotency-Key` stops the unused
link and makes a new one. Take back is `takeBackJob`, as today. Making links: 60 a day per business, open links and Give count too.

Pages (HTML, no script, as `/e/{token}`), in `contract/dispatch-pages.ts`:

| Page                                                  | Does                                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| GET `/j/{token}`                                      | The page for the state. Changes no job; sets the cookie when there is none                         |
| POST `/j/{token}/accept`, `/decline`                  | `digits`; nothing                                                                                  |
| POST `/j/{token}/ask`, `/withdraw`                    | Open link only: `name`, `phone`; nothing                                                           |
| GET `/send-jobs`, `/j/preview.png`                    | Public, no job data, cached                                                                        |
| POST `/j/{token}/status`                              | `on_the_way` or `arrived`                                                                          |
| GET, POST `/j/{token}/give-back`                      | The reasons; `reason`                                                                              |
| GET `/j/{token}/close`, POST `/close/check`, `/close` | The form; the split, nothing saved; closes. Sends the share the person saw, another one asks again |

Status: 200; 400 bad form; 403 another browser or no cookie; 404 unknown; 409 taken or moved on; 410 ended or taken back; 422 wrong digits;
429; 503. Every POST can be repeated: the same press after success shows the page as it is now.

## Page

- Business name, logo and phone on top, "Sent with Servlex" at the bottom, no mascot
- Works with no script, at 320 px, buttons at least 44 px, digits with the number keyboard. Shell and headers from
  `customer-page.ts` (no-store, no-referrer, noindex, no frames, `form-action 'self'`), moved to `platform` since two modules use it
- Cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/j`, its own name per link, ends with the page. Only its hash is saved
- No signal: the browser says so, and the press can be repeated. No offline mode; the app has one
- Times in the business's time zone. `/j/*` and `/send-jobs` join the public page cap, `web-host.ts` and the log filter in
  `infra/terraform/bootstrap/logs.tf`. The API never logs the token, digits or cookie

## Database

- `dispatch.job_links`: business, job, offer, person, token hash, cookie hash, wrong tries, made by, ends at, stopped at. RLS on, no
  grant, audit trigger, hashes marked personal. A live job has at most one accepted link
- `dispatch.link_asks` (RLS, no app grant for writes, picks in the audit log; erasing a person clears their asks): business, open link, typed name and phone (personal), cookie hash, asked, withdrawn, picked. An open link has no person, so it is a table of its own, `dispatch.open_links`
- `jobs.jobs.pay_later`: true only while an outside tech has the job and no share is set. A done job may have no split only with it. An installed
  app fails on a "needs you" reason it doesn't know, so this is its own field in Today and Jobs
- `identity.outside_techs`: business, person, name, phone, share, asked to join at, joined as
- Page functions: `security definer`, `jovi_api` only, no caller (42501 with one), as `jobs.decide_estimate`. They take the hashes and check link and browser
- **One core, two doors**: accept, status, hand back, close and `jobs.sees_customer` ask `platform.can` and `auth.uid()` today, so a page
  can't call them. Each is split: a core that takes the person's id, granted to no one, and the app's door that checks
  the caller first. The page's door checks the link. No page function ever sets a caller's claims. Its writes name the link in the audit log, as
  there is no caller. The app's behavior does not change, its tests stay as they are. Lock order stays: job, then offer, then link
- Every list of techs, notice, board and Insights read is checked for a person with no login: named, never sent a push, never "free"
- Erase: removing an outside tech clears name and phone, also in `identity.users`, and is recorded for the replay after a restore
  (`infra/README.md`), so it does not come back. It needs `team.erase`, as erasing a member does. Ledger lines stay

## Step 2, not now (B661)

Moved to the pilot by Edan on 2026-12-26, with its own spec: `2026-12-26-1000-pass-to-business`. It wins over this text.

A business passes the job to its own tech and takes a commission. The link row already names a person and an offer, so a
second link can hang under the first. Until then the business that accepts updates the job itself.

## For Edan

- Money later: a business could run everyone by link and pay for no techs. Default: free now, decide with the prices (V1)
- Open link: the owner picks. This is a default, he didn't answer that question; the screens he approved show it. The other way, the first to ask gets it, is faster, but a stranger with the link could get a customer's address
- The roadmap has job transfer between businesses in V2. This brings its first half forward

## Out of scope

An SMS code to the phone (B667, with SMS in V1; Edan said the 4 digits are good for now), agree later for techs in the app,
photos on the page, GPS, estimates and invoices from the page, sending by email, automatic SMS or WhatsApp, a hidden
phone number between customer and tech, an outside tech's own history page, a Hebrew page.
