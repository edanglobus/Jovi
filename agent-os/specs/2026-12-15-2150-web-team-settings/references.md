# References for B103

- Designs: `design/web/new-business-setup-team-and-roles/` (`team-team-and-roles-default.png`,
  `team-invite-person-modal.png`, `setup-invite-first-technician-step-3.png`),
  `design/web/settings/settings-team-and-settings-default.png`; for the follow-up,
  `design/web/08-settings-owner-and-dispatcher/` (business settings states)
- Team list API (B114): `listMembers`, `listInvites` (`resendInvite`, `cancelInvite` wait for #351) in
  `packages/shared/src/contract/identity.ts`, spec `../2026-12-15-0635-team-list`
- Invites (B08): `createInvite`, spec `../2026-12-13-2005-tech-invites`; ADR 0020 point 7
- Waiting for the design (issue #351): disable (B29, B117): `disableMember`, specs `../2026-12-13-2205-disable-tech`,
  `../2026-12-15-1030-disable-one-business`; re-enable (B111): `enableMember`,
  `../2026-12-15-0600-re-enable-tech`
- Percents (B110): `setMemberPercent`, `setBusinessSplit`, `../2026-12-15-0529-tech-percent`
- Follow-up APIs: business details (B113) `../2026-12-14-2350-business-details`; job types edit
  (B112, PR #338) `../2026-12-15-2100-edit-job-types`
- Web patterns: calendar's `Dialog` use (B147),
  `phoneText` in `apps/web/src/features/customers/customers.ts`
- Design missing for member actions, link format default `jovi://`: issue #351
- Open question #231 (other businesses on the team list): default, show nothing
