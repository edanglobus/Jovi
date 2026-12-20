# Acceptance: Rejoin after erase (B284)

Each line becomes one pgTAP test with the same words (`supabase/tests/rejoin_after_erase.sql`).
Fixture: Dani is a tech of business A and of business B; Olivia (owner of A) erased Dani in A.

## Invite again

- [ ] Given Dani was erased in A and is live in B, when Olivia invites Dani's phone again and Dani joins, then the join answers `joined` and Dani has a new active membership in A
- [ ] Given Dani was erased in A, when Olivia invites Dani's phone again, then the invite is created (not refused)

## Name

- [ ] Given Dani was erased in A and has not joined again, when `identity.member_name(A, Dani)` is read, then it is null
- [ ] Given Dani was erased in A and joined A again, when `identity.member_name(A, Dani)` is read, then it is Dani's name
- [ ] Given Dani joined A again, when a ledger line or job of A from before the erase is read through a name reader (balances, job detail), then it shows Dani's name (no row date; documented in shape.md)
- [ ] Given Dani joined A again and then left A, when `identity.member_name(A, Dani)` is read, then it is still Dani's name (any membership after the erase counts)
- [ ] Given Dani was erased in A, when `identity.member_name(B, Dani)` is read, then it is Dani's name (business scoped, unchanged)
- [ ] Given a person never erased, when `identity.member_name` is read, then the answer is the same as before (name for any membership, null with none or when deleted)

## Erase again

- [ ] Given Dani was erased in A and has not joined again, when Olivia erases Dani again, then the answer is `erased` with the first `erased_at` and nothing is written (retry unchanged)
- [ ] Given Dani joined A again, when Olivia erases Dani again, then the answer is `erased` with a new `erased_at`, Dani's new membership ends, the new GPS points are cleared and a second `identity.erased_members` row exists
- [ ] Given Dani was erased twice in A, when `identity.member_name(A, Dani)` is read, then it is null
- [ ] Given Dani was erased twice in A, when the second erase is sent again, then the answer is `erased` with the second `erased_at` and nothing is written
- [ ] Given a live membership created before the newest erase, when the owner erases the person again, then it is erased again (membership ends, a new `identity.erased_members` row), not treated as a retry
- [ ] Given any role, when it updates or deletes an `identity.erased_members` row, then it is refused (append-only kept)
- [ ] Given the `identity.erased_members` table, when its key is read, then it is `(business_id, user_id, erased_at)`

## Old personal values stay erased

- [ ] Given Dani joined A again, when Dani's job events of A from before the erase are read, then their `lat`, `lng` and `accuracy_m` are still null

## Permissions

- [ ] Given an owner of business B, when they read or change `identity.erased_members`, then they may not (no grant, unchanged)
- [ ] Given a tech of A, when they call `identity.erase_member`, then they may not (no `team.erase`, unchanged)

## Out of scope

- Old rows staying "Removed person" after a rejoin (needs a row date through every name reader
  and split balance sums; product question for Edan)
- Refusing invites of erased people, any new error code, API or contract change
- Rejoin of a person erased in their last business (already refused by `join_invite`; comes back
  only by restore, B36)
- The apps' "Removed person" words (B283) and the Erase button (B282)
