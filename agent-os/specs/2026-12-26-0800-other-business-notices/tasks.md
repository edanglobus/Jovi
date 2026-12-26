# Tasks: a notice of another business opens its job on the web (B708)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [x] 2. Red: `apps/web/src/features/shell/other-business-notices.dom.test.tsx` (row, panel, address, permissions; on
      `test/jobs-page.fake.tsx`), and a page test each in `estimates` and `invoices`. B694's line "Given a notice of business B
      while Jobs shows business A, then its row is no link" in `job-notices.dom.test.tsx` is replaced by this spec's first
      line: change that test, and add a note under B694's `acceptance.md`
- [x] 3. Green, the link: `jobHref` in `ui/jobs-drill.ts`, `rowHref` and `use-notifications.ts`, `linkedJob` and `jobsSearch`
      in `jobs/drill.ts`
- [x] 4. Green, the panel: the second `useJobPanel` in `use-jobs.ts`, its zone and row (`useLinkedRow`), `jobs-page.tsx`
      (with no jobs in A, with A's list failed), B's name in `head.ts`
- [x] 5. Green, ways out: `estimateHref`, `invoiceHref`, their cards and pages
- [x] 6. `apps/web/AGENTS.md`: the notifications line, `/jobs?job=`, the Estimate and Invoice addresses
- [x] 7. Build, measure the first load with `scripts/web-bundle.mjs`, before and after
- [ ] 8. `pnpm verify` green, reviewers, retro, PR ready
