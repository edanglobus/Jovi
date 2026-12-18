# Tasks: Web job drawer extras from the design (B255)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Contract (shape in `shape.md`): `jobDetailSchema` gets `customer.id` and `openOffers`; red tests (contract,
      route, pgTAP `job_detail.sql`, web `offers.test.ts`, `assign.test.ts`, jobs and customers
      page DOM tests); `pnpm contract`
- [ ] 3. Green DB: migration with `dispatch.open_offers_of` and `create or replace jobs.job_detail`;
      add the new function to `supabase/tests/business_isolation.sql` if it lists it
- [ ] 4. Green API: job detail repo maps `customer.id` and `openOffers`
- [ ] 5. Green web: banner and Resend (`offers.ts`, `use-resend.ts`), timeline offer words,
      Customer Open link and the customers page `customer` search, Choose a tech
      (`assign.ts`, `use-choose-tech.ts`), i18n
- [ ] 6. `apps/web/AGENTS.md` jobs and customers lines updated
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
