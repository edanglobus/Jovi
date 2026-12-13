# Tasks: Disable a tech ends their sessions (B29)

Status: in review (PR #50)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13

- [x] 1. Save spec documentation
- [x] 2. Contract `disableMember` in `packages/shared/src/contract/identity.ts`, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration `identity.disable_member` (green); stub
      `auth.sessions` and `auth.refresh_tokens`; API role allowlist
- [x] 4. Identity use case, repo and HTTP route (tests first)
- [x] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
