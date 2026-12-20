# Tasks: One REQUEST_DELIVER_MAX constant (B249)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Tests in `platform/outbox.test.ts`: the export, and the guard that no other file defines it (red)
- [x] 3. Export `REQUEST_DELIVER_MAX` from `platform/outbox.ts`; the eight handlers import it (green)
- [x] 4. `pnpm verify` green, PR ready
