# Acceptance: Open balance on the web Past members row (B320)

Each line becomes one test with the same words. Tests are written before code.
Sources: issue #552 (closed with the recommended option: job count plus "settled", "owes $X" or
"you owe $X", same words as Money; Erase allowed either way), the approved design `254:13008`
("38 jobs · settled"), B116 (leave: the balance stays for the owner to settle), B305 and the
`ledger.balances` direction (below 0 the tech owes the business). Database lines are pgTAP
`supabase/tests/past_members.sql`; route lines `members.routes.test.ts`; web words
`past-members.test.ts`, the section `PastMembers.dom.test.tsx`. People: the owner of Key Pro,
Jordan and Sam techs who left, Mike a co-owner.

## API: balance on each past member

- [ ] Given Jordan left Key Pro owing $416.50 in entries not settled, when the owner lists past members, then Jordan's balanceCents is -41650
- [ ] Given Key Pro owes Sam $63.00 in entries not settled, when the owner lists past members, then Sam's balanceCents is 6300
- [ ] Given Jordan's entries were all closed in a settlement, when the owner lists past members, then his balanceCents is 0
- [ ] Given Jordan left with no ledger entries, when the owner lists past members, then his balanceCents is 0
- [ ] Given Jordan has a settled $200.00 entry and an open -$416.50 entry, when the owner lists past members, then his balanceCents is -41650
- [ ] Given Jordan works for Lock Co too and owes Lock Co $50.00, when the Key Pro owner lists past members, then his balanceCents counts only Key Pro's entries
- [ ] Given Jordan left owing $416.50 and the owner erased him, when the owner lists past members, then his row has erasedAt set and balanceCents -41650
- [ ] Given Jordan's balanceCents, when the owner lists past members, then it equals his balance_cents from `listBalances` for Key Pro

## API: permissions

- [ ] Given a caller whose actions for Key Pro hold team.erase but not balance.view_all, when they list past members, then every balanceCents is null
- [ ] Given a caller whose actions for Key Pro hold team.manage but not team.erase, when they list past members, then they still get 403
- [ ] Given the owner of Lock Co, when they list Key Pro's past members, then they still get 404
- [ ] Given `ledger.tech_balances`, when jovi_api, authenticated or anon runs it, then it is refused (granted to no one)

## Web: the row's words

- [ ] Given Jordan left holding 38 jobs with balanceCents 0, when his row shows, then What stays reads "38 jobs · settled"
- [ ] Given Jordan holds 38 jobs with balanceCents -41650, when his row shows, then What stays reads "38 jobs · owes $416.50"
- [ ] Given Sam holds 1 job with balanceCents 6300, when his row shows, then What stays reads "1 job · you owe $63.00"
- [ ] Given balanceCents null, when the row shows, then What stays reads "38 jobs" only
- [ ] Given an erased past member holding 9 jobs with balanceCents -41650, when the row shows, then What stays reads "9 jobs · erased Nov 1" and no button
- [ ] Given Jordan owes $416.50, when the row shows, then "Erase data" shows and pressing Erase for good sends one POST /v1/members/erase

## Out of scope

- **The balance on an erased row**: the design draws "9 jobs · erased Nov 1" only. Whether an
  erased row should also show "owes $X" needs Edan (`needs-edan`); the API already sends it
- **Settling from the row** (a link or Close week on Team): Money stays the place to settle
- **Warning in the erase confirm** about an open balance: #552 allows erase either way, no
  new words
- **Phone app** Past members: no phone design
- **Changing `ledger.balances`** to use the new door: same sum, left as is
