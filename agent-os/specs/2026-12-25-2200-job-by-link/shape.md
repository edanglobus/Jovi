# Shape: send a job by link

Asked by Edan on 2026-12-25: "i want that the app will support the option to send a job by link to techs/
business that doesnt work with the app, like on whatapp or sms or what ever". He said go ahead the same day.
Status: **screens wait for his approval**. Figma page 08, section 429:6589. The numbers and rules here are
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
- The cookie is set on the first open, before Accept, so a lost answer on bad signal can be pressed again.
  A browser that keeps no cookie can't accept and is told to open the link in Safari or Chrome
- Lost phone or cleared browser: the owner presses **New link**. The old link and the old browser stop at once.
  On a taken job the new link shows no job and no customer until the 4 digits are typed. That press ties the new
  browser, under the job's lock, with its own 5 tries
- The owner sees who took it at once, and **Take the job back** closes the page

**What they see**

- Before Accept, as in an app offer: never the address, notes, fields, customer or price. The one difference is
  the share, because an outside person has no agreed one. It is on the page, never in the message
- The message has the job type, city and ZIP, and time, so it is safe in a forwarded chat. The link preview says
  only "A job from {business}"
- After Accept: what a tech sees in the app, as `jobs.sees_customer` decides. At close, take back, give back
  or cancel the details go. A page already on a screen stays there until it loads again: we can't pull it back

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
- The owner changes the share after Accept: the page shows the new one with "Changed by {business}"
- After the close only the owner corrects. The page then shows the corrected amounts
- They don't count as an active tech for the plan (no billing in V0). See "For Edan"

**Joining the app** (B660)

- "Ask for an invite" on the closed page marks the person in Team. The owner decides, because a member gets offers and may count for the plan
- The owner's normal invite carries the person. When they join, past jobs show in their account, and the open balance
  moves with two ledger lines of a new kind, `moved`, that sum to zero, under both people's settle-up locks taken in id order. No old line changes
- They can't join while they hold an open job by link: the page says to finish it first
- A later correction of a past job goes to the joined account, not to the old person
- Joining by an invite is the only way: the same phone or name never links anyone

## No answer, or no update

Existing notices, no new kind: `job_taken`, `job_not_taken`, `job_handed_back`, `job_closed`, `job_stuck`. A no
shows on the job. An owner can still close the job for an outside tech, as today (B508).

## Contract

App routes (JSON, `packages/shared/src/contract/dispatch.ts`), all in the caller's business:

| Route                                        | Access                             | Input                                                                                      | Answer                                               | Errors besides the usual                                       |
| -------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------- |
| GET `/v1/outside-techs`                      | `job.assign` and `team.manage`     | `businessId`, page                                                                         | name, phone, last share, jobs, asked to join         |                                                                |
| PATCH, DELETE `/v1/outside-techs/{techId}`   | `team.manage`; delete `team.erase` | name, phone, share                                                                         | the person, or 204                                   | 409 `has_open_job`, `open_balance` (delete)                    |
| GET `/v1/jobs/{jobId}/links`                 | `job.assign`                       |                                                                                            | each link: person, state, made, ends. Never the link |                                                                |
| POST `/v1/jobs/{jobId}/links`                | `job.assign` and `team.manage`     | `Idempotency-Key`; `techId` or `name` + `phone`; `techPercent` (or `techFixedCents`, B659) | 201, the link once, message text                     | 409 `job_not_open`, `already_member`; 429 `rate_limited`       |
| POST `/v1/jobs/{jobId}/links/{linkId}/renew` | `job.assign`                       | `Idempotency-Key`                                                                          | the new link once                                    | 409 `job_closed`, `link_not_theirs` (someone else has the job) |
| POST `/v1/jobs/{jobId}/links/{linkId}/stop`  | `job.assign`                       |                                                                                            | the link                                             | 409 `already_taken` (use take back)                            |

The raw link is made once and only its hash is saved, as invites. So a repeat of the same `Idempotency-Key` stops the unused
link and makes a new one. Take back is `takeBackJob`, as today. Making links: 60 a day per business.

Pages (HTML, no script, as `/e/{token}`), in `contract/dispatch-pages.ts`:

| Page                                                  | Does                                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| GET `/j/{token}`                                      | The page for the state. Changes no job; sets the cookie when there is none                         |
| POST `/j/{token}/accept`, `/decline`                  | `digits`; nothing                                                                                  |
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
- Times in the business's time zone. `/j/*` joins the public page cap, `web-host.ts` and the log filter in
  `infra/terraform/bootstrap/logs.tf`. The API never logs the token, digits or cookie

## Database

- `dispatch.job_links`: business, job, offer, person, token hash, cookie hash, wrong tries, made by, ends at, stopped at. RLS on, no
  grant, audit trigger, hashes marked personal. A live job has at most one accepted link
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

A business passes the job to its own tech and takes a commission. The link row already names a person and an offer, so a
second link can hang under the first. Until then the business that accepts updates the job itself.

## For Edan

- Money later: a business could run everyone by link and pay for no techs. Default: free now, decide with the prices (V1)
- The roadmap has job transfer between businesses in V2. This brings its first half forward

## Out of scope

Photos on the page, GPS, estimates and invoices from the page, sending by email, automatic SMS or WhatsApp, a hidden
phone number between customer and tech, an outside tech's own history page, a Hebrew page.
