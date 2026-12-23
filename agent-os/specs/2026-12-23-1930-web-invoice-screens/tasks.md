# Tasks: invoices on the web (B336, part 1)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B336, product spec F16 (light in V0), roadmap "Release basics", design `web-invoice`, and the
B335, B410, B421, B451 and B494 specs. Choices they leave open are "decided by autopilot" in `shape.md`.

- [x] 1. Spec
- [ ] 2. Red: `invoiceActions` and the card in the job drawer. Green
- [ ] 3. Red: the page (paper, history, versions, states). Move `SideCard` down. Green
- [ ] 4. Red: PDF, resend, failed email. Move `downloadLink` and `useActionKeys` down. Green
- [ ] 5. Red: mark as paid, undo, new version and send, changed meanwhile. Green
- [ ] 6. Red: permissions and business change, the route in `router.test.ts`. Green
- [ ] 7. Look at the page and drawer at 1440, 900 and 390 px in a real browser
- [ ] 8. `apps/web/AGENTS.md`; `pnpm verify` green, retro, PR filled. Report the proposed rows
