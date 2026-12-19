# Tasks: Tech deletion request through the owner (B232)

Status: approved
Spec approved by: Edan (issue #228 answer 2026-12-18, derived by autopilot) on 2026-12-19

Approval note: every line traces to Edan's #228 answer (erase GPS points and personal fields,
keep money and ledger lines as a removed person, through the owner), product spec 8.6, ADR 0011
and the B46, B64, B116 specs. Open calls were taken on the safe, business-scoped side (see
`shape.md` Decisions); values that need a schema change, the apps' words and the button are out
of scope.

- [x] 1. Spec: shape (contract, decisions), acceptance, standards, references; contract
      `eraseMember` and `erasedMemberSchema` in `packages/shared/src/contract/identity.ts`
      (exported, not yet in `identityRoutes`); `team.erase` in `permissionKeys`. Note:
      `apps/api/src/platform/http/permission-keys.test.ts` is red from this step until the
      migration adds the catalog row (the route's access type needs the key)
- [ ] 2. Red (`test-writer`): `supabase/tests/erase_member.sql`; `team.erase` in the catalog
      `set_eq` of `identity_schema.sql`; `identity.erased_members` in the exclusions of
      `audit_log.sql`; route tests in `members.routes.test.ts` and `identity.routes.db.test.ts`;
      add `eraseMember` to `identityRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`
- [ ] 3. Green: migration `20261219230000_erase_member.sql` (action and owner seed,
      `identity.erased_members`, `jobs.erase_member_points`, `identity.member_name` and
      `ledger.fix_request_answer` replaced from their newest copies, `identity.erase_member`);
      check `identity.check_user_phone` lets a removed row's phone go null; `eraseMember` in
      `application/members.ts`, repo and route
- [ ] 4. Docs: `supabase/AGENTS.md` (new doors, table), glossary "Erase (member)" and "Removed
      person"; `pnpm verify` green, reviews, retro, PR ready
