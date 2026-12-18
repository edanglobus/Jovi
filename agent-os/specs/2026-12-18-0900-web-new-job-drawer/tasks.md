# Tasks: New job drawer on web (B156, W3b)

Status: done
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to v0-acceptance F1 and F2, product spec F1, Edan's answer on
#183 (drawer), the approved web design `jobs-new-job-drawer.png` (`212:10536`, 2026-12-18), the
B156 row (B79, B81, B82 parts) and the phone specs B12, B79, B81, B82, B207. No API, contract or
database change. What the design shows but no route serves, and what the old build had that the
new design drops, is in Out of scope with questions for Edan.

- [x] 1. Spec: shape, acceptance, standards, references (first build: 2026-12-13 drawer)
- [x] 2. First build: logic, drawer, sidebar button, i18n (2026-12-13 drawer)
- [x] 3. Spec moved to the 2026-12-18 design (`212:10536`)
- [x] 4. Red: `form.test.ts`, `dispatch.test.ts`, `new-job-drawer.dom.test.tsx` for the cards,
      Email, Job type list, Price placeholder, Send to free techs / Leave unassigned, Cancel
- [x] 5. Green: `form.ts`, `dispatch.ts`, drawer cards, i18n; drop lead source, I'll take it, `useUserId`
- [x] 6. `apps/web/AGENTS.md` new-job line; `pnpm verify` green, reviews, retro, PR ready
