# Tasks: Push stops when the session ends by itself (B495)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B495, product-spec F17 and 8.6, approved spec `2026-12-23-0009-push-follow-ups`.

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`): `push-sign-up.test.ts` from `acceptance.md`; `isSignedIn` in the shared `setUp`
- [ ] 3. `push-sign-up.ts`: `sessionEnded()`, used by `followSignedInRun`
- [ ] 4. `push-sign-up.ts`: `signUp()` does nothing when nobody is signed in; the hook passes `isSignedIn`
- [ ] 5. Docs: `apps/mobile/AGENTS.md` push line, file comments that say a 401 stops nothing
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
