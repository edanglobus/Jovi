# Tasks: the join page's last day in the business's time zone

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26
(product-spec.md, Data and ops: "time in UTC shown in business time zone"; the invite rule is F18)

- [x] 1. Save spec documentation
- [x] 2. Contract: `timeZone` in `invitePreviewSchema`, `reads` for `previewInvite`, `pnpm contract`. It fails typecheck
      until step 4, so it is committed with it
- [x] 3. Red tests. Two exact lists get the new key on purpose: the keys in `supabase/tests/invite_join_no_phone.sql`
      and the answer in `invites.routes.test.ts`
- [x] 4. Migration `20261226200000`, `previewAnswer` in `invites.repo.ts`, the join page
- [x] 5. The `identity.preview_invite` note in `supabase/AGENTS.md` names the zone
- [ ] 6. `pnpm verify` green, reviews, retro, PR
