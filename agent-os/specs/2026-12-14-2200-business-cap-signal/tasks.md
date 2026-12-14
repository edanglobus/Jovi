# Tasks: Show when the token leaves businesses out (B92)

Status: approved
Spec approved by: Edan (backlog row B92 from the B40 review, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: pgTAP hook flag, token verifier, auth warn line, permissions (red)
- [ ] 3. New migration replacing the hook; `Caller.businessesTruncated`; warn line in `auth` (green), refactor
- [ ] 4. Update `standards/security/permissions.md` cap line to name the flag and the log line
- [ ] 5. `pnpm verify` green, reviewers (security, db), retro, PR ready
