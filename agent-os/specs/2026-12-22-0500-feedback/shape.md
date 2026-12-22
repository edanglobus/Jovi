# Shape: Help and feedback API (B327)

## Scope

Any member of a business (owner or tech) sends feedback from the help screen
(phone Me > Help, web Settings > Help, built in B328). The API checks it, saves it for the
business with RLS, limits how often it can be sent, and emails it to Jovi support
(`SUPPORT_EMAIL`) through the email port. `SUPPORT_EMAIL` joins the API config schema,
`.env.example` and Terraform.

Sources: backlog B327 ("feedback (text, screen, app version, device) saved with business_id and
RLS, rate limited, emailed to SUPPORT_EMAIL through the email port; SUPPORT_EMAIL in the config
schema"), roadmap V0 "Release basics (Edan 2026-12-22): ... help and feedback", design
`design/v4/v0-release` (`phone-help`, `web-help`: "Send feedback", app version; screens are
B328). Builds on B123 (email port, ADR 0020), B76 (event outbox), B178 (shared rate limits),
B40 (`assertMember`).

## Flow

```
Help screen -> POST /v1/businesses/{b}/feedback {text, screen, appVersion, device}
              (Idempotency-Key)
  -> assertMember (token) -> support.sender_is_member (live) -> Idempotency-Key check (a retry
     answers the first 201 and spends no count) -> rate limits (person 5 per hour, business 30
     per day) -> support.send_feedback (definer: caller is a live member; saves the row and writes
     FeedbackSent {feedbackId} with platform.add_event, one transaction) -> 201 {feedback}
  -> after commit: outbox -> support listener -> support.feedback_email(id) (asSystem)
     -> email port: to SUPPORT_EMAIL, idempotency key feedback-<id>
```

The request never waits for the email: an email provider that is down does not fail the send;
the outbox retries it.

## Contract (written first, `packages/shared/src/contract/support.ts`, exported from `@jovi/shared`)

Written in the spec commit, **not yet** in `apiRoutes`: `test-writer` spreads `supportRoutes`
into `apiRoutes`, runs `pnpm contract` and stages `apps/api/openapi.yaml` with the red tests.

| Method | Path                                   | Id             | Access                       | Answer                                |
| ------ | -------------------------------------- | -------------- | ---------------------------- | ------------------------------------- |
| POST   | `/v1/businesses/{businessId}/feedback` | `sendFeedback` | `signed_in` + `assertMember` | 201 `{ feedback: { id, createdAt } }` |

- Idempotent (`Idempotency-Key`): the help screen may retry on a bad network; a retry answers
  the first answer, one row, one email
- Body `feedbackInputSchema`: `text` trimmed, 1 to 2000 characters, new lines and tabs allowed,
  no other control characters (C0, DEL, C1 U+0080 to U+009F); `screen` 1 to 100, `device` 1 to
  120, no control characters;
  `appVersion` 1 to 40, letters, digits, `.`, `+`, `-`. Limits in `feedbackLimits` so B328
  checks the same numbers
- Errors: 400 `validation_failed`, 404 `not_found` (not a member of the business), 429
  `rate_limited` with `Retry-After`; `errorsOf` adds the common ones (401, 403, 413, 500, 503)
- Why `signed_in`, not a permission key: feedback is the person's own record and every role may
  send it; no action key fits, and adding one every role holds would be a key that checks
  nothing. Same rule as notifications (B21): `assertMember` plus a definer function that checks
  `platform.my_business_ids()` live. `standards/api/http-contract.md` lists this case

## Database (`supabase/migrations/<ts>_feedback.sql`, pgTAP `supabase/tests/feedback.sql`)

New schema `support` (one schema per module).

- Table `support.feedback`: `id uuid pk` (uuidv7), `business_id` (fk `identity.businesses`, RLS),
  `user_id` (the sender), `text`, `screen`, `app_version`, `device`, `created_at`
  (`timestamptz`, UTC). Checks repeat the contract lengths. Index `(business_id, created_at)`.
  Insert-only, like `messaging.receipt_sends`: no `updated_at` or `deleted_at`, no role may
  update or delete it. One exception: the erase (`identity.erase_member_data`, run by owner erase
  B232 and Delete my account B323) sets the person's `text` and `device` to `Removed` in that
  business and keeps the row (default while needs-edan #624 is open). Migration
  `<ts>_feedback_erase.sql`, after B323's `20261222130000`
- RLS on. Select: only the sender's own rows in a business they are in now. No insert, update or
  delete policy: writes only through the definer function. No table grant to `jovi_api` (it
  runs functions only, ADR 0014)
- `support.sender_is_member(business) returns boolean`: definer, `jovi_api` only, the caller is
  in `platform.my_business_ids()` now. The API asks it before the key and the rate limits, so a
  removed person spends no business count
- `support.send_feedback(business, text, screen, app_version, device) returns (id, created_at)`:
  definer, `jovi_api` only, refuses a caller not in `platform.my_business_ids()` (the route maps
  it to 404), saves the row and calls `platform.add_event(business, 'FeedbackSent', now(),
{feedbackId})` in the same transaction
- `support.feedback_email(feedback uuid)`: definer, run as the system by the listener, answers
  business name (`identity.business_name`), sender name (`identity.member_name`, null when
  gone), screen, app version, device, text, created at, ids. Granted to `jovi_api` only
- Audit trigger `audit.capture_change` on `support.feedback` (every table has one), with its
  `audit.columns` rows; `text` and `device` are personal. `business_isolation.sql` checks every
  app schema (business_id, RLS on, grants) and lists the three `jovi_api` functions
- Migration version: unique and after the newest on `pre-develop` and in open PRs (#618, #620)
  at build time

## Rate limits (`platform/rate-limit`, `rateLimits.take` with two checks, all or nothing)

| Name                    | Key         | Limit | Window |
| ----------------------- | ----------- | ----- | ------ |
| `feedback_per_user`     | user id     | 5     | 1 hour |
| `feedback_per_business` | business id | 30    | 1 day  |

Technical defaults, not product rules (a pilot business has 3 to 4 people; nobody sends 5
messages an hour by hand; a stuck retry loop or a stolen token can't flood the support inbox).
Constants in the support module with a one-line why. The broad per-minute caps (B178) still run
first.

## Email (support module listener, email port)

- To `SUPPORT_EMAIL`. Subject `Jovi feedback: <business name>`, one line: each run of control
  characters (CR, LF too) in the name becomes one space, as the subject is a header. Text part only (the feedback is
  the person's raw words: no html, so nothing they type becomes markup). No unsubscribe
  headers: it goes to our own inbox, not a customer
- Body lines: business name and id, sender name and person id, screen, app version, device,
  sent at (UTC ISO), feedback id, a blank line, then the text
- `idempotencyKey: feedback-<id>`: the outbox may deliver twice; the provider sends once
- Provider `unavailable` or a database error: throw, the outbox retries. `rejected` or
  `not_allowed`: logged as an error and reported, not retried (`notRetriedReason`, moved from
  messaging to `platform/email-failure.ts` so both modules share it)
- `SUPPORT_EMAIL` not set (only possible with the fake provider): the email is skipped and
  logged with reason `support_email_not_set`; the feedback is still saved
- Logs carry ids and reasons only: never the text, screen, device, the support address or names

## Config

- `SUPPORT_EMAIL`: `optionalEnv(z.email())` in `apps/api/src/platform/config.ts`, one plain
  address (no name part: it is a To address). Required with `EMAIL_PROVIDER=resend` (the same
  cross-field check as `EMAIL_FROM`). `configSummary` adds `supportEmail: boolean`
- `.env.example`: `SUPPORT_EMAIL=` empty, with a short comment (fake: feedback saved, no email)
- Terraform (`config.md`: schema + `.env.example` + Terraform in one PR): `SUPPORT_EMAIL =
var.api.support_email` in `stack/main.tf`, `support_email = optional(string, "")` in
  `stack/variables.tf`. Not a secret. The real address per env is set when B129 turns Resend on
  (needs-edan: which address)

## Module (`apps/api/src/modules/support`, new)

- `architecture.md` Modules table: `support | feedback (help screen) | FeedbackSent (outbox,
own listener)`; `support` added to commitlint `scope-enum`
- Layout per `standards/api/modules.md`: `application/send-feedback.ts`, `application/
email-feedback.ts`, `ports.ts`; `adapters/http/support.routes.ts` (`mountSupportRoutes`),
  `adapters/db/support.repo.ts`; `index.ts` with `createSupportModule(deps)` and the listener.
  Wired in `app.ts` with the email sender `app.ts` already makes (no second sender)

## Decisions (autopilot, small and reversible)

- Own module `support`, not messaging: messaging is notifications and customer email; feedback
  is a new record with its own table. It may move into messaging later with no API change
- Email after commit through the outbox, not in the request: the send never fails because the
  provider is down, and retries are free (B76)
- No read, list or delete route: support reads its inbox; the B328 screen only sends
- The person's login email is not put in the email (see Out of scope)

## Touches

`packages/shared/src/contract/support.ts`, `packages/shared/src/contract/routes.ts`,
`packages/shared/src/index.ts`, `apps/api/src/modules/support` (new), `apps/api/src/app.ts`,
`apps/api/src/platform/config.ts`, `.env.example`, `infra/terraform/stack`,
`supabase/migrations`, `supabase/tests`, `agent-os/product/architecture.md`,
`commitlint.config.mjs`, `agent-os/standards/api/http-contract.md`; table `support.feedback`
(new), schema `support` (new).

## Out of scope

See `acceptance.md`.
