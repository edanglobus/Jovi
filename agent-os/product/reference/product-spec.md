# Product spec: Jovi Lite (English copy)

Source of truth: the Hebrew Claude Doc "Jovi Lite"
(https://claude.ai/artifact/FMVYZHByWXbLzJ483TDCV3), as of 2026-12-12. If this file and the
source disagree, the source wins; fix this file in the same PR. Open conflicts: `README.md`.

## 1. Summary

One phone app with an owner view and a tech view, used every day by a locksmith business with 2-3
subcontractor techs. The app is where work happens. Email (and later SMS and WhatsApp) only supports it.

Must be great in V0:

- **Fast dispatch**: owner creates a job in 30 seconds; techs get a push with partial details and
  Accept. Only the tech who accepted sees the address and phone.
- **Close and auto split**: tech enters price, parts and payment method; Jovi computes the split
  and keeps a running "who owes whom" balance, cash included.
- **Customer messages in the business's name**: on the way, receipt, Google review request.

Not in V0: job transfer between businesses, inventory, dispatcher role, advanced analytics, card
payments. No theft-prevention feature: it follows quietly from customers hearing from the business
and the address showing only to the tech who accepted.

## 2. Pain today (to confirm with the pilot owner)

- Jobs go out as free-text WhatsApp messages. No single place shows what is open, taken, closed.
- Settling with techs is manual, worst when the tech collected cash and owes the business 65%.
- No customer or job history, so no repeat business and no systematic review requests.
- Owner does not know in real time if a tech is on the way, arrived or done.

Top two pains (Edan, 2026-12-12):

1. **Records for a future sale of the business**: every job saved with photos, amount, receipt
   (F4); append-only ledger and audit log (8.6); monthly and yearly archive with Excel export
   (F12); import of past years (F12, V1). V1 adds a PDF **business report** (revenue and profit
   per year, job count, repeat customers, lead sources, reviews, inventory).
2. **Automation instead of manual management**: V0 automates split and balances, stuck-job
   alerts, monthly analysis, tech reminders, customer messages and review requests. V1 adds
   auto-dispatch rules, automatic week close with a summary per tech, repeat-customer reminders.
   Metric: minutes per day the owner spends managing.

## 3. Product principles

- **One app, two roles.** What you see depends on your role. An owner who also does jobs sees both.
- **Any tech action takes at most 3 taps**, big buttons, one hand, works with gloves.
- **The app is the source; WhatsApp is a fallback** (from V1).
- **Cash is normal, not an exception.** Built around a running balance, not payment processing.
- **Everything the customer gets comes in the business's name.**
- **Trade-neutral core** (see 8.5 Trade Packs): nothing in tables, fields, screens or code is
  locksmith-only.

## 4. Versions

### V0: pilot app at the brother's business (about 6-8 weeks of work)

- iPhone and Android, internal distribution (TestFlight, Google Play internal testing)
- Login by email or username + password; phone code login moves to V1 (Edan, 2026-12-14, ADR
  0020); roles owner and tech
- F1 create job, F2 push offer with accept/decline, F3 statuses, F4 close, F5 split + balance +
  weekly settlement, F6 customer email, F7 owner job board, F8 customer history
- Also V0: F9 monthly analytics, F10 search and filters, F11 in-app calendar, F12 history and
  Excel export, F15 offline for techs, F17 notification settings, F18 onboarding
- **Integration rule**: V0 uses only basic infrastructure (push, email, address
  autocomplete). External integrations (WhatsApp, Google Calendar, payments, accounting) come
  only after the app works at the pilot. Only exception (Edan's decision): customer email (F6;
  SMS moved to V1, ADR 0020).
- Success: after 4 weeks at least 80% of jobs go through Jovi, weekly settlement under 10 minutes.

### V1: full daily tool (after the pilot works)

- Advanced calendar (drag to move time or tech, availability, time off); WhatsApp fallback for offers
- Smart dispatch: nearest or free tech first, everyone after X minutes
- Sub-tasks, internal notes, before/after photos
- Repeat-customer reminders; basic reports (by tech, job type, area)
- F13 subscription and billing, F14 inventory, F16 quotes and invoices, price list per job type
- Excel import (F12), Garage Doors trade pack, partner role, 2-step login for owners

### V2: expansion

- Card payment by link (Stripe) with auto split; advanced inventory (suppliers, purchase orders)
- Dispatcher / office role; profit analytics by job type and area, vehicle costs
- Job transfer between businesses with commission; live tech map during a shift
- Google Calendar sync (one-way ICS, then two-way OAuth); second market (Israel)

## 5. Features

Each feature gets its own folder in `agent-os/specs/` before code. V0 acceptance criteria:
`v0-acceptance.md`.

### F1. Create a job (V0)

Full-height bottom sheet; goal: job sent in 30 seconds. Entry: "+" in the command bar, "New job"
from a customer card, or "Duplicate" on an old job.

Fields in order: **phone** (required, first; existing customer fills name and last address and
shows a chip like "3 past jobs, last $180") · name · **address** (required, autocomplete, past
addresses, unit/gate/parking) · **job type** (required chips with icons; fills a price range and
adds its custom fields, e.g. car make/model/year) · when (Now default, or date/time; Urgent toggle)
· price quoted on the phone (optional) · lead source (Google, Yelp, repeat, referral, other) ·
notes · assign (send to all, pick techs, direct assign without accept, or "I'll take it").
Primary button "Send job", then the job card with live status ("Sent to 3, waiting").

Behavior: draft autosaves; warn if the phone already has an open job; free edit before accept;
edit after accept notifies the tech; cancel needs a reason and notifies the tech.

Tech: `POST /jobs` in Jobs, zod schema shared by app and API. Google Places autocomplete. Customer
keyed by E.164 phone. Custom fields per job type are JSON schema in `job_types`; the form is built
from them, so a new job type needs no code. Job starts as `new` and publishes `JobCreated`;
Dispatch reacts and sends offers.

### F2. Job offer and dispatch (V0)

Owner picks one tech, several, or all. Push shows job type, general area (city or ZIP), estimated
distance, urgency, and Accept / Can't. First to accept wins; others see "Job taken". Only then the
winner sees full address, phone and a navigate button. If nobody answers in X minutes the owner is
alerted. From V1: no answer in 60 s also sends a WhatsApp message with the same buttons.

Tech: Expo Push (APNs, FCM) with notification actions. Atomic lock in the DB
(`UPDATE ... WHERE status='offered'`) so two techs never both win. WhatsApp (V1): Cloud API
Utility template with quick replies, click arrives by webhook.

### F3. Field statuses (V0)

On the way (opens Google Maps or Waze, customer gets an email with tech and business name if built,
ADR 0020), Arrived,
Done. Owner sees status live. Each change goes to `job_events` with time and the GPS point of that
moment. No continuous tracking in V0 (battery, contractor trust).

### F4. Close the job (V0)

One screen: amount collected, parts cost and who paid (tech or business), payment method (cash,
card on the business's terminal, check, Zelle, Venmo), photo, or "Customer canceled" with reason.

Split: first pay back parts to whoever paid, then split the rest by the tech's percent (default
35%, overridable per tech or per job). Writes `ledger_entries`. Tech collected cash: tech owes the
business its share. Business collected: business owes the tech.

Edan's decisions (2026-12-12, issue #6):

- Payment is marked by hand only, no payment integrations in V0. On close the tech picks the
  method and who received the money ("paid to me" or "paid to the business"). Cash, check, Zelle
  and Venmo start as "paid to me"; card on the business's terminal starts as "paid to the business"
- Percents are whole numbers only (0-100), no fractions
- Parts may cost more than the job. The app asks "Are you sure? The parts cost more than the job."
  before closing. The loss (parts minus amount) is shared by the same percent as a profit would be; a leftover
  cent of loss goes to the business
- No split when the owner does the job (2026-12-25): all of it goes to the business and no balance moves,
  whatever percent the job, the job type or the person has

### F5. Balance and settlement (V0)

Per tech: "Dani owes the business $430" or "Business owes Dani $210", with jobs. "Close week"
records the payment and resets. The tech sees the same screen. Balance is computed from ledger
rows, never stored as a field. Closing a period writes a `settlement`.

### F6. Customer messages (V0)

"Tech X from [business] is on the way, ETA Y"; receipt with details and thanks; review request
with a direct Google link 2-24 h later. V0 channel is email, only when the customer gave an email
(optional field at create and close), with an unsubscribe link and the business address (ADR
0020). SMS is a V1 second channel (needs A2P 10DLC, start 6+ weeks early). WhatsApp only if the
customer chose it. Receipt is a web page with a unique link. Review link is
built from the business's Google Place ID. (Gets its own acceptance criteria.)

### F7. Owner job board (V0)

Owner home. Tabs: Open now, Today, Closed. Card: status, tech, time elapsed, amount. Daily revenue
and how much cash techs hold. Live via Supabase Realtime. Same screen on the owner web
(`apps/web`, ADR 0016).

### F8. Customer history (V0)

Typing a phone shows past jobs, amounts, notes. Query by `customer_id`.

### F9. Monthly analytics (V0)

Owner, "This month" with month picker and compare to last month:

- Top numbers: gross revenue, business profit (after tech share and parts), jobs, average per
  job, cancel rate, new Google reviews
- Response times: create to accept, create to arrive
- Breakdowns: by tech, job type, city/area, payment method, lead source, day and hour
- 6-month trend; 2-3 rule-based insight cards (no AI in V0); export Excel or PDF (F12)
- Tap any bar or number to open the filtered job list (F10)

Tech, "My month": earnings, jobs, average, vs last month, by job type, best days, balance with the
business. No personal monthly goal in V0 (Edan, issue #199). Never sees other techs.

Tech: Postgres views by `date_trunc('month')` in the business time zone, read from `monthly_stats`
(updated on `JobClosed`). Charts: Victory Native (Skia). V1 may add an LLM-written monthly summary.

### F10. Search and filters (V0)

One search bar on every list: customer name or part of phone, address, job number, note text.
Filter chips (status, tech, job type, date range, payment method, amount range, area), each opens
a bottom sheet. Saved filters ("Cash not handed in", "Cancels this month"). Same filters work in
analytics. Techs search only their own jobs. Tech: Postgres full-text + `pg_trgm`, 250 ms
debounce, server paging, filters in URL and state, RLS enforces access.

### F11. In-app calendar (V0)

Calendar shows the jobs themselves, so it is always current and needs no sync.

- Owner: day view with a column per tech plus "Needs a tech"; week view; blocks colored by status;
  "now" line; tap an empty slot to create a job with time and tech filled; overlap warning.
- Tech: "My schedule" list for today and week; push 30 minutes before a scheduled job.
- V1: drag to move, availability and time off, suggest only free techs. V2: Google Calendar sync.
- Tech: no events table. Reads `jobs.scheduled_start`, `estimated_duration` (default from
  `job_types`) and actual times from `job_events`. V1 adds `availability`. Future sync goes behind
  a `CalendarProvider` port listening to `JobStatusChanged`.

### F12. History, export, Excel import (export V0, import V1)

- Monthly archive (newest first: revenue, profit, jobs, settlement open/closed), period
  settlements with their jobs, all closed jobs with F10 search, compare two periods, year view.
- Permissions: owner sees all; tech sees only own jobs, settlements and months.
- Excel export (V0) on every filtered list, month and settlement: what you see is what you get.
  Sheets: jobs, summary per tech, ledger moves. Share via phone share sheet; download on web.
- Excel import (V1, web): template, column mapping with suggestions, preview with bad rows marked,
  duplicate check by phone, confirm. Imported jobs are marked "imported" and never change closed
  balances.
- Tech: cursor paging over `jobs`, `settlements`, `ledger_entries`. A closed settlement is locked
  (fixes are new correction moves). Export built server-side with ExcelJS as a background job,
  saved to Storage, delivered as a short-lived signed link. Import module: parse, map, validate
  (same zod), commit in one transaction, publish `ImportCompleted`. QuickBooks is V2
  (`AccountingExport`).

### F13. Subscription and billing (V1)

Charged on our website with Stripe Billing, not in the App Store or Google Play. App is free to
download. Only the owner pays; techs never pay. The pilot is free.

- Apple US storefront allows a button or link to web purchase (App Review 3.1.1(a)); business
  use by employees also fits Enterprise Services (3.1.3(c)). Risk: a solo locksmith may count as an
  individual; fallback is in-app purchase via RevenueCat behind the same `PaymentProvider`.
  Check Google Play US rules before launch.
- Plans and prices: see `business-model.md` (open conflict with this spec, see `README.md`).
- 14-day free trial, no card. Web billing screen via Stripe Customer Portal; app shows status and
  "Manage on web".
- Status `trial`, `active`, `past_due`, `canceled`. Failed payment: 7 grace days with banner, then
  read-only (view and export everything, no new jobs). Data is never deleted for non-payment.
- Tech: `Billing` module, `PaymentProvider` (Stripe first). Webhooks verified and turned into
  `SubscriptionChanged`. `subscriptions` table. Permissions check entitlements (`jobs.create`
  needs an active subscription), so price changes are Stripe config, not code.

### F14. Inventory (V1)

V0 already records parts on close (name, quantity, cost, who paid), so no data is lost.

- Catalog item: name, SKU, barcode, category, cost, price, photo, supplier. Locations: one or more
  warehouses plus a van per tech, each with a minimum per item. Owner chooses whether van stock
  counts as business stock; items can be tech-owned.
- Moves (append-only): receive from supplier, warehouse to van (tech requests, owner approves),
  use on a job, return, count/adjust with reason, tech self-purchase with receipt photo. Current
  stock is always computed from moves.
- Close job: "Parts I used" picks from the tech's van (search, barcode, recent), cost fills in,
  "who paid" is automatic; one-off parts allowed with receipt photo.
- Low stock push (owner: all locations; tech: own van), one-tap restock request, count mode with
  gap report into the audit log. Analytics: stock value, parts cost per job type, dead stock 90 d.
- Permissions: owner and partner manage; dispatcher view only; tech sees own van, never warehouse
  costs.
- Tech: `Inventory` module with `items`, `locations`, `stock_movements`, `stock_levels`
  (trigger-maintained). Listens to `JobClosed`, publishes `StockLow`. Row lock per move; negative
  stock allowed but flagged. Barcode with expo-camera.

### F15. Offline mode for techs (V0)

Active jobs and today are cached. Status, close, photos and parts work offline; a top bar shows
"Offline, 2 actions waiting" and syncs when back. Accepting a new job does not work offline.
Tech: local action queue (expo-sqlite) with an idempotency key per action; TanStack Query persist
for reads; on conflict the server wins and the tech is told what changed; photos upload in the
background.

### F16. Quotes and invoices (light in V0, full in V1)

Tech builds an itemized quote from job type and parts; customer signs on screen or approves by
SMS link. On close a PDF invoice in the business's name is sent. Tech: `Documents` module with
per-business templates; PDF made on the server, stored in Storage; signature image with time and
location in the audit log.

### F17. Notifications and settings (V0)

The phone decides if Jovi may notify at all; inside the app the user picks categories.

- Tech: new job offer (always on, cannot turn off), reminder before a scheduled job, change or
  cancel on my job, estimate approved or declined (B333), week closed.
- Owner: job taken, job not taken in X minutes, job closed (with amount), stuck job, a job
  added by a tech (B435), an invoice or estimate email that failed (B451, B532), an estimate
  approved or declined by the customer (B333), evening summary.
- Quiet hours (only urgent); unavailable tech gets no offers; in-app notification center.
- Ask for permission only after an explainer screen; if off, banner with a link to phone settings.
- Tech: `notification_preferences` per user and category, checked by Messaging. iOS
  time-sensitive for offers, separate Android channels.

### F18. First-run onboarding (V0)

Goal: a new owner sends the first job within 5 minutes. Email + password, the email proven by a
code sent to it (ADR 0020; a username can be added later in Me); business name, time zone,
trade (Trade Pack) loads job types and fields; default tech split (35%); invite techs by a link
the owner sends from their phone (skippable); empty home offers one action, "Create your first job". An invited tech only does
login and notification consent, and a 3-slide intro. Location is off until the owner turns it on for a tech; the
app then asks at the first On my way, and the tech can say no (B802).

## 6. Flows

- **Owner**: setup once (business details, Google review link, techs with name/phone/percent, job
  types) · new job (customer calls, create, send, notified on accept) · follow (board; alert if no
  accept in X minutes or on the way > 60 minutes) · close (notified with amount, can edit or
  approve) · end of week (Balances, mark paid, close period).
- **Tech**: join (invite link the owner sends from their phone, email login, allow notifications) · offer (push, Accept,
  sees address, phone, navigate) · On the way (navigation opens, customer gets an email) · Arrived
  (both help and can be skipped, B803; quotes face to face as today) · Close (amount, parts, payment, photo; sees earnings at once) ·
  My money tab (jobs and balance).
- **Customer**: calls the business · email "on the way" · pays the tech · receipt link · review
  request next day.

## 6.5 Design direction

Inspired by AI-native apps (Claude, ChatGPT): calm, lots of air, one main action always available.
Command bar at the bottom ("Search or create a job..."); V1 free text filled by an LLM. Rounded
cards, bottom sheets instead of new screens, skeleton loading, gentle motion, light haptics.
Minimal charts with one highlighted value. UI in US English; Hebrew and RTL later for Israel.
Current visual decisions (font, colors) live in Figma: see `design.md`.

## 7. WhatsApp (V1)

Cloud API sends messages with buttons and gets clicks by webhook; a fallback channel for techs.
Pricing per template message by category and country since July 2025; Utility inside an open
24-hour service window is free; cost at 3 techs is a few dollars a month. Templates need Meta
approval, a verified Business Manager, tech opt-in; prefer a dedicated number (check
coexistence with the business's number). US customers default to SMS (A2P 10DLC). Twilio offers
both channels from one API.

## 8. Architecture

Expo app (iOS, Android) with EAS Build and EAS Update; the owner web is its own React app
(`apps/web`, ADR 0016). Supabase (Postgres, Auth, Realtime,
Storage) plus a TypeScript API that holds all business logic. Expo Push, email (Resend, ADR
0020), SMS and WhatsApp (V1). Job queue for scheduled sends (review request, stuck alerts, WhatsApp after
60 s). Google Places; deep links to Google Maps or Waze. Multi-tenant from day one with
`business_id` and RLS. Repo docs: `../architecture.md`, `../tech-stack.md`, `infrastructure.md`.

### Data model

| Table               | Holds                                                                     |
| ------------------- | ------------------------------------------------------------------------- |
| `businesses`        | name, phone, time zone, review link, default split                        |
| `users`             | one person, phone and name; not tied to a business                        |
| `memberships`       | user, business, role, split percent, active (a tech can serve many)       |
| `customers`         | phone, name, addresses, notes, `custom_fields`                            |
| `jobs`              | customer, address, type, urgency, status, tech, amount, payment, schedule |
| `job_parts`         | part lines (name or catalog item, qty, cost, who paid)                    |
| `job_offers`        | job, tech, sent, response                                                 |
| `job_events`        | status changes, time, location                                            |
| `attachments`       | business, job, kind, storage path, size, MIME, sha256, uploader, deleted  |
| `ledger_entries`    | tech, job, signed cents, kind. Append-only                                |
| `settlements`       | tech, period, amount paid                                                 |
| `monthly_stats`     | totals by business, month, tech, job type; updated on `JobClosed`         |
| `messages`          | every message sent and its delivery state                                 |
| `audit_log`         | who, what, when, before and after                                         |
| Trade Packs (8.5)   | `trade_packs`, `business_trade_packs`, `field_definitions`                |
| Inventory (F14, V1) | `items`, `locations`, `stock_movements`, `stock_levels`                   |
| Billing (F13, V1)   | `subscriptions`                                                           |
| Permissions (8.6)   | `roles`, `permissions`, `role_permissions`                                |
| Notifications (F17) | `notification_preferences`                                                |

Rules: UUIDv7 ids made on the device (offline create, time-ordered indexes); composite indexes
start with `business_id`, e.g. `(business_id, status, scheduled_at)`; in RLS wrap the auth
function in `select` so it runs once, not per row.

Storage: four private buckets, path `business_id/job_id/uuid`, size and MIME limits each.

| Bucket      | Content                                | Kept                      |
| ----------- | -------------------------------------- | ------------------------- |
| `job-media` | job photos, shrunk on device (~200 KB) | as long as the job exists |
| `receipts`  | receipts and invoices                  | 7 years (tax)             |
| `exports`   | generated Excel and PDF                | auto-delete after 7 days  |
| `imports`   | uploaded import files                  | auto-delete after 30 days |

Scale: Postgres + `business_id` + RLS + JSONB custom fields covers thousands of businesses; no
NoSQL. API connects through the Supabase transaction pooler (Supavisor) with a Cloud Run max
instance cap. Above 1,000 businesses, partition fast tables (`job_events`, `messages`,
`audit_log`, `stock_movements`) by month and move old audit rows to cold storage.

## 8.5 Architecture for growth

Modular monolith: one server, closed modules; any module can become a service later.

- Monorepo (Turborepo + pnpm): `apps/mobile`, `apps/api`, `packages/shared`, `packages/ui`.
- Business logic only in the API; the app never writes to the DB directly.
- Modules (each owns its Postgres schema; others use its public door or events): Identity,
  Customers, Jobs, Dispatch, Ledger, Messaging, Analytics. Spec features add Inventory (F14),
  Billing (F13), Import (F12), Documents (F16) and Trade Packs. Event list: `../architecture.md`.
- Events: every meaningful action publishes a domain event; outbox in the same transaction; queue
  on Postgres (pg-boss) or a managed service (Inngest) with retries. New feature = new listener.
- Ports and adapters: `EmailProvider` (Resend, V0), `SmsProvider` (V1), `WhatsAppProvider` (Meta Cloud API), `PushProvider`
  (Expo Push), `PaymentProvider` (Stripe), `MapsProvider` (Google Places), `LlmProvider` (Claude,
  V1), `AccountingExport` (CSV, later QuickBooks), `CalendarProvider` (V2). Vendor picked by config,
  per business if needed. All webhooks enter at `/webhooks/:provider` and become internal events.
  Every adapter has a fake.
- Config, not code: job types and fields, price ranges, message templates, reminder timing,
  fallback wait, saved filters are data per business. Split rules are a strategy (percent, flat,
  tiers) stored as JSON per tech or job type. Feature flags (PostHog or a table).
- **Trade Packs**: generic core (job, customer, tech, dispatch, money, inventory, calendar,
  analytics) with no locksmith-only code. A pack is data: job types with duration and price range,
  custom fields, parts catalog template, icons, terms, message templates. Loaded at signup, fully
  editable, several packs can mix. Defined as JSON in the repo
  (`packages/trade-packs/locksmith.json`), validated by zod in CI, loaded to the DB with no app
  release. Tables `trade_packs`, `business_trade_packs`, `field_definitions`; values in
  `custom_fields jsonb` on `jobs`, `customers`, `items`, validated on the server. Filtered and
  summed fields stay real indexed columns; GIN index on `custom_fields`; a popular custom field
  gets a generated column. Terms go through i18n so a pack can rename "Job". Trade-specific
  behavior that data cannot describe becomes an optional module behind a per-business flag.
  V0 ships only the Locksmith pack; Garage Doors comes first in V1.
- App: feature folders, TanStack Query, design tokens in `packages/ui` synced with Figma
  variables, shared components (Card, Chip, BottomSheet, StatTile, CommandBar), dynamic forms.
- Data and ops: money in integer cents, time in UTC shown in business time zone, audit log and
  soft delete, migrations in code, dev/staging/prod, CI on every change, Sentry and structured logs.
- Growth path: pilot one server and one DB; tens of businesses scale the API out plus a read
  replica; hundreds move a busy module (Messaging, Analytics) out; V2 public API and webhooks.

## 8.6 Security, auth, permissions

- **Auth**: email or username + password (API-owned hash, not Supabase, ADR 0013); sign up and
  forgot password prove the email with a one-time code sent by email. Phone + SMS code login is V1
  (Edan, 2026-12-14, ADR 0020). Lockout after 5 wrong passwords, rate limits per phone, name and IP (spec
  2026-12-13-0840-login), CAPTCHA later, not in V0. Edan re-confirms the lockout trade-offs before a
  second business joins (roadmap V1). Techs join only by owner invite (one-time link the owner
  sends from their phone), expires in 7 days.
  1-hour JWT, rotating refresh token, tokens in expo-secure-store. Optional biometric lock, on by
  default for owners. Devices screen with remote sign-out; disabling a tech closes that business
  at once but keeps history (Edan, issue 52: sessions end only if no other active business). V1: second factor for owners (authenticator or passkey).
- **Authorization**: code checks actions, never roles: `can(user, 'job.close', job)`. Roles are
  sets of permissions per business. Three layers: app hides (convenience only), API declares the
  permission per endpoint and denies by default, DB RLS is the last net. CASL shared in
  `packages/shared`, permissions in JWT claims, tests for every rule including cross-tech and
  cross-business denial.

| Action                          | Owner | Partner (V1) | Dispatcher (V2) | Tech                   |
| ------------------------------- | ----- | ------------ | --------------- | ---------------------- |
| Create and assign jobs          | yes   | yes          | yes             | own only (B435)        |
| See jobs                        | all   | all          | all             | own only               |
| Accept, statuses, close         | yes   | yes          | no              | own only               |
| Edit amount after close         | yes   | yes          | no              | no (asks for a fix)    |
| Cancel job                      | yes   | yes          | yes             | no                     |
| See customer details            | yes   | yes          | yes             | only on own active job |
| Edit a customer (B503)          | yes   | no           | no              | no                     |
| Balances and settlements        | yes   | yes          | no              | own only, view         |
| Monthly analytics               | full  | full         | operations only | own only               |
| Export to Excel                 | yes   | yes          | no              | own only               |
| Import from Excel               | yes   | no           | no              | no                     |
| Manage techs and split percents | yes   | no           | no              | no                     |
| Business settings, permissions  | yes   | no           | no              | no                     |

- Customer address and phone are visible to a tech from accept until close, then hidden (Edan,
  issue #206: the stricter rule, no 24 h after close).
- **Tenant isolation**: RLS matches `business_id` to the token claim. API uses a limited DB user,
  not the service role key (that stays for named background jobs, never in the app). Files in
  private buckets under `business_id/`, only via short signed links.
- **Encryption and secrets**: TLS 1.2+, HSTS on web; provider disk encryption; field-level
  encryption for integration tokens (pgsodium or Supabase Vault); minimal phone cache wiped on
  sign-out. Secrets only in Google Secret Manager and EAS Secrets; GitHub Actions uses Workload
  Identity Federation; separate keys per environment; gitleaks in CI; periodic rotation. Verify
  every webhook signature.
- **Audit log**: every sensitive action (amount change, cancel, period close, permission change,
  export, import, new device login) with who, what, when, device, before and after. Append-only,
  even for the owner; shown in an Activity screen.
- **Dev security**: zod on every input, parameterized queries, per-user rate limits, Dependabot,
  required review for RLS and permission changes, location only while in use and only at status
  changes, privacy policy, delete customer data on request (CCPA), email unsubscribe and
  business address on customer emails (CAN-SPAM); SMS consent for A2P 10DLC in V1.
- **Data retention and backups** (full plan in `infrastructure.md`): soft delete with 30-day
  restore; ledger append-only also enforced in the DB; audit log by Postgres triggers on all
  business tables; full business export (Excel and CSV) anytime; Supabase Pro daily backups (7 d)
  plus our own `pg_dump` every 6 hours and nightly photo sync to a locked, versioned GCS bucket in another
  region with a write-only identity; monthly automated restore test. Pilot RPO 6 h, RTO 4 h. PITR
  (~$100/mo) later (B406). Migrations only via CI and PR, a check blocks DROP without
  explicit approval, 2FA and two owners on Supabase, GCP and GitHub.

## 9. Pilot success metrics

Share of jobs in Jovi (target 80%+) · time from job created to accepted · weekly settlement time
(target under 10 minutes) · new Google reviews per month vs before · owner and techs still using
it after 30 days without reminders.

## 10. Open questions

- Biggest daily pain of the pilot owner? Lead sources (phone, Google Ads / LSA, Yelp, lead
  companies)? Auto-import leads in V1?
- Does the owner also do jobs (needs the tech view too)? (Answered 2026-12-25: yes, with no split; F4)
- How and how often is settling done today? Is the percent fixed per tech or per job type? (Answered on #485: both. Order: job, job type, tech, business default; B298)
- WhatsApp Business number? Do customers answer WhatsApp or only SMS?
- Written quote needed, or a receipt at the end is enough?
