# Tasks: Web New job gets the phone's missing fields (B366)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests (red): `packages/shared/src/address.test.ts`, and in
      `apps/web/src/features/new-job` `form.test.ts`, `draft-store.test.ts` and
      `new-job-drawer.dom.test.tsx`. The B156 test that lists the drawer's fields gains the four
      new ones; its three cards stay
- [ ] 3. `addressWithNote` in `@jovi/shared`, used by the phone's `toCreateBody` (green; the phone's
      tests pass unchanged)
- [ ] 4. Draft, old drafts and create body in the web `form.ts` (green)
- [ ] 5. The four fields in the drawer and their words in `i18n/en.ts` (green)
- [ ] 6. Update `apps/web/AGENTS.md` (New job) and the `form.ts` header
- [ ] 7. `pnpm verify` green, retro done, PR ready
