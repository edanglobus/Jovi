# Shape: tests for two B130 lines (B313)

Backlog B313 (F18). Needs B130 (login without SMS, ADR 0020) and B38 (invite by share sheet), both done.

## What

Two lines of the approved B130 spec (`2026-12-15-0510-login-without-sms/acceptance.md`) have no
test yet:

1. "Given `POST /v1/invites`, when it answers, then the API sends no SMS and no email"
2. "Given a tech of business B, when they create business A with the same login, then they own A
   and stay a tech in B (Edan, #210)"

This item adds the tests only. No route, contract, migration or app change.

## Code today (read 2026-12-21)

- `application/invites.ts` `createInvite` has only `invites`, `newToken`, `hashToken` as deps: no
  SMS or email port reaches it. `app.ts` builds `sms` and `email` (fakes in tests) for other
  modules, so a route test can pass its own fakes and check both stay empty
- `identity.create_business` (latest in `20261219183100_contact_phone_only.sql`) adds a business,
  its owner and technician roles and one owner membership for the caller. It never reads or
  changes the caller's other memberships. The 5-owned cap counts owner rows only
- The token hook gives actions per business (`access_token_hook.sql` already has "Max owns A and
  is a tech in C" from fixtures, not from `create_business`)
- `owner_onboarding.sql` checks "a tech in 5 businesses who owns none creates one": only the
  outcome `created`, not that they own it and stay a tech

So the existing code meets both lines. If a test fails when written, that is a bug and the item
needs a build phase.

## Where each line is proven

| B130 line | Test                                                                              | Kind                                                                                                |
| --------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1         | `invites.routes.test.ts`, new `describe("POST /v1/invites sends nothing (B130)")` | route, fake DB, fake SMS and email                                                                  |
| 1         | `identity.routes.db.test.ts`, new describe                                        | route on the real DB: no outbox, queue, notification or code rows                                   |
| 2         | `supabase/tests/invite_and_own_business.sql` (new pgTAP file)                     | DB: memberships and roles after `create_business`                                                   |
| 2         | `identity.routes.db.test.ts`, same new describe                                   | route on the real DB: join by invite, `POST /v1/businesses`, next token and `GET /v1/me/businesses` |

The DB decides ownership and roles, so line 2 has a pgTAP test and a real-DB route test. Line 1 is
decided in the API (no port wired), so the fake-DB route test is the main proof; the real-DB test
checks nothing is queued for later sending either.

## Touches

`apps/api/src/modules/identity` (tests only), `supabase/tests/invite_and_own_business.sql` (new).
No table changes.
