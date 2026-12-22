# Tasks: Delete my account API (B323)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Approval note: every line traces to Edan's backlog row B323 (2026-12-22 release basics), the
glossary, the approved design `design/v4/v0-release/` (delete-account phone and web), the B232 /
B284 erase, B116 `last_manager`, B320 balances and product-spec 8. The 30-day undo, an export
gate and balances in past businesses need Edan: Out of scope, `needs-edan`.

- [x] 1. Spec: shape, acceptance, standards, references; contract `getAccountDeletion`,
      `deleteMyAccount`
- [ ] 2. Red: add both to `identityRoutes`, `pnpm contract`; pgTAP `delete_my_account.sql`;
      `account.routes.test.ts`; `delete-account.test.ts`
- [ ] 3. Green: migration (`identity.erase_member_data`, `identity.account_deletion`,
      `identity.delete_my_account`, audit check), repo, application, routes, door
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
