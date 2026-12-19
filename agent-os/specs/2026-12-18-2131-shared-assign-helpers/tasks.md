# Tasks: Shared assign helpers for web calendar and job drawer (B263)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; refactor from PR 390 review) on 2026-12-18

Approval note: refactor only; every line keeps the behavior of the approved B147, B228 and B255
specs. No product decision, no API or table change.

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red (`test-writer`): `features/ui/assign.test.ts` (A2 to A9), one door test each in
      `features/calendar/assign.test.ts` (A10) and `features/jobs/assign.test.ts` (A11)
- [x] 3. Green: add `features/ui/assign.ts`, export it from `features/ui/index.ts`; calendar and
      jobs `assign.ts` (and `calendar.ts` `timeLabel`) re-export or wrap it; both hooks use
      `failureView`; drop the "sharing is a follow-up" note
- [x] 4. Docs: `apps/web/AGENTS.md` calendar and jobs lines name the shared helpers in `features/ui`
- [ ] 5. `pnpm verify` green (A1, A12), reviews, retro, PR ready
