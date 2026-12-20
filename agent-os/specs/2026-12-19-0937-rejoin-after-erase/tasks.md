# Tasks: Rejoin after erase (B284)

Status: approved
Spec approved by: Edan (B232 issue #228 answer, rejoin default derived by autopilot) on 2026-12-19

Approval note: erase rules trace to Edan's #228 answer and the B232 spec. Allowing a rejoin and
showing the name again (old rows too) is an autopilot default inside that answer (see
`shape.md` Decisions); Edan may change it.

- [x] 1. Spec: shape (rule, decisions, migrations), acceptance, standards, references
- [x] 2. Red (`test-writer`): `supabase/tests/rejoin_after_erase.sql`, one assertion per
      acceptance line
- [x] 3. Green: `20261220173000_erased_members_key.sql` (new key, own file),
      `20261220173100_rejoin_after_erase.sql` (`identity.member_name`, `identity.erase_member`
      replaced from `20261219230100`)
- [x] 4. Docs: `supabase/AGENTS.md` (rejoin rule on `erased_members` and `member_name`);
      `pnpm verify` green, reviews, retro, PR ready
- [x] 5. Review fixes: retry only with no live membership, `join_invite` takes the per-person
      membership lock (replaced from `20261213200500`), wording "newest erase" in the contract
