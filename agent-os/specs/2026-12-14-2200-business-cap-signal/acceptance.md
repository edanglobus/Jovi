# Acceptance: Show when the token leaves businesses out (B92)

Database lines become pgTAP in `supabase/tests/access_token_hook.sql`; API lines become vitest in
`apps/api/src/platform/http/`.

## Token flag (database)

- [ ] Given a person in 21 live businesses, when the token hook runs, then the token has `businesses_truncated` true and `businesses` holds the 20 oldest memberships
- [ ] Given a person in exactly 20 live businesses, when the hook runs, then the token has no `businesses_truncated` claim
- [ ] Given a person in 20 live businesses and one more disabled membership, when the hook runs, then the token has no `businesses_truncated` claim
- [ ] Given incoming claims or user_metadata that hold `businesses_truncated` true, when a person in one business gets a token, then the token has no `businesses_truncated` claim

## Caller (API)

- [ ] Given a valid token with `businesses_truncated` true, when it is verified, then the caller has businessesTruncated true
- [ ] Given a valid token without the claim, or with a value other than true, when it is verified, then the caller has businessesTruncated false and the same businesses as before

## Log line (API)

- [ ] Given a caller with businessesTruncated true, when they call a /v1 route, then exactly one warn line "token left out businesses" is written with userId and businessCount, and the answer is the same as without the flag
- [ ] Given that warn line, when it is read, then it holds no phone, name, token or business id
- [ ] Given a caller with businessesTruncated false, when they call a /v1 route, then no "token left out businesses" line is written

## Permissions

- [ ] Given a caller with businessesTruncated true, when they touch a record of a business left out of the token, then they get 404 as before (deny by default)
- [ ] Given a caller with businessesTruncated true, when they touch a record of a business in the token, then the permission check answers as before

## Out of scope

- A phone message telling the person some businesses are hidden (lane mobile; follow-up row; the claim is already in the token)
- Product decision for Edan: may a person be in more than 20 businesses at all, and should the cap or the order (oldest first) change (open since B40)
- A `GET /v1/me` route or any contract change
- Alerting on the log line (Cloud Monitoring); the line is searchable
