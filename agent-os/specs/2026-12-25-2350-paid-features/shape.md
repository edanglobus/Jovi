# Shape: paid features per business

Asked by Edan on 2026-12-25: "i want that every feature that cost us money will have a flag then we can manage it per user and
add to him if he pay to us". Status: **approved by Edan on 2026-12-25**, with the screens (`design/v4/paid-features`)
and who may open the admin page (ADR 0025). The numbers here are Claude's defaults. They are data, easy to change.

Builds on: "Plans are data, not config" (`global/config.md`), B86, the shared rate limits (B178), the daily email cap (B467),
the maps port (ADR 0019).

## What costs us per use today

Read in the code on 2026-12-25. Prices are public list prices, checked the same day.

| What                               | Where                                            | Cost to us                                                                                                           | Kind                                     |
| ---------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Address search                     | `integrations/maps`                              | $0.005 for the pick and $0.00283 per call while typing, at most 12 paid: $0.02 to $0.04. 10,000 of each a month free | Stops at the limit, the address is typed |
| Google business search             | `integrations/maps` (B295)                       | The same                                                                                                             | Counts as an address search              |
| Texts to customers                 | `integrations/sms`, fake (B30)                   | About $0.013 each in the US with carrier fees                                                                        | Off until turned on, stops at the limit  |
| Emails to customers                | `integrations/email`                             | Free to 100 a day, then $20 a month for 50,000                                                                       | Counted. The daily cap (B467) stays      |
| Photos, logos, PDFs                | `integrations/storage`                           | 100 GB in the Supabase Pro plan, then about $0.02 a GB                                                               | Counted, never stops                     |
| Login and proof codes              | `email`, later `sms`                             | As above                                                                                                             | Ours, no business. Own caps (B42, B414)  |
| Push, PDF, Excel, leaked passwords | `push`, `pdf`, `spreadsheet`, `leaked-passwords` | Nothing per use                                                                                                      | Not a paid feature                       |

One address search costs us more than one text, and it is on for everyone today with only a limit per person per minute.
So the first thing this protects is address search, not texts.

## Rules

**Who has it**

- The business has the feature, and its people get it through the business. Never a flag on a person
- A **plan** says on or off and how many a month. A **change for one business** wins over its plan: on or off, its own number, an
  optional end, and a reason. After the end the plan decides again, by itself, with no job to run
- Every business starts on the plan `early_access`: address search 500 a month, emails and photos on, texts off. All of
  today's businesses are moved there in the same migration, so **nobody loses anything**. 500 is about three times what a
  business with 100 jobs a month uses. Before it ships, the numbers of the last 30 days on dev and the pilot are read, and the limit goes up if one is close
- Solo, Team and Pro exist as hidden plans with no price and no numbers. Prices stay Edan's decision (B86)
- A new paid feature is off for everyone until a plan or a change turns it on

**A feature the business doesn't have is not in the app** (Edan, 2026-12-25)

One rule for every feature with a flag, today's and later ones:

- Not in the plan, or turned off for this business: its buttons, fields, menu rows, settings and notices are **gone** from every
  working screen, for the owner and the techs, phone and web. Not gray, not locked, no "upgrade" there
- The only place that names it is the owner's Plan page, and only while a visible plan has it (see "What people see")
- **The server refuses it too.** A route that is only for a paid feature answers 403 `feature_off`. A route that also does something
  free leaves the paid part out and still works. So an old app, or a call made by hand, gets nothing
- The apps learn it from one list, the keys that are on for this business, sent to every member next to their permissions. No plan, number or
  price is in it. A missing key counts as off. One shared helper reads it, no screen has its own rule
- Turned on or off while the app is open: the screen follows on its next read, and the server already refuses
- What was made with it before stays readable: turning a feature off never hides or deletes a job's photos, messages or files
- **Limit reached and paused are not this.** The business has the feature, so it stays and says what to do instead
- Address search: the field stays, because every job needs an address. Only the suggestions are gone, with no word about it

**One check**

- `take(business, feature, key, units)` in module `billing` is the only place that says yes. It answers `taken`,
  `not_in_plan`, `limit_reached` or `paused`. No other code reads a plan, compares a number or asks for a plan's name
- It runs before the vendor call, in its own short transaction, never around the call
- The apps only show what the API answers. Hiding a feature is comfort, `take` is the lock
- A test lists every folder of `integrations/` as free or with its feature. A new folder with no line fails, so a new cost can't
  come in without a decision

**Counting that stays right**

- Counted **before** the call, in one database function. The month row is raised only where `used + units <= limit`, in one update,
  so its row lock lets two requests at once take the last one only once. Then the day row of all businesses, always in that
  order, so they never deadlock. If the day is full, nothing is counted
- `key` makes a retry free: the event's or email's own key for a text, the session token for an address search. The same key answers what it answered before;
  only a refused address search is asked again, so it works once the limit goes up (B678)
- One session token covers 12 calls, as Google bills. The 13th counts one more, so a token used again and again is not free
- The vendor refused for sure (a 4xx before it accepted): `giveBack(key)`, once, to the month it was taken from. No answer or a time out stays
  counted, because it may have been billed
- A long text counts as the parts the provider bills. Our own texts are written to fit in one
- A month is a UTC calendar month. A changed limit works at once, and what was used stays used
- Usage is ours to steer by, not a bill. If we ever charge per text, the bill comes from the provider's records

**When the limit is reached, a job never stops**

| Feature        | What happens                                                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Address search | No suggestions. The field says to type the street, city and ZIP. New job and Edit job save as they do when Google is down                                                                     |
| Texts          | The customer gets the same message by email. No email: nothing is sent, and the job shows "Tell Kevin you're on the way" with Text and Call from the tech's own phone, which costs us nothing |
| Emails         | As today: receipts, invoices and estimates wait for the next day (B467)                                                                                                                       |
| Photos         | Never refused                                                                                                                                                                                 |

- On the way, Arrived and Close never wait for this check, and never fail because of it. It is asked after the move was saved
- A text that was not sent is not sent later: "on the way" a day late is wrong. Raising the limit sends nothing old
- The check itself fails (database down): address search answers as "maps down"; a text is tried again by the outbox

**What people see**

- **Owner** (`business.manage`): Settings > Plan on the web, Business settings > Plan on the phone. The plan, what was used,
  when it starts again. A notice at 80% and at 100%, each once a month per feature
- **A feature that is not in the plan** shows once, there, with "Available in {plan}" and **Ask us about it**, which opens the
  feedback form (B327) with the subject filled in. Never in the middle of a job, and never as an error
- The plan's name comes from the first visible plan that has the feature. No visible plan has it: the owner doesn't see that it exists
- **Tech**: never a word about plans or limits. Only the "Tell Kevin" card. It is not shown on a job the tech added, because it
  would tell whether the customer is known (B435)
- The phone app shows no price and no link to pay (store rules, `reference/business-model.md`). Check the store rules again before the first plan is made visible
- Paused by us: "Texts are paused for now. Emails still go out.", with no button to ask for more

**The emergency switch**

- Each feature has a switch for everyone, read live on every `take`, so it works on the next call. It needs a reason
- Nobody watches at night, so each feature also has a **number a day for all businesses together**: 2,000 address searches, 1,000 texts. When it is
  reached the feature pauses by itself until midnight UTC and the admins get an email (`SUPPORT_EMAIL` until the first admin exists, B680). At most about $80 and $13 a day
- Pausing emails holds them, it does not drop them. Login codes and "your email was changed" are never paused

## The admin page

At `/admin` in the owner web, a chunk of its own. No link to it anywhere. Four pages: Businesses, Plans, Switches, History.

**Who may open it** (ADR 0025)

- A person in `platform.admins`. Nothing in the app or the API can add one: Edan adds a row by hand in the Supabase SQL editor.
  No email or id of an admin is ever in the repo, which is public
- And a **2-step code** from an authenticator app, at most 12 hours old. A stolen password or email inbox is not enough
- The person sets up the code **before** the row is added. Otherwise whoever stole the password could set up the first code
- Two devices from the start. If both are lost: delete the factor in the Supabase dashboard, after removing the row
- Both are checked on every call, by the API and again by the database function. Anyone else gets 404, also a signed-in owner
- Not a permission key and not in the token: an owner's role can never be edited into an admin

**What it can reach**

- Reads: business name, plan, the owner's name and email, usage, changes. **Never** techs, customers, jobs, addresses, money or files, and
  there is no "log in as"
- Writes: a business's plan, a feature for one business, what a plan gives, the switches
- Each write needs a reason and adds one row to `billing.admin_changes` in the same transaction: who, when, what it was, what it is.
  Append-only for every role. Each write also emails all admins, so a stolen account can't work in silence
- Two admins at once: a save carries what the person saw. Changed since: 409 `changed_since`, and the page shows the new values

## Data (schema `billing`)

| Table               | Holds                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `features`          | key, kind (`stops`, `counts`), cost per use, number a day for all, paused since. Keys equal `paidFeatures` in `@jovi/shared` (test) |
| `plans`             | key, name, visible, order, price a month in cents (null: not set)                                                                   |
| `plan_features`     | plan, feature, on, limit a month (null only for `counts`)                                                                           |
| `business_plans`    | business, plan. No row can be missing: created with the business, in the same transaction                                           |
| `business_features` | business, feature, on, limit a month, ends at. The change for one business                                                          |
| `usage`             | business, feature, month, used                                                                                                      |
| `usage_days`        | feature, day, used. All businesses together                                                                                         |
| `usage_keys`        | business, feature, key, month, units, calls, given back. Deleted after 35 days                                                      |
| `admin_changes`     | who, when, business (null: everyone), what, before, after, reason. Append-only                                                      |

`usage*` are counters like `platform.queue`: no audit trigger, excluded by name. The reason is typed text: never put a customer in it (the
field says so), and it never goes to a log. `platform.admins` holds ids only.

## Contract

| Route                                                     | Access            | Input                                               | Answer                                                         | Errors besides the usual            |
| --------------------------------------------------------- | ----------------- | --------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------- |
| GET `/v1/businesses/{businessId}/plan`                    | `business.manage` |                                                     | plan, features: state, used, limit, starts again, available in |                                     |
| POST `/v1/admin/businesses/search`                        | admin             | `q`, page                                           | name, owner, plan, usage, cost                                 | 403 `second_step_needed`            |
| GET `/v1/admin/businesses/{businessId}`                   | admin             |                                                     | the business, features, changes                                |                                     |
| PUT `/v1/admin/businesses/{businessId}/plan`              | admin             | plan, reason, seen                                  | the business                                                   | 409 `changed_since`                 |
| PUT `/v1/admin/businesses/{businessId}/features/{key}`    | admin             | `plan`, `on` or `off`; limit, ends at, reason, seen | the business                                                   | 409 `changed_since`                 |
| GET, PUT `/v1/admin/plans`, `/v1/admin/plans/{key}`       | admin             | name, visible, price, features, reason, seen        | the plans                                                      | 409 `changed_since`, `limit_needed` |
| GET, PUT `/v1/admin/features`, `/v1/admin/features/{key}` | admin             | paused, number a day, reason, seen                  | the features                                                   | 409 `changed_since`                 |
| GET `/v1/admin/changes`                                   | admin             | page                                                | the changes                                                    |                                     |

Worked out in `b681.md`. The list is a POST because the search can be an owner's email (`http-contract.md`).
`second_step_needed` is answered only to a person in `platform.admins`; everyone else gets 404. The two address routes and the Google
business search answer 403 `feature_off` for not in the plan, and a new code, 503 `address_search_off`, for limit and pause alike (B678). Older apps already treat any
failure there as "keep typing".

## Out of scope

- Prices, what Solo, Team and Pro give, trial, Stripe and read-only after the trial (B86, F13). The webhook will write
  `business_plans` through the same door as the admin page
- Limits on techs or jobs. They cost us nothing per use. They can become features here later if Edan wants them in a plan
- Quo: the owner pays Quo directly, so it needs only on or off
- Charging for extra texts
