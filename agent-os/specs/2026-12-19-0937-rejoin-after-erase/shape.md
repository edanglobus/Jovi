# Shape: Rejoin after erase (B284)

## Source

- AI review question on PR #468 (B232): `identity.erased_members (business_id, user_id)` is
  append-only and `identity.member_name` answers null for any listed person forever. If the same
  user id joins that business again by a new invite, their name stays null there forever.
  Intended? Fix by refusing the invite or by a membership-age test
- B232 spec `../2026-12-19-2300-tech-deletion-request/` (Edan's #228 answer: erase GPS points and
  personal fields, keep money and ledger lines as "Removed person"), migration
  `20261219230100_erase_member.sql`; B08 `identity.join_invite` (`20261213200500_tech_invites.sql`)

## Who can rejoin with the same user id

- Erased in their **last** business: `identity.users.deleted_at` is set and the auth phone is
  cleared, so `join_invite` already answers `not_found` ("a removed person comes back only by
  restore", B36). Nothing changes for them here
- Erased in one business while **live in another**: identity, login and auth phone stay, so a new
  invite of the first business can be joined. `join_invite` inserts a **new** membership row (the
  erased one has `deleted_at` set), with `created_at` after the erase. This spec is about them

## Rule (autopilot default; Edan may change it)

**Invites are not refused.** The owner may invite an erased person again and they may join.

`identity.member_name(business, person)` answers the name only when the person has a membership
in the business **created after their newest erase there** (live or ended, as today any
membership counts); with no erase row it answers as before. In SQL terms: a membership `m` with
`m.created_at > coalesce(max(x.erased_at), '-infinity')` over the person's `erased_members` rows
in that business. Erased again later: the newest erase is after that membership, null again.

**What old rows show after a rejoin: the name.** `member_name` has no row date; its ~25 readers
(board, calendar, job detail, balances, settle-ups, ledger lines, fix requests, pay lines,
reports, exports, emails, receipt page) pass only `(business, tech id)`, and money rows carry the
tech id, not a membership id. Balances and settle-ups also sum lines of both memberships into one
row. So "old rows stay nameless" would need a row date passed through every reader and a split of
those sums: not small, not done here. What stays erased is unchanged: the old GPS points, fix
request notes, picked places and quiet hours of the old membership never come back. The person
chose to join the same business again, whose owner already knows who they are.

**Erase again after a rejoin works.** Today `erase_member` treats any `erased_members` row as a
retry ("erased", first time, writes nothing), and the key `(business_id, user_id)` refuses a
second row, so a rejoined person could never be erased again. New retry test: the newest erase
row is at or after the newest membership's `created_at` (retry, writes nothing); otherwise the
full erase runs and appends a new row. The key becomes `(business_id, user_id, erased_at)`; the
table stays append-only.

## Database

Two migrations after pre-develop's newest `20261219230100` (open PR #403 holds
`20261219050000`-`050200`, earlier; no other open PR has a migration).

- **`20261220173000_erased_members_key.sql`** (own file: the new key builds an index on an
  existing table, `migrations.md`): `alter table identity.erased_members drop constraint
  erased_members_pkey, add primary key (business_id, user_id, erased_at)`. No row changes;
  pilot size table. The append-only triggers stay (a constraint change is DDL, not a row update).
  Still starts with `business_id` (`schema_rules.sql`)
- **`20261220173100_rejoin_after_erase.sql`**: `identity.member_name` replaced from
  `20261219230100` with the rule above; `identity.erase_member` replaced from `20261219230100`,
  only the retry step changes (read the newest erase row; retry only when its `erased_at >=` the
  newest membership's `created_at`). Same grants

No API, contract or app change: `POST /v1/members/erase` keeps its answer (`erasedAt` is the
newest erase's time on a retry).

## Decisions (autopilot, small and reversible)

- **Allow rejoin, do not refuse invites** (run decision): refusing would need a new error code
  in invite and join and an owner-facing message, and would block a person who wants back in
- **Name shows again on old rows too** once the person rejoins (see above). Product question for
  Edan: is that fine, or should old rows stay "Removed person" (a bigger item: row date through
  every reader)?
- **A membership that started after the erase counts even after it ends** (left or removed
  again without erase), same as today's `member_name` for any ended membership

## Touches

- Folders: `supabase/migrations` (new `20261220173000`, `20261220173100`), `supabase/tests`
  (`rejoin_after_erase.sql`), `supabase/AGENTS.md`
- Tables: `identity.erased_members` (key only). Functions replaced: `identity.member_name`,
  `identity.erase_member`. Read: `identity.memberships`, `identity.invites` (through
  `join_invite` in tests)
- API, contract, app and web: none
