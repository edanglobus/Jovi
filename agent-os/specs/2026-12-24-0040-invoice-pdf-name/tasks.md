# Tasks: Invoice PDF name (B568)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

Traces: backlog row B568 (review of #842); `product-spec.md` F16.

- [x] 1. Spec
- [x] 2. Red (`test-writer`): `integrations/storage/storage.test.ts` (port lines) and
      `documents/adapters/storage/invoice-files.db.test.ts` (link and permission lines). The existing
      test "signed with the caller's own token" checks the whole call, so it gains `downloadName`.
      Reuse the existing 409 and 404 tests where they already prove a line
- [x] 3. Green: storage `port.ts`, `supabase.ts`, `fake.ts` (keep `downloadName` in `calls` only when
      given); documents `ports.ts`, `invoice-file.ts`, `pdf-link.ts`, `invoice-files.ts`,
      `invoices.repo.ts`
- [ ] 4. `pnpm verify` and `test:db` green, reviews, retro, PR ready
