# References for B38

- Spec `2026-12-15-0510-login-without-sms` (B130): shape "Invite by share sheet and join", choice 1
- Specs `2026-12-13-2005-tech-invites` (B08), `2026-12-14-1900-join-rate-limit` (B52),
  `2026-12-19-0937-rejoin-after-erase` (current `join_invite`), `2026-12-19-1215-web-setup-invite`
- ADR 0010 (one list, many businesses), ADR 0020 (no SMS in V0, invites by share sheet)
- Issues #539 (inviter name and percent on Join, open), #351 point 2 (link format)
- Code: `apps/api/src/modules/identity` (`invites.ts`, `invites.repo.ts`, `members.ts`),
  `apps/web/src/features/ui/invite.ts`, `packages/shared/src/invite-link.ts`,
  `supabase/migrations/20261220173100_rejoin_after_erase.sql`
- Designs: see `shape.md`
