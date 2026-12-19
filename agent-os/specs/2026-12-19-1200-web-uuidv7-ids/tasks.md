# Tasks: Owner web makes new record ids with `uuidv7` (B287)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to product spec 8 ("UUIDv7 ids made on the device") and the
contract's `createJob.id` / `createBusiness.id` descriptions; which ids stay random follows
B184's Decisions. No new product decision.

- [x] 1. Spec: shape, acceptance, standards
- [ ] 2. Red (`test-writer`): the new job lines in `new-job-drawer.dom.test.tsx`, the setup
      lines in `set-up.dom.test.tsx`
- [ ] 3. Green: `use-new-job.ts` job id from `uuidv7()` (session token stays
      `crypto.randomUUID()`); `use-set-up.ts` business id from `uuidv7()`
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
