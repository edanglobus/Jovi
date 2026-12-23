# Shape: An offer answer tries again after a 403 (B395)

Two small leftovers from the review of #658 (B361, `2026-12-22-1130-offer-push-buttons`). All its
lines stay.

## 1. The retry (phone)

**Why.** The API's gate reads the businesses and actions in the token. A token made before the tech
joined, or before they got `job.accept`, answers 403 (`no_business`, `permission_denied`) for up to
an hour. The phone reads both as gone (`isGoneCode`), so a tech with a live offer is told "This
offer is no longer open".

**What exists.** No call in the phone app retries after a 403 today. Reuse:

- `refreshSession` from the auth door: gets a token with new claims, as Join does (B38). It answers
  nothing and keeps the old token when it fails
- `sessionStore` from the same door: who is signed in now
- `offerFlow` in `tech-job/offer-press.ts`: `accept` and `pass`, for the push and the screen's buttons

**Rule.** One helper in `offer-press.ts`, used by `accept` and `pass` around `call`:

1. Remember who is signed in, then send. Status is not 403: done
2. Refresh once. If it throws, log the error's name and go on
3. Signed out, or another person: send nothing, keep the first result (their screens have changed)
4. More than 30 s since the press or tap: send nothing, answer as no network (`service_unavailable`)
5. Send the same input once more. That result is final

`hooks/use-offer.ts` passes in the refresh, the person and the clock. For a push the 30 s are the
held press's own `sendUntil`, so `take` has to give it out too; for a button on the screen they
start at the tap. supabase-js may itself retry a refresh for about 30 s, which is why step 4 exists.

**Safe to send twice.** Both 403s come from the gate, before the database is asked, so the first
try changed nothing.

**A removed tech** pays one refresh and one call more, then sees the same words as today.

**Not covered: 404.** `assertCan` answers 404 when the token has a business, but not this one. So a
tech in business A who just joined B still sees "no longer open" on B's offer while the token is
old. The same 404 is the normal answer for a canceled offer, so retrying it would refresh on each
one. Join by link refreshes the token on that phone, so this needs a failed refresh or a second phone.

## 2. `causeCode` (API)

`platform/http/errors.ts` logs any text a cause has in `code`. Only log what looks like a code:

- five of `0-9A-Z` (a Postgres SQLSTATE), or
- a capital letter, then up to 39 of `A-Z0-9_` (Node and driver codes)

Anything else is left out, as a missing code is today. The only cause on a 4xx now is a database
error, so nothing real is lost. A shape check can't tell a ZIP from a SQLSTATE; it stops phones,
emails, names as people type them, and sentences.

## Touches

`apps/mobile/src/features/tech-job` (`offer-press.ts`, its test, `hooks/use-offer.ts`),
`apps/api/src/platform/http` (`errors.ts`, `http.test.ts`), `agent-os/standards/global/errors.md`
(one line). No tables, contract, or i18n.
