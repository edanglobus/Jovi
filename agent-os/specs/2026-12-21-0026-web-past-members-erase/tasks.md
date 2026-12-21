# Tasks: Past members and Erase on the web Team page (B305)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Approval note: every line traces to Edan's issue #517 answer (techs who left on their own can be
erased in V0, a Past members list on the web Team screen, the B306 words), the B232 / B284 /
B116 specs, the B282 web erase and the approved design
`design/web/new-job-type-share-big-exports-and-past-members-web/` (2026-12-21). The design's
"settled" (no state drawn for an open balance) is out of scope and goes to `needs-edan`.

- [x] 1. Spec: shape, acceptance, standards, references; contract `listPastMembers`
- [ ] 2. Red: add `listPastMembers` to `identityRoutes`, `pnpm contract`; pgTAP
      `past_members.sql`; `members.routes.test.ts`; web `past-members.test.ts`, `api.test.ts`,
      `PastMembers.dom.test.tsx`
- [ ] 3. Green: migration (`identity.past_members`, `jobs.tech_job_counts`), repo, use case,
      route; web `api.ts`, `past-members.ts`, `use-past-members.ts`, `PastMembers.tsx`,
      `EraseDialog` with plain props (drawer passes them), `team-page.tsx`, i18n
- [ ] 4. Update `apps/web/AGENTS.md` (team line), `supabase/AGENTS.md` if it lists definers;
      `pnpm verify` green, reviews, PR ready
