# Tasks: Open balance on the web Past members row (B320)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Approval note: every line traces to issue #552 (closed with the recommended option: job count
plus "settled", "owes $X" or "you owe $X", Erase allowed either way), the approved design
`254:13008`, B116 and B305, and the `ledger.balances` direction. The balance on an erased row has
no drawn state and goes to `needs-edan`.

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red: contract `balanceCents` on `pastMemberSchema`, `pnpm contract`; pgTAP `past_members.sql`; `members.routes.test.ts`; web
      `past-members.test.ts`, `PastMembers.dom.test.tsx`
- [x] 3. Green: migration (`ledger.tech_balances`, `identity.past_members` with
      `balance_cents`), `members.repo.ts`; web `past-members.ts`, i18n
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
