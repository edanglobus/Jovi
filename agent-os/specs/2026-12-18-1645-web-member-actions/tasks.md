# Tasks: Web member actions (B245)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to product spec 8.6 and F18, v0-acceptance F4 and Security,
issue #351 (Edan's answers 2026-12-18) and the approved design
`design/web/new-team-actions-job-money-insights-and-log-in-web/` (2026-12-18). Parts with no API
(since, email, last active, who turned off) and the design's "go back to Unassigned" (not what
the API does) are out of scope. No API, contract or database change.

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red: `member.test.ts` (view, share steps, save body, default percent, job lines, error
      text), `api.test.ts` (new calls), `components/MemberDrawer.dom.test.tsx` (drawer, save, confirm,
      turned off, errors, permissions)
- [x] 3. Green: `member.ts`, `api.ts`, `hooks/use-member.ts`, `MemberDrawer`, `TurnOffDialog`,
      `TeamTable` select, `Button` danger, i18n keys
- [ ] 4. Update `apps/web/AGENTS.md` (team line); `pnpm verify` green, reviews, PR ready
