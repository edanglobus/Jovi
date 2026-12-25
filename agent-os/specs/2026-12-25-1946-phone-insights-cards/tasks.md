# Tasks: phone Insights, unpaid money and estimates (B593)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec, slice derived by autopilot on 2026-12-25)

- [x] 1. Spec, app size today (no contract change, no table)
- [x] 2. Red: `features/insights/money-to-act-on.test.ts` (the read and the card), the changed line in `insights.test.ts`,
      `insightTexts` in both apps, and `scripts/phone-api-docs.test.mjs` (a new file: #924 changes `phone-size-cuts.test.mjs`)
- [x] 3. The words move to `packages/shared/src/insights/texts.ts`; the web's tests pass unchanged
- [x] 4. `contract/openapi` left out in `apps/mobile/metro.config.js` (came with #929; only the test is ours)
- [x] 5. `money-to-act-on.ts`, `useInsights`, `OwnerCards`
- [x] 6. Measure both platforms against the base again: 3.7 KB bigger, as #929 took the cut. Numbers in `shape.md`
- [x] 7. Look at it beside the picture, at 393 and at 320 with large text
- [ ] 8. `apps/mobile/AGENTS.md` (Insights); `pnpm verify` green, reviews, retro
