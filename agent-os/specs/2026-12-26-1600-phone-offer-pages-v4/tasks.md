# Tasks: offer page, hand back, canceled job, photo sheets and state cards in v4 (B642)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [x] 2. Red: tests for every acceptance line; add `tech-job` to the old kit's file check (`shell/old-kit.test.ts`); the missing stand-ins in `test/screen.fake.ts`. Lines of behavior pass already: they guard the move
- [x] 3. `FullPage`, `CardWords`, `AlertRow` out of the shell's door; offer page, `Message`, `StateView`
- [x] 4. Hand back (delete `ReasonRow`), canceled job, job page
- [x] 5. Location views, photo sheet and full photo
- [x] 6. `OutboxBar`, `HandBackToast`, `OfferCards`, `NextJobCard`
- [ ] 7. Measure the bundle against the base, iOS and Android; look at each page at 320 wide
  - Measured 2026-12-26: iOS 5,026,860 -> 5,021,388 bytes, Android 5,031,100 -> 5,025,688 (JS). Looked at once at 390 wide
    in a throwaway Storybook; 320 wide and large text not yet
- [ ] 8. `apps/mobile/AGENTS.md` (one line: `FullPage`), `pnpm verify` green, reviews, PR ready
