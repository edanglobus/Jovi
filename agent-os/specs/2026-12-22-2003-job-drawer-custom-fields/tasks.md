# Tasks: Custom fields and call link in the job drawer (B370)

Status: approved
Spec approved by: small fixes B366-B370 by the coordinator's go ahead on 2026-12-22 (no design
choice, reversible), as recorded in `../2026-12-22-0900-ux-review/tasks.md`

- [x] 1. Spec: shape, acceptance
- [ ] 2. Red: `packages/shared/src/phone.test.ts` (the `callUrl` test moves here from
      `tech-job/work.test.ts`), `jobs/detail.test.ts` (`customFieldText`; the `contactLine` test moves
      out), `jobs/pages/jobs-page.dom.test.tsx`. Its detail fixtures lack `customFieldList`, which the
      API always sends: add `[]`
- [ ] 3. Green: `callUrl` in `@jovi/shared`, used by the phone app
- [ ] 4. Green: Job card and call link in the drawer
- [ ] 5. `apps/web/AGENTS.md`; look at the drawer in a real browser (long value, no name)
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
