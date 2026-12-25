# Tasks: invite dates in the business's zone, and two gaps after a refusal (B603, B605)

Status: in progress
Spec approved by: Edan (backlog rows and the approved specs named in `acceptance.md`, derived by autopilot) on 2026-12-25

- [x] 1. Save spec documentation
- [x] 2. Merge `origin/pre-develop` once #905 is in; it changes `use-export.ts` and the refusal tests
- [x] 3. Red: invite dates (Team, setup), with a browser zone other than the business's; the fakes answer the zone
- [x] 4. Red: the export's poll and the late answer; answers held back by the test, on `createQueryClient()`
- [x] 5. `ui/invite.ts`, `ui/use-invite.ts`: the zone (green)
- [x] 6. `insights/hooks/use-read.ts`, `use-export.ts`: skip the saved export, drop the late answer (green)
- [x] 7. The old invite, export and refusal tests pass unchanged
- [x] 8. `apps/web/AGENTS.md`: the invite's zone, the late answer
- [ ] 9. `pnpm verify` green, retro done, PR ready
