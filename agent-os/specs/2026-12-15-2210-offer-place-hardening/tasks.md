# Tasks: Offer place hardening (B209)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards (no route or contract change: 429 `rate_limited`
      is already in `measureOfferDistance`)
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/offer_place_hardening.sql` (cap, reset on
      resend, closed offers, `area` once closed, grants); `business_isolation.sql` and
      `audit_log.sql` lists; `offer_area.sql` lines that expect a closed offer's area; dispatch
      route and `measure-distance` tests for `rate_limited`; `create-job-place.routes.db.test.ts`
- [ ] 3. Green, database: migration `20261215221000_offer_place_hardening.sql` (or later free
      version): `dispatch.offer_measures`, replaced `dispatch.offer_point` and `dispatch.offer_view`
- [ ] 4. Green, API: offers repo answers `rate_limited`, `measure-distance.ts` passes it, route
      answers 429 (keeps the hourly shared limiter in front)
- [ ] 5. Standard `audit-and-delete.md`: list `dispatch.offer_measures` with the signal-like tables
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
