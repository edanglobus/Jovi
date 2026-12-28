# Product Roadmap

Feature ids match `reference/product-spec.md`. Each feature gets its own folder in
`agent-os/specs/` before any code is written. V0 acceptance lines: `reference/v0-acceptance.md`.
Build order with dependencies: `backlog.md` (used by the `autopilot` skill).

## V0: Pilot (one business, internal features, no external integrations except customer email)

- F18 First-run onboarding (trade pack, default split, invite techs)
- F1 Create a job (dynamic custom fields per job type, drafts, duplicate warning)
- F2 Job offer and dispatch: push, accept or decline, first wins, direct assign
- F3 Statuses: on the way, arrived, done, with time and GPS point
- F4 Close the job: amount, parts, who paid, payment method, photo
- F5 Automatic split, running balance, weekly settlement (append-only ledger)
- F6 Customer email: receipt link, Google review request, on the way if built (the one integration;
  ADR 0020). Login is email or username + password, no SMS code in V0
- F7 Owner job board; F8 customer history
- F9 Monthly analytics; F10 search and filters; F11 in-app calendar
- F12 History and Excel export
- F15 Offline mode for techs; F17 notification settings and center
- Release basics (Edan 2026-12-22, rows B323-B336): delete my account, Terms and Privacy pages,
  real push, help and feedback, get started checklist and empty screens, light F16 (estimates
  approved by email link, invoice with number and PDF, paid marked by hand). No billing in V0
- Locksmith trade pack only, generic core. Owner web = its own React app
  (`apps/web`, ADR 0016), owner only, sharing contract and tokens through `packages/shared`

## Before the first production release (gate, Edan 2026-12-27)

Production does not open to a real business until every row here is `done` in `backlog.md`:

- **Company accounts**: B881 to B883, every account under a company email first (`company-accounts.md`)
- **Production environment**: B880, start Edan's steps below early
- **Data**: B868 to B873 (review, JSON, how long we keep it, health check, clean start, move the pilot)
- **Speed**: B874 to B876, and the load test B205, never on dev while the pilot runs there
- **UI**: B877 to B879, after the Servlex look is finished (B893 to B921)
- **Safety**: backups B182, B231, B403, B404, and the phone app test B392

The first version sends no texts (Edan, 2026-12-27): email and app notices only, texts stay in V1.

A review writes a report first. Each fix it finds becomes a row with `Prod` in Feature, and
that row is part of this gate. Small things that can wait get a normal row, with the reason.

### Only Edan can do (for B880)

The company accounts have their own list in `company-accounts.md`. Do that one first.

Slowest first. Secrets go straight into the secret store, never in a chat, the repo or an issue.

1. **Final name**: Servlex may still change. A trademark lawyer checks it before the launch
2. **Domain and app id** that follow from the name: the web address, the email sender, and the store
   id, which can't change after the first store release
3. **Company or personal name** and contact address, for the legal pages (#788) and the store accounts
4. **Store accounts**: App Store page and Apple's review; Google Play only if Android is wanted
5. **Costs to approve**: Supabase Pro for production and its spend cap (on = traffic over the plan is
   blocked, off = it is billed), an always-on API server (B876), Resend's paid plan
6. **Keys**: Supabase, Resend, Google Maps, Expo, Sentry, each for production and apart from dev
7. **Approve** the production settings on GitHub and the merge into `main`

## V1: Full daily tool, more businesses

- Customer SMS as a second channel and phone code login (ADR 0020). Start A2P 10DLC registration
  at least 6 weeks before the first text (carrier review takes days to weeks)
- WhatsApp fallback for offers; smart dispatch and auto-dispatch rules
- Advanced calendar (drag, availability, time off); sub-tasks, notes, before/after photos
- F12 Excel import; F13 subscription and billing (Stripe, web only); F14 inventory;
  F16 full (on-screen signature, SMS approval, deposits); price list per job type
- Before the second business joins: Edan re-confirms the login lockout trade-offs
  (spec 2026-12-13-0840-login, shape.md)
- Partner role, second factor for owners; business report PDF; repeat-customer reminders
- Garage Doors trade pack; Ask Jovi (LLM insights, free-text job entry)

## V2: Expansion

- Card payments by link with auto split; advanced inventory (suppliers, purchase orders)
- Dispatcher role; profit analytics, vehicle costs; live tech map
- Job transfer between businesses: the first version moved to the pilot (B661, Edan 2026-12-26)
- Google Calendar sync, QuickBooks export, public API and webhooks; Israel market
