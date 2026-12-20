# Tasks: Web erase a removed tech (B282)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

Approval note: every line traces to the B232 spec (Edan's #228 answer, its Out of scope line),
the `eraseMember` contract and the approved design
`design/web/new-job-edit-money-fixes-erase-and-setup-web/` (2026-12-20). People who already
left, the phone button and the design's exact erase words are out of scope. No API, contract or
database change.

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Red: `member.test.ts` (erase error text, `canErase`), `api.test.ts` (`eraseData`),
      `components/MemberDrawer.dom.test.tsx` (card, confirm, errors, permissions)
- [ ] 3. Green: `member.ts`, `api.ts`, `hooks/use-member.ts`, `hooks/use-team.ts` (actions of
      the shown business), `MemberDrawer`, new `EraseDialog`, i18n keys
- [ ] 4. Update `apps/web/AGENTS.md` (team line); `pnpm verify` green, reviews, PR ready
