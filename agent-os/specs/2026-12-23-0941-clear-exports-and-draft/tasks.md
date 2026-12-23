# Tasks: Exported files and the New job draft leave the phone (B489)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B489, product-spec 8.6 and F12, v0-acceptance F1.

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `shell/share-device.test.ts`, `new-job/draft-store.test.ts`, one wiring test per export hook. Existing tests keep their checks
- [x] 3. Shell: exports folder, device bound to the person, removal after sharing, on leaving and at app start; the account wipe covers it
- [x] 4. The four export hooks use the bound device
- [x] 5. New job: draft index, wipes, no save after leaving; the root layout loads it
- [x] 6. Docs: `apps/mobile/AGENTS.md` (files and drafts lines)
- [ ] 7. Close
  - [x] `pnpm verify` green
  - [x] AI review findings fixed
  - [x] Retro: learnings in the PR body
  - [ ] Last review of the fixes, merge
