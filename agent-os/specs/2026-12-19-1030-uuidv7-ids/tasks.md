# Tasks: New ids are UUIDv7 (B184)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to product spec 8 ("UUIDv7 ids made on the device (offline
create, time-ordered indexes)"), `scale-1000.md` B184 and `reference/infrastructure.md`. Open
calls (no in-ms counter, which ids stay random, web ids) are in `shape.md` Decisions and Out of
scope; no new product decision.

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Red (`test-writer`): `packages/shared/src/ids.test.ts`; `supabase/tests/uuid_v7.sql`;
      phone tests for the new job draft id and the photo attachment id; the createJob v4 line in
      the jobs route tests (may already pass: keep it as a guard)
- [ ] 3. Green: `packages/shared/src/ids.ts` (`uuidv7`, `isUuidV7`) exported from `index.ts`;
      migration `20261219234000_uuid_v7.sql` (function, grants, 34 defaults); phone hooks
      `use-new-job.ts` and `use-save-photo.ts` use `uuidv7({ randomBytes: getRandomBytes })`
- [ ] 4. Docs: `supabase/AGENTS.md` and `standards/database/migrations.md` (new tables:
      `id uuid primary key default platform.uuid_v7()`), `packages/shared/AGENTS.md` (`ids.ts`),
      glossary only if a new word appears; `pnpm verify` green, reviews, retro, PR ready
