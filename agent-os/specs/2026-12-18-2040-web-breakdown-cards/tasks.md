# Tasks: Web monthly breakdown cards (B247)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Every acceptance line traces to the approved design `212:10779` (2026-12-18), Edan's #283 answer,
product spec F9 or the B192 answer.

- [x] 1. Save spec documentation (no contract change: web only)
- [ ] 2. Failing tests (red): `breakdowns.test.ts` (payment, lead source, weekday, hour rows and subtitles), `insights-breakdowns.test.tsx` / `.dom.test.tsx` (order, states, long content, tech scope)
- [ ] 3. `breakdowns.ts`: `paymentRows`, `leadSourceRows`, `weekdayCard`, `hourCard`; words in `src/i18n/en.ts`
- [ ] 4. Components `PaymentMethodCard`, `LeadSourceCard`, `WeekdayCard`, `HourCard` on `BreakdownCard`; a shared column chart if two cards need it; add to `BreakdownCards`
- [ ] 5. `pnpm verify` green, reviewers (code, spec, security), retro, PR ready
