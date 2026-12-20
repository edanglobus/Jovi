# Acceptance: Phone message when the token leaves businesses out (B154)

Shared lines become vitest in `packages/shared/src/auth/claims.test.ts`; app lines become vitest
in `apps/mobile/src/features/shell/` (pure TS, `left-out-notice.test.ts`). Traces: B92 spec
(claim and its rule), ADR 0010 (cap of 20), `reference/v0-acceptance.md` ("A tech in two
businesses sees jobs of both in one list"), design N.5.

## Reading the claim (shared)

- [ ] Given a token with `businesses_truncated` true, when the app reads it, then businessesTruncated is true
- [ ] Given a token without the claim, or with a value other than true ("true", 1, false), when the app reads it, then businessesTruncated is false
- [ ] Given a token that is not a readable JWT, when the app reads it, then businessesTruncated is false and nothing throws
- [ ] Given a token with `businesses_truncated` true, when the app reads its businesses, then it gets the same businesses as without the claim

## Notice words (app)

- [ ] Given businessesTruncated true, when Today asks for the notice, then it gets the title "Some businesses are not shown" and the body about jobs missing, both from t()
- [ ] Given businessesTruncated false, when Today asks for the notice, then it gets nothing
- [ ] Given the notice keys, when the app text is checked, then `shell.leftOut.title` and `shell.leftOut.body` exist in en.ts

## Permissions

- [ ] Given an owner or a tech with businessesTruncated true, when Today asks for the notice, then both get it (the claim is per person, not per role)
- [ ] Given businessesTruncated true, when the app reads the businesses, then actions are only those in the token; the notice adds no business and no action (display only; the API answers 404 for left-out businesses, B92)

## Out of scope

- The count in the design body ("Jobs from 2 of them"): the token has no count. Needs a claim and hook change and a product call for Edan (needs-edan)
- Product decision for Edan, open since B40: may a person be in more than 20 businesses, and should the cap or the order (oldest first) change
- A way to switch which 20 businesses load, or a link to the left-out ones
- The notice on the owner web (`apps/web`); other tabs than Today
- Any API, contract or database change
