# Tasks: photo Try again after a lost answer (B500)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B500 (review finding of #767); `product-spec.md` offline rules (photos upload in the background).

- [x] 1. Spec
- [x] 2. Red (`test-writer`): `packages/shared/src/storage-answer.test.ts`, `storage.test.ts`,
      `files.routes.db.test.ts` (the Storage fake's `fail` gains `already_there`), `put-answer.test.ts`,
      `close-job-photo.dom.test.tsx`
- [x] 3. Green: `storage-answer.ts` and its export; Storage port, adapter, fake and `signed.ts`; files
      `ports.ts`, `start-upload.ts` and `business-logo.ts` (stays 404); `put-answer.ts`,
      `expo-photo-device.ts`; `finished-photo.ts`; the contract's `when`, then `pnpm contract`
- [x] 4. `pnpm verify` green, reviews, retro, PR ready
