# Tasks: Tech invites API (B08)

Status: in review (PR #42)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13

- [x] 1. Save spec documentation
- [x] 2. Contract `createInvite`, `joinInvite` in `packages/shared/src/contract/identity.ts`, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: `identity.invites`, `identity.create_invite`,
      `identity.join_invite` (green); B05 fixtures and API role allowlist
- [x] 4. Identity use cases, repo and HTTP routes (tests first)
- [x] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
