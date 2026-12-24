# Tasks: the phone closes only the caller's own job, one bad entry never drops the others (B572, B573)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Spec
- [x] 2. Red: `close-form.test.ts`, `close-preview.test.ts`, `close-outbox.test.ts`, `offline-moves.test.ts`,
      `account-wipe.test.ts` (tech-job), `sign-out-warning.test.ts` (shell). Old tests that expect an older build's body
      as it was saved (B28 list, B552 cleaning) now expect the list owner's `techId` too; nothing else in them changes.
      Added in the build: `own-id-hooks.test.ts` (the hooks pass the real id, not null) and a new `snapshot()` when the broken count changes
- [x] 3. Green, B572: `closeBody`, `previewBody` and their hooks, the id on read, the reused answer, `errors.job_tech_changed`
- [x] 4. Green, B573: one reader entry by entry, the kept-aside list, count and dismiss, `OutboxBar`
- [x] 5. Green, sign out: `UnsentChanges.broken`, `readUnsent`, `dropWaiting`, `unsent-words.ts`, texts
- [x] 6. Docs: a line on saved lists in `apps/mobile/AGENTS.md`; the "not covered here" line in B535's `shape.md`
- [ ] 7. Phone bundle measured under the cap, `pnpm verify`, reviews (code, security), retro, PR ready
