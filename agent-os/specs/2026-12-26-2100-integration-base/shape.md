# Integration base

What every integration needs, built once, before the first one. No screen and nothing for users here: the first
integration brings that. Proven with two made-up apps in every test run, and tried on two real ones (section 7).

Edan (2026-12-26): "think about a wide integration that will support more apps". So it was checked against accounting
(QuickBooks, Xero), calendars (Google, Outlook, Apple), payments (Stripe), phone and texts (Quo, SMS), WhatsApp
Business, reviews (Google, Yelp) and Zapier. What they need and is costly to add later is here. The rest is under "Later".

## The shape

```
jobs ──event──> outbox ──listener──> queue item per connection ──> use case ──> port of the group ──> vendor adapter
                                                                      │
vendor ──webhook──> /webhooks door ──────> queue item ────────────────┤
                                                                      └──> connections: account, token, settings, links
```

| Piece                       | Lives in                                 | Knows                                                |
| --------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| Accounts, secrets, links    | module `connections`                     | no vendor and no job                                 |
| What to send, when, and why | a module per group, like `calendar-sync` | our jobs through `jobs`' door, the port of its group |
| How a vendor talks          | `integrations/<group>/<vendor>.ts`       | the vendor's API, nothing of ours                    |
| Wiring                      | `app.ts`                                 | everything, decides nothing                          |

- **One port per group, not per vendor.** Google, Outlook and Apple are three adapters of one `CalendarPort`; QuickBooks
  and Xero of one `AccountingPort`. The second app of a group is an adapter and a list entry
- **No engine.** No mapping language, plug-in loader or rules screen: plain typed code per app
- **Alternatives** (for ADR 0027): a bought service that holds the accounts (like Nango or Merge) saves the sign in code, but our
  customers' keys and data would sit with one more company, with a price per connection. Look again at about ten apps

## Rules each integration keeps

1. **Read again, then act.** An event or webhook says something changed; the use case reads the truth and brings the other
   side to it. So order, repeats and delays don't matter
2. **The same item twice makes one thing.** The vendor gets our record id or a send-once key, and the link is saved right
   after. A crash between the two is found by that id on the next try
3. **Messages get lost.** An app that reads from a vendor also compares both sides on a timer. Webhooks only make it fast
4. **What comes in uses the owning module's door** with its normal checks, never a table
5. **One broken vendor or business stops nobody else**

## 1. Job events

Today the listed job events do not exist, and `JobDone` means "send the receipt".

| Event              | When                                                             | Payload (never money, name, phone, note or address) |
| ------------------ | ---------------------------------------------------------------- | --------------------------------------------------- |
| `JobCreated`       | a job is saved                                                   | `{ jobId }`                                         |
| `JobChanged`       | its time, length, address, tech, type, notes or customer changed | `{ jobId, changed: ["time", "tech"] }`              |
| `JobStatusChanged` | its status moved, or it was soft deleted (`to: "deleted"`)       | `{ jobId, from, to }`                               |

- One trigger function on `jobs.jobs` writes them in the same transaction, so no function that changes a job can forget
- Only for a business with a live connection (door `connections.has_live`): a request delivers 5 outbox rows right after its commit, and
  rows nobody listens to would push offers and notices to the back. What was there before is sent on `ConnectionReady`
- A listener also gets the event's id (the outbox row's), so it, and later an outgoing webhook, can tell a repeat
- Names and payloads sit in one typed list. A field is added, never changed or removed
- Names in `architecture.md` that nobody writes are deleted there. A new event comes with its first listener
- `JobDone` becomes `ReceiptAsked` in two releases, so no waiting receipt is lost: the API listens to both names, one
  release later the SQL writes the new one

## 2. One queue item per connection

- An integration's listener only adds queue items (`subscribeQueued`): each connection has its own tries and wait
- The bus runs every listener even when one throws, then throws the first error; all are tried again, as today
- No working connection: the item ends with no vendor call
- **Call limits**: vendors limit calls per account. On "too many calls" the connection's `wait_until` is set, and all its items
  wait for it (`TryLater`), with no lost try

## 3. The list of apps

One entry per app, given to `connections` by `app.ts`: id, name, group, whose account (`business` or `person`), how it
connects (`sign_in`, `key`, `user_and_password`), what it does (`sends`, `reads`, `both`), settings schema, and the plan
feature it needs, if any.

- The API answers the list with each app's state, so the settings screen is drawn from data
- No keys for an app in this environment, or its id in `INTEGRATIONS_OFF`: not in the list, no new connection, and its items wait
- The plan feature is checked with `billing` before connecting (Quo is part of a paid plan, Edan 2026-12-20)

## 4. Module `connections`

`connections.connections`: `id`, `business_id`, `user_id` (null: the whole business), `provider`, `status` (`active`,
`broken`, `disconnected`), `vendor_account_id`, `account_label` (an email or phone number the owner knows it by), `settings`
(jsonb, checked by the app's schema, like which calendar), `scopes`, `sealed_secret`, `secret_version`, `expires_at`, `renewing_until`,
`wait_until` (step 4), `last_ok_at`, `broken_reason`, `connected_by`, times. No grant to people: only functions, never the secret.

- One live row per business, person, app and vendor account: two phone lines are fine. When an app's webhooks come to one shared
  address, its account may be live in one business only, or we could not tell whose a message is
- **Secrets**: AES-256-GCM in the API, key `CONNECTIONS_KEY` in Secret Manager. The business, person, app and vendor account are part of
  the sealing, so a copied value does not open in another row. The key's id is in the sealed value, so a new key can come in while
  the old one still opens. The database and its backups never hold a readable vendor key
- **Sign in** (OAuth with PKCE): `start` saves a single-use attempt, 10 minutes, for this person, business and app. The vendor
  returns to our app, which sends the code to `finish` **as the same logged-in person**, so nobody can be handed another's half-done
  sign in. **Key** or **user and password**: checked with one vendor call before it is saved
- **Use**: `connections.use(id, call)` gives the call a working token. It renews it 5 minutes before the end, one renewal at a
  time, outside any transaction. A new renewal key (QuickBooks) is saved before the new token is used
- **Ready**: `ConnectionReady` is written when it starts to work, also after a repair. The group's module then sends what already exists,
  like next week's jobs
- **Broken**: the vendor says the access is gone (not a time-out). `ConnectionBroken` is written once; the first integration, with its
  screen, turns it into one notice to the holders of `business.manage`, or to the person whose account it is. Connecting again repairs the same row
- **Disconnect**: the secret is deleted first, then the vendor is asked to end it, best effort
- **Someone leaves, a business closes, an account is deleted**: their secrets go in the same transaction, through doors that
  triggers on `identity.memberships` and `identity.businesses` call, so no way of leaving can forget it

`connections.record_links`: `connection_id`, `kind` (`job`, `customer`, `invoice`), `record_id`, `vendor_id`,
`vendor_version`, `sent_hash`, times. Unique by our record and by theirs. It stops doubles, says which entry to update, and
tells our own change coming back from a real one. No customer data in it. It goes with its connection or its erased record.

### API

All under `/v1/businesses/{businessId}`. 404 for a business, app or connection the caller may not see.

| Method and path                         | Input             | Answer                                                                 | Other errors                                                                |
| --------------------------------------- | ----------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /integrations`                     |                   | the apps, each with its connections (status, label, settings, last ok) |                                                                             |
| `POST /integrations/{provider}/start`   |                   | `{ url }`                                                              | 403 `feature_off`, 429                                                      |
| `POST /integrations/{provider}/finish`  | `{ state, code }` | the connection                                                         | 409 `connect_expired`, 409 `already_connected`, 422 `connect_refused`, 503  |
| `POST /integrations/{provider}/connect` | `{ key, user? }`  | the connection                                                         | 403 `feature_off`, 409 `already_connected`, 422 `connect_refused`, 429, 503 |
| `PATCH /connections/{connectionId}`     | `{ settings }`    | the connection                                                         | 422                                                                         |
| `DELETE /connections/{connectionId}`    |                   | 204                                                                    |                                                                             |

A business's connection needs `business.manage`, checked live. A personal one needs an active membership and only its person
sees it. Each change goes to the audit log without the secret or the label.

## 5. Webhook door: `/webhooks/{provider}` and `/webhooks/{provider}/{connectionId}`

In the first, one address gets the messages of all businesses and the vendor's account id inside finds the connection
(QuickBooks, Xero, WhatsApp). The second is for a signing key or secret per account (Quo, Google Calendar).

1. Body at most 1 MB, read raw. Over: 413
2. The app's own check: a signature on the raw body, or a secret in a header where the vendor signs nothing. At most 5 minutes old
   where the time is signed. Wrong, old or unknown connection: the same 401. Unknown app: 404
3. One message may hold many events for many businesses. One transaction: for each, save `(provider, connection, event id)` in
   `platform.webhook_events` and add its queue item. Already there: nothing is added. An account nobody connected: skipped and counted
4. 200 with no body. Database down: 503, so the vendor tries again

- Some vendors test the address first (WhatsApp, Outlook, Xero): an app may bring its own answer (`hello`)
- A queue item holds ids only (1 KB). An event that can't be read again by id is saved by its module in step 3
- `platform.webhook_events` has no content and is kept 30 days. One wide limit per app. Logs: app, event id, result

## 6. One paid check

- The logic of `integrations/maps/counted.ts` becomes one shared `countedCall`; maps uses it
- The SMS port reaches modules only counted, by type: an uncounted text does not compile. Log in codes belong to no business and
  get their own named door. Emails and photos stay in B684 and B687 and use the same helper

## 7. Trial against real apps (Edan, 2026-12-26)

Stripe's test mode and a test Google Calendar, because they differ in everything: key or sign in, signed messages or a secret
in a header, a business's account or a person's, one way or both.

- Thin adapters behind the base's ports, only what the trial needs. No keys in dev, staging or prod, so users never see them
- `pnpm trial` runs the base in a throwaway database against the two test accounts: connect, renew a token, send, send again,
  compare, get a message, disconnect. By hand, from a GitHub workflow with its own `trial` environment for the keys. Not part of CI:
  a vendor's bad day must not stop our work
- Real messages it gets are saved as test samples, with ids and names replaced and signed again with a made-up key, so every CI run uses their true shape
- Not proven by it: Google's notices need a public address with a checked domain. Tried when the first calendar app is hosted
- What it teaches changes the base before anything depends on it. Runs after PR 3 and again after PR 4

## Checked with the vendors' documentation

- Google ends a connection after 7 days while our Google project is in "Testing": publish it first
  (<https://developers.google.com/identity/protocols/oauth2>). Its calendar notices end and must be made again
  (<https://developers.google.com/workspace/calendar/api/guides/push>)
- Quo signs id, time and body with a key per webhook (<https://www.quo.com/docs/2026-03-30/webhooks-signature-validation>)
- QuickBooks signs for the whole app and names the company in each event
  (<https://developer.intuit.com/app/developer/qbo/docs/develop/webhooks/configure-webhooks>)
- Xero allows 60 calls a minute per company and says how long to wait
  (<https://developer.xero.com/documentation/best-practices/api-call-efficiencies/rate-limits/>)
- WhatsApp may put 1,000 updates in one message and repeats for 7 days
  (<https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint>)
- Stripe: check the raw body, skip a repeated event id, answer fast (<https://docs.stripe.com/webhooks>)
- Google reviews need an access request Google approves (<https://developers.google.com/my-business/content/prereqs>).
  For Yelp reviews only partner programs were found

## Later, with the app that needs it

- Import of old records: pages through the queue, a saved place, and a screen to match their records to ours
- Rules for a change on both sides, and the timer that compares and renews notices
- Outgoing webhooks, a public API with keys, Zapier. Needs a guard against addresses inside our own network
- Events for customers, invoices and payments: accounting is their first listener

## Order

Five PRs, each safe alone: the list and `connections`; events and queue; webhook door; record links and call limits; paid
check. ADR 0027 is written with the first.
