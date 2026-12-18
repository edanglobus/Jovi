# Tasks: Turning a tech off closes their waiting offers (B261)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to backlog B261 (the B256 Out of scope line, #377), the B256
spec, v0-acceptance F2 and Security, and the B115 resend rule. Defaults picked to match B256:
answer `taken`, nobody is told.

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red: `supabase/tests/tech_off_closes_offers.sql`
- [x] 3. Green: migration `20261219060000_tech_off_closes_offers.sql`
      (`dispatch.close_open_offers`, `identity.disable_member`)
- [x] 4. Docs: `supabase/AGENTS.md`, B256 Out of scope note; `pnpm verify` green, reviews, PR ready
