# Tasks: New job drawer on web (B156, W3b)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to v0-acceptance F1 and F2, product spec F1, Edan's answer on
#183 (drawer), the approved web designs `new-job` and `04-new-job` (2026-12-13), and the phone
specs B12, B79, B81, B82, B207. No API, contract or database change. Pick techs and Assign
directly wait for a web design (Out of scope).

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red: `form.test.ts`, `when.test.ts`, `dispatch.test.ts`, `draft-store.test.ts`,
      `new-job-drawer.dom.test.tsx`, shell button test
- [x] 3. Green, logic: `form.ts`, `when.ts`, `dispatch.ts`, `draft-store.ts`, `api.ts`
- [x] 4. Green, UI: `NewJobDrawer` and parts, `use-new-job.ts`, sidebar button, `useUserId`, i18n
- [ ] 5. `apps/web/AGENTS.md` new-job line; `pnpm verify` green, reviews, retro, PR ready
