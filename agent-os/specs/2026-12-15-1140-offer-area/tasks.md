# Tasks: Offer area and distance (B62)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; backlog B62, product-spec F2 and F1, v0-acceptance F2, ADR 0019, approved design job-offer 2026-12-13) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards; contract `measureOfferDistance` and
      `phonePointSchema` in `contract/dispatch.ts`, exported, not in `dispatchRoutes` yet
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/offer_area.sql` (table, RLS, grants,
      `save_place`, `offer_view` area, `offer_point`, erase); maps adapter tests; jobs create and
      edit route tests with `place`; dispatch `getOffer` area and `measureOfferDistance` route
      tests; `distance.test.ts`; mobile `offer.test.ts` (meta line). Add the route to
      `dispatchRoutes`, `pnpm contract`, stage `openapi.yaml`
- [ ] 3. Green, database: migration (timestamp after `20261215110000`) with `jobs.job_places`,
      `jobs.save_place`, `jobs.offer_place`, `dispatch.offer_point`, replaced
      `dispatch.offer_view` and `jobs.erase_customer_details`; `business_isolation.sql` lists
- [ ] 4. Green, shared: `resolvedAddressSchema` city and postalCode, `addressPlaceSchema`,
      `place` on `createJob` and `editJob`, `area` on `offerViewSchema`
- [ ] 5. Green, maps: `PlaceAddress` city and postalCode, Google field mask and components, fake
- [ ] 6. Green, API: jobs create and edit save the place; dispatch `area`, `distance.ts`,
      `measure-distance.ts`, route
- [ ] 7. Mobile: `offer.ts` (`area`, `miles`, `offerMeta`), `hooks/use-offer-distance.ts`,
      `OfferScreen.tsx` meta line, i18n `techJob.offerMiles`
- [ ] 8. Glossary row "Area" (city, else ZIP, shown before accepting)
- [ ] 9. `pnpm verify` green, reviews, retro, PR ready
