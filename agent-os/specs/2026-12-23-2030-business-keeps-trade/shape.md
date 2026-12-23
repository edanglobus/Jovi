# Shape: the business keeps its trade and "I work alone" (B537)

Backlog B537 (#817), the follow-up B472 left open ("Autopilot defaults" in
`../2026-12-23-1430-web-setup-last-steps/shape.md`). Parent spec, approved by Edan on 2026-12-22:
`../2026-12-22-2340-setup-and-business-settings`. Also changes `../2026-12-22-1329-get-started`.
Pictures: `design/v4/onboarding/web-setup-4-techs-and-share.png`, `web-setup-ready.png`,
`design/v4/v0-release/web-today-get-started.png`. No new screen, no new words.

Today: the trade is only in the tab that picked it, "I work alone" only in Ready's address, and Get started
asks every owner to invite a tech and to settle up with one.

## The two answers

| Column on `identity.businesses` | Values                | Null                              |
| ------------------------------- | --------------------- | --------------------------------- |
| `trade text`                    | a key of a trade pack | not known: businesses before this |
| `works_alone boolean`           | true, false           | not answered: same                |

- Nothing is filled in for existing businesses, and null behaves as today everywhere
- **Trade**: saved by `createBusiness` in the same insert, for every client (it already sends `tradePack`). The first
  one stays, as the pack does (B471): a retry with another trade loads the saved trade's pack. The one exception is
  also as today: after `other` there is nothing to mix with, so the new pack loads and the trade becomes it. A
  retry on a business with no trade keeps it null and loads the pack it was sent
- **Works alone**: what the owner last said in step 4. Nothing else writes it: an invite does not, nor a tech who joins.
  It changes no share, split, invite or right

## Contract (written, `packages/shared/src/contract/`)

No new route. All of it is optional, so an app from before reads and sends what it did.

| Route                                          | Access            | Change                                                                        |
| ---------------------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| `POST /v1/businesses`                          | `signed_in`       | Same input and answer. The trade is now kept                                  |
| `GET /v1/businesses/{businessId}`              | `business.manage` | Answer gains `trade?` and `worksAlone?`, left out when null                   |
| `PATCH /v1/businesses/{businessId}`            | `business.manage` | Body gains `worksAlone?` (a boolean, no null). Same answer as GET. No `trade` |
| `GET /v1/get-started?businessId=&steps=needed` | `business.manage` | `steps` is new and optional; the answer has 1 to 5 steps                      |

- Errors stay as they are: 400 `validation_failed` (also for another `steps` value, or `worksAlone` that is no boolean), 403
  `permission_denied`, 404 `not_found`
- `reads` on GET and PATCH: a trade this app does not know reads as left out, so a later trade breaks no older app
- **Why `steps=needed`**: apps from before check for exactly 5 steps, and fewer fails their whole answer. Without
  it the answer is always all 5, as today. Hide and confirm setup keep answering all 5: no screen draws from them

## Get started for an owner who works alone

`needed` leaves out the two steps about techs, `invite_tech` and `settle_up` (`getStartedTechStepKeys`), while
`works_alone` is true and `invite_tech` is not done. Then `doneCount`, `allDone` and `show` count only the 3 left, so the
card can be finished ("1 of 3 done", "Step 2").

**Once they invite a tech** (an invite was ever made, or a tech was ever a member; the signal of today): all 5 steps are back,
Invite a tech ticked and Settle up open. A card that was finished shows again until the first settle-up or Hide. A
hidden card stays hidden. Saying "I have techs" in step 4 later brings all 5 back too.

The apps decide nothing: web and phone ask with `steps=needed` and draw what comes.

## Web

- **Step 4** starts on the saved answer (null: "I have techs", as today); a choice made in this visit wins (`kept.ts`). It
  now also reads the business; when that fails: the same error state. Continue, one after the other:
  1. With techs: `setBusinessSplit`. Alone: nothing (as today)
  2. New: `updateBusinessDetails { worksAlone }`, only when it is not what is saved, and always after a failed try (it may
     have been saved)
  3. `confirmGetStartedSetup`, as today

  A failed 1 or 2 keeps the page and what was picked, with the same line, and sends nothing after it
- **Ready** reads both from the API. Trade shows whenever it is known, also after a reload or on another device; not known: no
  row. `worksAlone` true: no Tech share, no Invited row, and neither is read. The picture shows the 3 steps
- `alone` leaves Ready's address; an old link with it opens the same page. `trade` leaves `kept.ts`
- **Get started** on Today asks with `steps=needed`. No other change

## Phone

One query value (`steps=needed`) in its Get started read. No new logic, words or look: the card already draws the
steps it gets.

## Database (additive)

- `20261224030000_business_setup_answers.sql`: the two nullable columns; a named check on `trade` (`^[a-z][a-z_]{0,39}$`,
  `not valid`; the API holds the list, so a new trade needs no migration); `audit.columns` rows, not personal
- `20261224030100_validate_business_trade.sql`: validates the check
- RLS, grants and the audit trigger are the table's own; nothing new is granted on it
- `identity.create_business` gains `new_trade text default null`, its answer gains `trade` (inside the API only).
  `identity.update_business` gains `new_works_alone boolean default null` (null keeps it). Both are dropped and made
  again with the same grants in one transaction; the defaults keep the running version's calls working
- `identity.business_details_json` gains both. `messaging.email_context` reads named fields from it: no change
- `identity.get_started_signals` gains `works_alone` (granted to no one, as now)
- New `analytics.get_started_needed(business uuid)`: takes the answer of `analytics.get_started` (its live checks and
  errors too) and leaves the two steps out. Granted to `jovi_api` only. The old function stays as it is

The numbers leave room for the open PRs #847 (`20261224010000`) and #848 (`20261224020000`).

## Decided by autopilot (small, Edan can change)

- Settle up is left out too: with no tech there is no one to settle with, and the card could never be finished
- A finished card comes back once the first tech is invited; Hide is one press
- An invite does not change the saved answer. So Ready, opened again by its address, still shows an owner who said
  "alone" with no share and no invites, as B472's lines say
- Step 4 waits for the answer to be saved (unlike the confirm): losing it silently is the bug this item fixes
- Settings gets no row for either: no design has one. The trade can't be changed later (parent spec, out of scope)

## Existing tests that change

| File                                                                                                                                      | Change                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `setup/setup-ready.dom.test.tsx`                                                                                                          | After a reload the Trade row stays (B472 said it goes)                                                       |
| `setup/setup-techs.dom.test.tsx`                                                                                                          | The writes gain `updateBusinessDetails`; Ready's address has no `alone`; Continue starts on the saved answer |
| `setup/setup-steps.test.ts`                                                                                                               | `setupReadySearch` drops `alone`                                                                             |
| `apps/web/test/setup-pages.fake.tsx`                                                                                                      | The fake business keeps `trade` and `worksAlone`                                                             |
| `dashboard/get-started.dom.test.tsx`, `board/get-started.test.ts`                                                                         | The read's query has `steps`                                                                                 |
| `businesses.repo.test.ts`, `business-details.repo.test.ts`, `business-details.routes.test.ts`                                             | One more SQL parameter                                                                                       |
| `supabase/tests`: `business_details.sql`, `owner_onboarding.sql`, `business_isolation.sql`, `google_review_link.sql`, `settle_up_day.sql` | New signatures, the new function                                                                             |
| `identity.routes.test.ts`, `create-business.test.ts`, `business-places.routes.test.ts`                                                    | The fake database's answer has the trade (and `works_alone`)                                                 |
| `identity.routes.db.test.ts`                                                                                                              | The details answer the trade it was created with                                                             |
| `own-jobs.routes.db.test.ts`                                                                                                              | The business from before is made by the call of that time, on the database of that time                      |

## Touches

`packages/shared/src/contract` (`identity.ts`, `analytics.ts`), `apps/api/src/modules/identity`,
`apps/api/src/modules/analytics`, `apps/web/src/features/setup`, `apps/web/src/features/dashboard`, `apps/web/test`,
`apps/mobile/src/features/board` (one query value), `apps/web/AGENTS.md`, `supabase/AGENTS.md`, `supabase/migrations`,
`supabase/tests`. Table: `identity.businesses`.
