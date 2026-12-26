# Tasks: offer page, hand back, canceled job, photo sheets and state cards in v4 (B642)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [ ] 2. Red: tests for every acceptance line; add `tech-job` to the old kit's file check (`shell/old-kit.test.ts`); the missing stand-ins in `test/screen.fake.ts`. Lines of behavior pass already: they guard the move
- [ ] 3. `FullPage`, `CardWords`, `AlertRow` out of the shell's door; offer page, `Message`, `StateView`
- [ ] 4. Hand back (delete `ReasonRow`), canceled job, job page
- [ ] 5. Location views, photo sheet and full photo
- [ ] 6. `OutboxBar`, `HandBackToast`, `OfferCards`, `NextJobCard`
- [ ] 7. Measure the bundle against the base, iOS and Android; look at each page at 320 wide
- [ ] 8. `apps/mobile/AGENTS.md` (one line: `FullPage`), `pnpm verify` green, reviews, PR ready
