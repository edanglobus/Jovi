# Tasks: Owner cancels a job from Today on the phone (B220)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to product-spec F1, F7 and 8.6, v0-acceptance, the B108 and
B66 specs and the approved designs (owner-companion-today-and-dispatch Job actions, job-flow
Cancel job, and their states, 2026-12-13). No API or database change. Web and the tech's
canceled view have no design and are out of scope.

- [x] 1. Spec: shape, acceptance, standards (phone only, no contract change)
- [x] 2. Red (`test-writer`): `apps/mobile/src/features/board/cancel.test.ts`
- [x] 3. Green: `board/cancel.ts`, `hooks/use-cancel-job.ts`, `JobActionsSheet`,
      `CancelJobSheet`, tappable rows in `BoardJobRow`, i18n keys
- [x] 4. `pnpm verify` green, reviews (`code-reviewer`, `security-reviewer`), PR ready
- [ ] 5. Retro (run)
