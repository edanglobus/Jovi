# Tasks: Accept and Can't buttons on the job offer push (B361)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Every acceptance line names its source. The one product decision (Android buttons against sure
delivery) is in Out of scope. The 30 s limit and one press per notification are small, reversible
choices that keep "never kept for later" (F15) and "exactly one wins" (F2).

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`), API: `integrations/push/expo.test.ts` (`categoryId`, new `data`; the B73 exact `data` line changes with this spec), `modules/messaging/application/send.test.ts` (`businessId`)
- [ ] 3. Red, phone: `notifications/offer-press.test.ts`, `notifications/push-sign-up.test.ts` (buttons), `tech-job/offer-press.test.ts`, `tech-job/offer.test.ts`; fake device gets the new port calls
- [ ] 4. `@jovi/shared`: `offerPushCategory`, `offerPushActions`
- [ ] 5. API: `PushMessage` and `PushPort` `businessId`, `expo.ts` payload
- [ ] 6. Phone port, adapter and fake: buttons, responses, dismiss; labels in `i18n/en.ts`
- [ ] 7. `notifications/offer-press.ts`: read, once, in front, 30 s, session and person checks
- [ ] 8. `tech-job`: hold and take the press, `useOffer` sends it, offer screen states
- [ ] 9. Hook in `app/_layout.tsx`; one rule line in `apps/mobile/AGENTS.md`
- [ ] 10. `pnpm verify` green, reviews (`security-reviewer` too), retro, PR ready
