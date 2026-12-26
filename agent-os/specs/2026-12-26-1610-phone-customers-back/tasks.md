# Tasks: customers who come back, on the phone (B465, phone half)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec, slice derived by autopilot on 2026-12-26)

- [x] 1. Spec (no contract change, no table)
- [x] 2. Red: `customers-back.test.ts` (row, both pages, states, permissions), the changed lines in `insights.test.ts` and
      `money-to-act-on.test.ts`, `returning-customers.test.ts` in `@jovi/shared`, the number in the phone's `ColumnChart`
- [x] 3. `@jovi/shared`: `returningCustomerWords` and its words; the web uses them, its tests unchanged
- [x] 4. `@jovi/ui`: `number` in the phone's stacked `ColumnChart`, with a story
- [x] 5. `customers-back.ts`, the hook, `canSeeCustomers`, the row on Insights
- [x] 6. The two pages and their routes
- [ ] 7. Measure both platforms against the base, numbers in `shape.md`
- [ ] 8. Look at both pages and the row beside the pictures, at 393 and at 320 with large text
- [x] 9. `apps/mobile/AGENTS.md` (Insights), `design/v4/insights/README.md` if a rule changed
- [ ] 10. `pnpm verify` green, retro, reviewers (code, spec, security), PR ready
