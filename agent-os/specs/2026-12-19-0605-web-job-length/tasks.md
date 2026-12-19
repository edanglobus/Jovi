# Tasks: Web New job Length chips (B272)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to product spec F11 ("default from `job_types`"), v0-acceptance
F11, the approved web drawer `212:10536` (Length chips 1 h, 1 h 30 min, 2 h, Other) and the
approved B143 rules. No API, contract or database change. No new product decision.

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: `form.test.ts` (chips, Other, job type change, old draft, body) and
      `new-job-drawer.dom.test.tsx` (row shows, click, Other box, send, 400 under Length)
- [x] 3. Green: `form.ts` draft field and length rules, `use-new-job.ts` job type change,
      `components/LengthChips.tsx` in the Job card, `src/i18n/en.ts`
- [ ] 4. `pnpm verify` green, reviewers, retro, PR ready
