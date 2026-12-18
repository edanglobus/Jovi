# Tasks: Turning a tech off unassigns open jobs (B256)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's decision of 2026-12-18 (backlog B256), the approved
B245 design confirm text, product spec 8.6 and the B29, B117, B234 specs. "Not yet started" is
read from the job statuses: only `accepted` comes before On the way.

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red: `supabase/tests/tech_off_unassign.sql`, the confirm split in
      `components/MemberDrawer.dom.test.tsx`
- [x] 3. Green: migration (`dispatch.unassign_not_started`, `identity.disable_member`),
      `TurnOffDialog`, i18n keys
- [ ] 4. Docs: `supabase/AGENTS.md`, `apps/web/AGENTS.md`, B245 out of scope note; `pnpm verify`
      green, reviews, PR ready
