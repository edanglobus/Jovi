# References for B290

- Design: `design/web/new-business-setup-team-and-roles/setup-invite-first-technician-step-3.png` (154:9513), README there
- Steps 1 and 2: specs `2026-12-19-0905-web-create-account`, `2026-12-19-1130-web-setup-job-types`, code `apps/web/src/features/setup`
- Team invite: spec `2026-12-15-2150-web-team-settings`, code `apps/web/src/features/team` (`team.ts`, `api.ts`, `hooks/use-team-actions.ts`, `components/InviteLink.tsx`)
- API: `packages/shared/src/contract/identity.ts` `createInvite`; `inviteLink` in `@jovi/shared`
- ADR 0020 point 7: invites leave by the owner's own text or chat, no SMS in V0
